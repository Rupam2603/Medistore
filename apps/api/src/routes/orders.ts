import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const createOrderSchema = z.object({
  storefront: z.enum(['RETAIL', 'WHOLESALE']).default('RETAIL'),
  paymentMethod: z.enum(['UPI', 'CARD', 'NET_BANKING', 'COD', 'CREDIT_ACCOUNT', 'NEFT']),
  deliveryAddress: z.object({
    label: z.string().optional(),
    line1: z.string().min(3),
    city: z.string().min(2),
    district: z.string().min(2),
    state: z.string().default('West Bengal'),
    pinCode: z.string().regex(/^\d{6}$/, 'Valid 6-digit PIN code required'),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  }),
  deliverySlot: z.string().default('Same-Day Express (4-6 hrs)'),
  customerNotes: z.string().optional(),
  prescriptionId: z.string().optional(),
  loyaltyPointsToRedeem: z.number().int().min(0).default(0),
  idempotencyKey: z.string().optional(),
});

router.post('/', requireAuth, async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const input = parsed.data;
  const userId = req.user!.id;

  // Idempotency check (Section 11)
  if (input.idempotencyKey) {
    const existing = await prisma.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { items: true, invoice: true },
    });
    if (existing) {
      return res.json({ order: existing, idempotentReplay: true });
    }
  }

  // Validate delivery area (Section 6.5 Order restrictions)
  const area = await prisma.deliveryArea.findUnique({ where: { pinCode: input.deliveryAddress.pinCode } });
  if (!area || !area.isServiceable) {
    return res.status(400).json({
      error: `Delivery is not yet serviceable for PIN code ${input.deliveryAddress.pinCode}. Please enter a valid serviceable Hooghly PIN code.`,
    });
  }

  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: {
          product: {
            include: {
              batches: {
                where: {
                  status: { in: ['SALEABLE', 'NEAR_EXPIRY'] },
                  qtyAvailable: { gt: 0 },
                  expiryDate: { gt: new Date() },
                },
                orderBy: { expiryDate: 'asc' }, // FEFO!
              },
            },
          },
        },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty' });
  }

  const isWholesale = input.storefront === 'WHOLESALE';
  const isWholesaleRole = ['WHOLESALE_BUYER', 'CORPORATE_BUYER'].includes(req.user!.role);
  let wholesaleBuyer: any = null;

  if (!isWholesale && isWholesaleRole) {
    return res.status(403).json({ error: 'Wholesale accounts must place orders through the Wholesale storefront' });
  }

  if (isWholesale) {
    if (!['WHOLESALE_BUYER', 'CORPORATE_BUYER', 'SUPER_ADMIN', 'MANAGER', 'SALESPERSON'].includes(req.user!.role)) {
      return res.status(403).json({ error: 'Wholesale storefront requires a registered wholesale account' });
    }
    wholesaleBuyer = await prisma.wholesaleBuyer.findUnique({ where: { userId } });
    if (!wholesaleBuyer || wholesaleBuyer.kycStatus !== 'APPROVED') {
      return res.status(403).json({ error: 'Wholesale account is not KYC approved yet' });
    }
  }

  // Calculate pricing, FEFO batch allocation, and check stock
  let subtotal = 0;
  let taxTotal = 0;
  let requiresRx = false;
  const allocations: Array<{
    productId: string;
    batchId: string;
    quantity: number;
    freeQty: number;
    unitRate: number;
    gstRate: number;
    taxAmount: number;
    lineTotal: number;
  }> = [];

  for (const item of cart.items) {
    const p = item.product;
    if (p.prescriptionRequired) requiresRx = true;

    const unitRate = isWholesale ? p.wholesalePrice : p.retailPrice;
    const totalNeeded = item.quantity;
    const totalAvailable = p.batches.reduce((s, b) => s + b.qtyAvailable, 0);

    if (totalAvailable < totalNeeded) {
      return res.status(400).json({
        error: `Insufficient stock for ${p.name}. Available: ${totalAvailable}, Requested: ${totalNeeded}`,
      });
    }

    // FEFO allocation across batches
    let remaining = totalNeeded;
    for (const batch of p.batches) {
      if (remaining <= 0) break;
      const take = Math.min(batch.qtyAvailable, remaining);
      const lineSub = Number((unitRate * take).toFixed(2));
      const lineTax = Number(((lineSub * p.gstRate) / 100).toFixed(2));
      subtotal += lineSub;
      taxTotal += lineTax;

      allocations.push({
        productId: p.id,
        batchId: batch.id,
        quantity: take,
        freeQty: 0,
        unitRate,
        gstRate: p.gstRate,
        taxAmount: lineTax,
        lineTotal: Number((lineSub + lineTax).toFixed(2)),
      });
      remaining -= take;
    }
  }

  // Coupon discount
  let discountTotal = 0;
  if (cart.couponCode) {
    const coupon = await prisma.coupon.findUnique({ where: { code: cart.couponCode } });
    if (coupon && coupon.isActive && subtotal >= coupon.minOrderValue) {
      discountTotal =
        coupon.discountType === 'PERCENT'
          ? Math.min((subtotal * coupon.discountValue) / 100, coupon.maxDiscount || Infinity)
          : coupon.discountValue;
    }
  }

  // Loyalty points redemption (1 point = ₹1, max 20% of subtotal)
  let loyaltyUsed = 0;
  if (!isWholesale && input.loyaltyPointsToRedeem > 0) {
    const profile = await prisma.customerProfile.findUnique({ where: { userId } });
    if (profile && profile.loyaltyPoints >= input.loyaltyPointsToRedeem) {
      loyaltyUsed = Math.min(input.loyaltyPointsToRedeem, Math.floor(subtotal * 0.2));
      discountTotal += loyaltyUsed;
    }
  }

  const deliveryCharge = subtotal > area.freeDeliveryThreshold ? 0 : area.deliveryCharge;
  const grandTotal = Number((subtotal - discountTotal + taxTotal + deliveryCharge).toFixed(2));

  // Wholesale credit limit validation (Section 6.5 & 6.8)
  if (isWholesale && input.paymentMethod === 'CREDIT_ACCOUNT') {
    if (wholesaleBuyer.creditHold) {
      return res.status(400).json({ error: 'Wholesale account is on credit hold. Please clear overdue invoices.' });
    }
    if (wholesaleBuyer.outstandingBalance + grandTotal > wholesaleBuyer.creditLimit) {
      return res.status(400).json({
        error: `Credit limit exceeded. Available credit: ₹${(wholesaleBuyer.creditLimit - wholesaleBuyer.outstandingBalance).toFixed(2)}`,
      });
    }
  }

  // Prescription check: if Rx required, check if provided
  let prescriptionStatus = 'NOT_REQUIRED';
  let initialStatus = 'CONFIRMED';
  if (requiresRx) {
    if (input.prescriptionId) {
      prescriptionStatus = 'UPLOADED';
      initialStatus = 'PRESCRIPTION_PENDING';
    } else {
      return res.status(400).json({
        error: 'One or more items require a valid prescription. Please upload a prescription before placing order.',
      });
    }
  }

  const orderNumber = `SUBH-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
  const deliveryOtp = String(Math.floor(1000 + Math.random() * 9000));

  const order = await prisma.$transaction(async (tx) => {
    // Reserve FEFO batch stock
    for (const alloc of allocations) {
      await tx.batch.update({
        where: { id: alloc.batchId },
        data: {
          qtyAvailable: { decrement: alloc.quantity },
          qtyReserved: { increment: alloc.quantity },
        },
      });
    }

    const created = await tx.order.create({
      data: {
        orderNumber,
        userId,
        storefront: input.storefront,
        orderSource: 'WEBSITE',
        status: initialStatus,
        paymentStatus: input.paymentMethod === 'CREDIT_ACCOUNT' ? 'CREDIT' : input.paymentMethod === 'COD' ? 'PENDING' : 'PAID',
        prescriptionStatus,
        subtotal: Number(subtotal.toFixed(2)),
        discountTotal: Number(discountTotal.toFixed(2)),
        taxTotal: Number(taxTotal.toFixed(2)),
        deliveryCharge,
        grandTotal,
        couponCode: cart.couponCode,
        loyaltyPointsUsed: loyaltyUsed,
        paymentMethod: input.paymentMethod,
        deliveryAddressJson: JSON.stringify(input.deliveryAddress),
        destinationLat: input.deliveryAddress.lat ?? null,
        destinationLng: input.deliveryAddress.lng ?? null,
        deliverySlot: input.deliverySlot,
        deliveryOtp,
        customerNotes: input.customerNotes,
        idempotencyKey: input.idempotencyKey,
        items: {
          create: allocations,
        },
      },
      include: { items: { include: { product: true, batch: true } } },
    });

    // Link prescription to order if provided
    if (input.prescriptionId) {
      await tx.prescription.update({
        where: { id: input.prescriptionId },
        data: { orderId: created.id },
      });
    }

    // Create payment record
    await tx.payment.create({
      data: {
        orderId: created.id,
        userId,
        method: input.paymentMethod,
        amount: grandTotal,
        status: input.paymentMethod === 'COD' || input.paymentMethod === 'CREDIT_ACCOUNT' ? 'PENDING' : 'SUCCESS',
        gatewayRef: input.paymentMethod === 'COD' ? null : `PG-${Date.now()}`,
      },
    });

    // Update wholesale outstanding if credit account
    if (isWholesale && input.paymentMethod === 'CREDIT_ACCOUNT') {
      await tx.wholesaleBuyer.update({
        where: { id: wholesaleBuyer.id },
        data: { outstandingBalance: { increment: grandTotal } },
      });
    }

    // Update loyalty points for retail
    if (!isWholesale) {
      const earned = Math.floor(grandTotal / 100) * 2;
      await tx.customerProfile.updateMany({
        where: { userId },
        data: { loyaltyPoints: { increment: earned - loyaltyUsed } },
      });
    }

    // Clear cart
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });

    return created;
  });

  await prisma.notification.create({
    data: {
      userId,
      channel: 'IN_APP',
      title: `Order ${order.orderNumber} placed`,
      body: requiresRx
        ? 'Your order is awaiting pharmacist prescription verification.'
        : 'Your order is confirmed and queued for FEFO picking.',
    },
  });

  await recordAudit({
    userId,
    action: 'ORDER_PLACED',
    entity: 'Order',
    entityId: order.id,
    newValue: { orderNumber: order.orderNumber, grandTotal, storefront: input.storefront },
  });

  return res.status(201).json({ order });
});

router.get('/', requireAuth, async (req, res) => {
  const role = req.user!.role;
  const isStaff = ['SUPER_ADMIN', 'MANAGER', 'PHARMACIST', 'BILLING_STAFF', 'INVENTORY_STAFF', 'PICKER', 'SUPPORT_AGENT'].includes(role);
  const isRider = role === 'DELIVERY_STAFF';

  const where: any = {};
  if (isRider) {
    where.riderId = req.user!.id;
  } else if (!isStaff) {
    where.userId = req.user!.id;
  }

  const orders = await prisma.order.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, name: true, mobile: true, role: true } },
      items: {
        include: {
          product: { select: { id: true, sku: true, name: true, packSize: true, prescriptionRequired: true, coldChain: true } },
          batch: { select: { id: true, batchNumber: true, expiryDate: true, rackLocation: true } },
        },
      },
      // Section 3.3: Delivery person must NOT see full customer medical or prescription data
      prescriptions: isRider ? false : true,
      invoice: true,
      rider: {
        select: {
          id: true,
          name: true,
          mobile: true,
          staffProfile: {
            select: {
              vehicleType: true,
              vehicleNumber: true,
            },
          },
        },
      },
    },
  });

  return res.json({ orders });
});

router.post('/:id/cancel', requireAuth, async (req, res) => {
  const { reason } = req.body as { reason?: string };
  const order = await prisma.order.findUnique({
    where: { id: String(req.params.id) },
    include: { items: true },
  });
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const isStaff = ['SUPER_ADMIN', 'MANAGER', 'PHARMACIST'].includes(req.user!.role);
  if (!isStaff && order.userId !== req.user!.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (['PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(order.status)) {
    return res.status(400).json({ error: `Cannot cancel order in ${order.status} state` });
  }

  await prisma.$transaction(async (tx) => {
    for (const item of order.items) {
      if (item.batchId) {
        await tx.batch.update({
          where: { id: item.batchId },
          data: {
            qtyReserved: { decrement: item.quantity },
            qtyAvailable: { increment: item.quantity },
          },
        });
      }
    }
    await tx.order.update({
      where: { id: order.id },
      data: { status: 'CANCELLED', cancellationReason: reason || 'Cancelled by user' },
    });
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'ORDER_CANCEL',
    entity: 'Order',
    entityId: order.id,
    oldValue: { status: order.status },
    newValue: { status: 'CANCELLED', reason },
  });

  return res.json({ message: 'Order cancelled and stock released' });
});

// Picker: mark order as PICKED / PACKED (enforces pharmacist approval for Rx orders!)
router.post('/:id/pack', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'PICKER', 'INVENTORY_STAFF'), async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: String(req.params.id) },
    include: { items: { include: { product: true } } },
  });
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const hasRxItems = order.items.some((i) => i.product.prescriptionRequired);
  if (hasRxItems && !['APPROVED', 'PARTIALLY_APPROVED'].includes(order.prescriptionStatus)) {
    return res.status(403).json({
      error: 'Compliance block: Prescription-required items cannot be packed or dispatched without pharmacist approval.',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    for (const item of order.items) {
      await tx.orderItem.update({ where: { id: item.id }, data: { isPicked: true } });
      if (item.batchId) {
        await tx.batch.update({
          where: { id: item.batchId },
          data: {
            qtyReserved: { decrement: item.quantity },
            qtySold: { increment: item.quantity },
          },
        });
      }
    }
    return tx.order.update({
      where: { id: order.id },
      data: { status: 'PACKED' },
    });
  });

  return res.json({ order: updated });
});

export default router;
