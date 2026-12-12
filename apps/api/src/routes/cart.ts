import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();

async function buildCartResponse(userId: string, storefront: string, role: string, kycStatus: string) {
  let cart = await prisma.cart.findUnique({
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
                orderBy: { expiryDate: 'asc' },
              },
            },
          },
        },
      },
    },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: { userId, storefront },
      include: {
        items: {
          include: {
            product: {
              include: { batches: true },
            },
          },
        },
      },
    });
  }

  const isApprovedWholesale =
    ['WHOLESALE_BUYER', 'CORPORATE_BUYER'].includes(role) && kycStatus === 'APPROVED';
  const useWholesale = storefront === 'WHOLESALE' && isApprovedWholesale;

  let customPriceMap = new Map<string, { customPrice: number; schemeBuyQty: number | null; schemeFreeQty: number | null }>();
  if (useWholesale) {
    const wb = await prisma.wholesaleBuyer.findUnique({ where: { userId } });
    if (wb) {
      const priceLists = await prisma.priceList.findMany({
        where: {
          isActive: true,
          OR: [{ wholesaleBuyerId: wb.id }, { customerType: wb.customerCategory }],
        },
      });
      for (const pl of priceLists) {
        customPriceMap.set(pl.productId, {
          customPrice: pl.customPrice,
          schemeBuyQty: pl.schemeBuyQty,
          schemeFreeQty: pl.schemeFreeQty,
        });
      }
    }
  }

  let subtotal = 0;
  let taxTotal = 0;
  let prescriptionRequired = false;
  let coldChainRequired = false;

  const items = cart.items.map((item) => {
    const p = item.product;
    const availableStock = p.batches.reduce((s, b) => s + b.qtyAvailable, 0);
    const custom = customPriceMap.get(p.id);
    const unitRate = useWholesale ? (custom?.customPrice ?? p.wholesalePrice) : p.retailPrice;
    const freeQty =
      useWholesale && custom?.schemeBuyQty && custom?.schemeFreeQty
        ? Math.floor(item.quantity / custom.schemeBuyQty) * custom.schemeFreeQty
        : 0;

    const lineSubtotal = Number((unitRate * item.quantity).toFixed(2));
    const taxAmount = Number(((lineSubtotal * p.gstRate) / 100).toFixed(2));
    subtotal += lineSubtotal;
    taxTotal += taxAmount;

    if (p.prescriptionRequired) prescriptionRequired = true;
    if (p.coldChain) coldChainRequired = true;

    return {
      id: item.id,
      productId: p.id,
      sku: p.sku,
      name: p.name,
      brandName: p.brandName,
      packSize: p.packSize,
      unitOfSale: p.unitOfSale,
      mrp: p.mrp,
      unitRate,
      quantity: item.quantity,
      freeQty,
      gstRate: p.gstRate,
      taxAmount,
      lineTotal: Number((lineSubtotal + taxAmount).toFixed(2)),
      prescriptionRequired: p.prescriptionRequired,
      coldChain: p.coldChain,
      inStock: availableStock >= item.quantity + freeQty,
      availableStock: useWholesale ? availableStock : undefined,
    };
  });

  let discountTotal = 0;
  if (cart.couponCode) {
    const coupon = await prisma.coupon.findUnique({ where: { code: cart.couponCode } });
    if (coupon && coupon.isActive && subtotal >= coupon.minOrderValue) {
      if (coupon.discountType === 'PERCENT') {
        discountTotal = (subtotal * coupon.discountValue) / 100;
        if (coupon.maxDiscount && discountTotal > coupon.maxDiscount) {
          discountTotal = coupon.maxDiscount;
        }
      } else {
        discountTotal = coupon.discountValue;
      }
      discountTotal = Number(Math.min(discountTotal, subtotal).toFixed(2));
    }
  }

  const deliveryCharge = subtotal === 0 ? 0 : subtotal > 149 ? 0 : 30;
  const grandTotal = Number((subtotal - discountTotal + taxTotal + deliveryCharge).toFixed(2));

  const gstMap = new Map<number, { taxableAmount: number; taxAmount: number }>();
  for (const item of items) {
    const lineSub = Number((item.unitRate * item.quantity).toFixed(2));
    const existing = gstMap.get(item.gstRate) ?? { taxableAmount: 0, taxAmount: 0 };
    existing.taxableAmount = Number((existing.taxableAmount + lineSub).toFixed(2));
    existing.taxAmount = Number((existing.taxAmount + item.taxAmount).toFixed(2));
    gstMap.set(item.gstRate, existing);
  }
  const gstBreakdown = Array.from(gstMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([gstRate, totals]) => ({
      gstRate,
      taxableAmount: totals.taxableAmount,
      taxAmount: totals.taxAmount,
    }));

  return {
    id: cart.id,
    storefront: useWholesale ? 'WHOLESALE' : 'RETAIL',
    couponCode: cart.couponCode,
    items,
    summary: {
      subtotal: Number(subtotal.toFixed(2)),
      discountTotal,
      taxTotal: Number(taxTotal.toFixed(2)),
      gstBreakdown,
      deliveryCharge,
      grandTotal,
      prescriptionRequired,
      coldChainRequired,
    },
  };
}

