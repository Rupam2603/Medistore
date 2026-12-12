import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

router.post('/generate/:orderId', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'BILLING_STAFF'), async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: String(req.params.orderId) },
    include: {
      user: { include: { wholesaleBuyer: true } },
      items: { include: { product: true, batch: true } },
      invoice: true,
    },
  });
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (order.invoice) return res.json({ invoice: order.invoice });

  const isWholesale = order.storefront === 'WHOLESALE';
  const customerGstin = order.user.wholesaleBuyer?.gstin || null;
  const addr = JSON.parse(order.deliveryAddressJson || '{}');
  const isIntraState = !addr.state || addr.state.toLowerCase().includes('west bengal');

  const cgst = isIntraState ? Number((order.taxTotal / 2).toFixed(2)) : 0;
  const sgst = isIntraState ? Number((order.taxTotal / 2).toFixed(2)) : 0;
  const igst = isIntraState ? 0 : order.taxTotal;

  const invoiceNumber = `${isWholesale ? 'INV-B2B' : 'INV-RET'}-${Date.now().toString().slice(-6)}`;

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      orderId: order.id,
      invoiceType: isWholesale ? 'WHOLESALE_TAX_INVOICE' : 'RETAIL_BILL',
      customerGstin,
      placeOfSupply: isIntraState ? 'West Bengal (19)' : addr.state || 'Inter-State',
      subtotal: order.subtotal,
      cgst,
      sgst,
      igst,
      totalAmount: order.grandTotal,
    },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'INVOICE_GENERATED',
    entity: 'Invoice',
    entityId: invoice.id,
    newValue: { invoiceNumber, totalAmount: invoice.totalAmount },
  });

  return res.status(201).json({ invoice });
});

router.get('/:orderId', requireAuth, async (req, res) => {
  const invoice = await prisma.invoice.findUnique({
    where: { orderId: String(req.params.orderId) },
    include: {
      order: {
        include: {
          user: { select: { name: true, mobile: true, wholesaleBuyer: true } },
          items: { include: { product: true, batch: true } },
        },
      },
    },
  });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const isStaff = ['SUPER_ADMIN', 'MANAGER', 'BILLING_STAFF'].includes(req.user!.role);
  if (!isStaff && invoice.order.userId !== req.user!.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  return res.json({ invoice });
});

export default router;