router.get('/', requireAuth, async (req, res) => {
  const storefront = (req.query.storefront as string) || req.user!.preferredStorefront || 'RETAIL';
  const result = await buildCartResponse(req.user!.id, storefront, req.user!.role, req.user!.kycStatus);
  return res.json({ cart: result });
});

router.post('/items', requireAuth, async (req, res) => {
  const schema = z.object({
    productId: z.string(),
    quantity: z.number().int().min(1).max(10000),
    storefront: z.enum(['RETAIL', 'WHOLESALE']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const { productId, quantity, storefront } = parsed.data;
  const targetStorefront = storefront || req.user!.preferredStorefront || 'RETAIL';
  const isWholesaleUser = ['WHOLESALE_BUYER', 'CORPORATE_BUYER'].includes(req.user!.role);

  if (
    targetStorefront === 'WHOLESALE' &&
    !['WHOLESALE_BUYER', 'CORPORATE_BUYER', 'SUPER_ADMIN', 'MANAGER', 'SALESPERSON'].includes(req.user!.role)
  ) {
    return res.status(403).json({ error: 'Wholesale storefront requires a registered wholesale account' });
  }
  if (targetStorefront === 'RETAIL' && isWholesaleUser) {
    return res.status(403).json({ error: 'Wholesale accounts must use the Wholesale storefront' });
  }

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.isActive) return res.status(404).json({ error: 'Product not found' });

  let cart = await prisma.cart.findUnique({ where: { userId: req.user!.id } });
  if (!cart) {
    cart = await prisma.cart.create({
      data: { userId: req.user!.id, storefront: targetStorefront },
    });
  } else if (cart.storefront !== targetStorefront) {
    cart = await prisma.cart.update({ where: { id: cart.id }, data: { storefront: targetStorefront } });
  }

  const existing = await prisma.cartItem.findUnique({
    where: { cartId_productId: { cartId: cart.id, productId } },
  });

  if (existing) {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + quantity },
    });
  } else {
    await prisma.cartItem.create({
      data: { cartId: cart.id, productId, quantity },
    });
  }

  const updated = await buildCartResponse(req.user!.id, cart.storefront, req.user!.role, req.user!.kycStatus);
  return res.json({ cart: updated });
});

router.patch('/items/:productId', requireAuth, async (req, res) => {
  const schema = z.object({ quantity: z.number().int().min(0).max(10000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid quantity' });

  const cart = await prisma.cart.findUnique({ where: { userId: req.user!.id } });
  if (!cart) return res.status(404).json({ error: 'Cart not found' });

  const productId = String(req.params.productId);
  if (parsed.data.quantity === 0) {
    await prisma.cartItem.deleteMany({
      where: { cartId: cart.id, productId },
    });
  } else {
    await prisma.cartItem.updateMany({
      where: { cartId: cart.id, productId },
      data: { quantity: parsed.data.quantity },
    });
  }

  const updated = await buildCartResponse(req.user!.id, cart.storefront, req.user!.role, req.user!.kycStatus);
  return res.json({ cart: updated });
});

router.post('/coupon', requireAuth, async (req, res) => {
  const { code } = req.body as { code?: string };
  const cart = await prisma.cart.findUnique({ where: { userId: req.user!.id } });
  if (!cart) return res.status(404).json({ error: 'Cart not found' });

  if (!code) {
    await prisma.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
  } else {
    const coupon = await prisma.coupon.findUnique({ where: { code: code.toUpperCase() } });
    if (!coupon || !coupon.isActive) {
      return res.status(400).json({ error: 'Invalid or inactive coupon code' });
    }
    await prisma.cart.update({ where: { id: cart.id }, data: { couponCode: coupon.code } });
  }

  const updated = await buildCartResponse(req.user!.id, cart.storefront, req.user!.role, req.user!.kycStatus);
  return res.json({ cart: updated });
});

export default router;
