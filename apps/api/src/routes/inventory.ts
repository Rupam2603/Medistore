import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

router.get('/products', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF', 'PHARMACIST', 'PICKER'), async (_req, res) => {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      sku: true,
      name: true,
      brandName: true,
      packSize: true,
      gstRate: true,
      mrp: true,
      ptrRate: true,
      purchaseRate: true,
      coldChain: true,
    },
  });
  return res.json({ products });
});

router.get('/batches', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF', 'PHARMACIST', 'PICKER'), async (req, res) => {
  const { productId, status, expiringInDays, q } = req.query as Record<string, string>;

  const where: any = {};
  if (productId) where.productId = productId;
  if (status) where.status = status;
  if (expiringInDays) {
    const days = parseInt(expiringInDays, 10) || 90;
    where.expiryDate = {
      lte: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
      gt: new Date(),
    };
  }
  if (q && q.trim()) {
    const term = q.trim();
    where.OR = [
      { batchNumber: { contains: term } },
      { rackLocation: { contains: term } },
      { supplierName: { contains: term } },
      { product: { name: { contains: term } } },
      { product: { sku: { contains: term } } },
    ];
  }

  const batches = await prisma.batch.findMany({
    where,
    orderBy: { expiryDate: 'asc' }, // FEFO order
    include: {
      product: {
        select: {
          id: true,
          sku: true,
          name: true,
          brandName: true,
          packSize: true,
          gstRate: true,
          coldChain: true,
        },
      },
    },
  });

  return res.json({ batches });
});

const BATCH_STATUSES = ['SALEABLE', 'NEAR_EXPIRY', 'EXPIRED', 'QUARANTINE', 'DAMAGED', 'RETURNED'] as const;

const addBatchSchema = z.object({
  productId: z.string(),
  batchNumber: z.string().trim().min(2),
  mfgDate: z.string().optional().nullable(),
  expiryDate: z.string(),
  purchaseInvoiceNo: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  purchaseRate: z.number().positive(),
  mrp: z.number().positive(),
  ptrRate: z.number().positive(),
  taxRate: z.number().min(0).max(28).optional(),
  qtyReceived: z.number().int().positive(),
  rackLocation: z.string().trim().min(1).default('A-01'),
  coldChainStatus: z.enum(['AMBIENT', 'COLD_2_8C']).default('AMBIENT'),
  status: z.enum(BATCH_STATUSES).optional(),
});

router.post('/batches', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'), async (req, res) => {
  const parsed = addBatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const d = parsed.data;
  const product = await prisma.product.findUnique({ where: { id: d.productId } });
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const expiry = new Date(d.expiryDate);
  if (Number.isNaN(expiry.getTime())) {
    return res.status(400).json({ error: 'Valid expiryDate is required' });
  }
  const mfg = d.mfgDate ? new Date(d.mfgDate) : null;
  if (mfg && Number.isNaN(mfg.getTime())) {
    return res.status(400).json({ error: 'Invalid mfgDate' });
  }

  const duplicate = await prisma.batch.findUnique({
    where: { productId_batchNumber: { productId: d.productId, batchNumber: d.batchNumber } },
  });
  if (duplicate) {
    return res.status(409).json({ error: 'Batch number already exists for this product' });
  }

  const daysToExpiry = Math.ceil((expiry.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  const computedStatus = daysToExpiry <= 0 ? 'EXPIRED' : daysToExpiry <= 90 ? 'NEAR_EXPIRY' : 'SALEABLE';
  const status = d.status ?? computedStatus;

  const batch = await prisma.batch.create({
    data: {
      productId: d.productId,
      batchNumber: d.batchNumber,
      mfgDate: mfg,
      expiryDate: expiry,
      purchaseInvoiceNo: d.purchaseInvoiceNo || null,
      supplierName: d.supplierName || null,
      purchaseRate: d.purchaseRate,
      mrp: d.mrp,
      ptrRate: d.ptrRate,
      taxRate: d.taxRate ?? product.gstRate,
      qtyReceived: d.qtyReceived,
      qtyAvailable: d.qtyReceived,
      rackLocation: d.rackLocation,
      coldChainStatus: d.coldChainStatus,
      status,
    },
    include: {
      product: {
        select: {
          id: true,
          sku: true,
          name: true,
          brandName: true,
          packSize: true,
          gstRate: true,
          coldChain: true,
        },
      },
    },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'STOCK_RECEIPT',
    entity: 'Batch',
    entityId: batch.id,
    newValue: { batchNumber: batch.batchNumber, qtyReceived: batch.qtyReceived, status },
  });

  return res.status(201).json({ batch });
});

const updateBatchSchema = z.object({
  batchNumber: z.string().trim().min(2).optional(),
  mfgDate: z.string().nullable().optional(),
  expiryDate: z.string().optional(),
  purchaseInvoiceNo: z.string().nullable().optional(),
  supplierName: z.string().nullable().optional(),
  purchaseRate: z.number().positive().optional(),
  mrp: z.number().positive().optional(),
  ptrRate: z.number().positive().optional(),
  taxRate: z.number().min(0).max(28).optional(),
  qtyReceived: z.number().int().min(0).optional(),
  qtyAvailable: z.number().int().min(0).optional(),
  qtyReserved: z.number().int().min(0).optional(),
  qtyDamaged: z.number().int().min(0).optional(),
  rackLocation: z.string().trim().min(1).optional(),
  coldChainStatus: z.enum(['AMBIENT', 'COLD_2_8C']).optional(),
  status: z.enum(BATCH_STATUSES).optional(),
  reason: z.string().trim().optional(),
});

router.patch('/batches/:id', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'), async (req, res) => {
  const parsed = updateBatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const existing = await prisma.batch.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Batch not found' });

  const d = parsed.data;
  if (d.batchNumber && d.batchNumber !== existing.batchNumber) {
    const duplicate = await prisma.batch.findFirst({
      where: {
        productId: existing.productId,
        batchNumber: d.batchNumber,
        id: { not: existing.id },
      },
    });
    if (duplicate) {
      return res.status(409).json({ error: 'Batch number already exists for this product' });
    }
  }

  let nextExpiry: Date | undefined;
  if (d.expiryDate !== undefined) {
    nextExpiry = new Date(d.expiryDate);
    if (Number.isNaN(nextExpiry.getTime())) {
      return res.status(400).json({ error: 'Invalid expiryDate' });
    }
  }

  let nextMfg: Date | null | undefined;
  if (d.mfgDate !== undefined) {
    if (d.mfgDate === null || d.mfgDate === '') {
      nextMfg = null;
    } else {
      nextMfg = new Date(d.mfgDate);
      if (Number.isNaN(nextMfg.getTime())) {
        return res.status(400).json({ error: 'Invalid mfgDate' });
      }
    }
  }

  const updateData: any = {
    ...(d.batchNumber !== undefined ? { batchNumber: d.batchNumber } : {}),
    ...(nextMfg !== undefined ? { mfgDate: nextMfg } : {}),
    ...(nextExpiry !== undefined ? { expiryDate: nextExpiry } : {}),
    ...(d.purchaseInvoiceNo !== undefined ? { purchaseInvoiceNo: d.purchaseInvoiceNo || null } : {}),
    ...(d.supplierName !== undefined ? { supplierName: d.supplierName || null } : {}),
    ...(d.purchaseRate !== undefined ? { purchaseRate: d.purchaseRate } : {}),
    ...(d.mrp !== undefined ? { mrp: d.mrp } : {}),
    ...(d.ptrRate !== undefined ? { ptrRate: d.ptrRate } : {}),
    ...(d.taxRate !== undefined ? { taxRate: d.taxRate } : {}),
    ...(d.qtyReceived !== undefined ? { qtyReceived: d.qtyReceived } : {}),
    ...(d.qtyAvailable !== undefined ? { qtyAvailable: d.qtyAvailable } : {}),
    ...(d.qtyReserved !== undefined ? { qtyReserved: d.qtyReserved } : {}),
    ...(d.qtyDamaged !== undefined ? { qtyDamaged: d.qtyDamaged } : {}),
    ...(d.rackLocation !== undefined ? { rackLocation: d.rackLocation } : {}),
    ...(d.coldChainStatus !== undefined ? { coldChainStatus: d.coldChainStatus } : {}),
    ...(d.status !== undefined ? { status: d.status } : {}),
  };

  const updated = await prisma.batch.update({
    where: { id: existing.id },
    data: updateData,
    include: {
      product: {
        select: {
          id: true,
          sku: true,
          name: true,
          brandName: true,
          packSize: true,
          gstRate: true,
          coldChain: true,
        },
      },
    },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'BATCH_UPDATED',
    entity: 'Batch',
    entityId: existing.id,
    oldValue: {
      batchNumber: existing.batchNumber,
      expiryDate: existing.expiryDate,
      rackLocation: existing.rackLocation,
      qtyAvailable: existing.qtyAvailable,
      qtyReserved: existing.qtyReserved,
      status: existing.status,
      mrp: existing.mrp,
    },
    newValue: {
      ...updateData,
      reason: d.reason || 'Updated via Admin FEFO Inventory',
    },
  });

  return res.json({ batch: updated });
});

router.delete('/batches/:id', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'), async (req, res) => {
  const existing = await prisma.batch.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Batch not found' });

  const orderItemCount = await prisma.orderItem.count({ where: { batchId: existing.id } });
  if (orderItemCount > 0) {
    return res.status(400).json({
      error: 'Cannot delete batch linked to existing orders; mark it as QUARANTINE or DAMAGED instead.',
    });
  }

  await prisma.batch.delete({ where: { id: existing.id } });
  await recordAudit({
    userId: req.user!.id,
    action: 'BATCH_DELETED',
    entity: 'Batch',
    entityId: existing.id,
    oldValue: { batchNumber: existing.batchNumber, productId: existing.productId, qtyAvailable: existing.qtyAvailable },
  });

  return res.json({ deleted: true });
});

router.patch('/batches/:id/adjust', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'), async (req, res) => {
  const schema = z.object({
    qtyDelta: z.number().int().optional(),
    qtyDamaged: z.number().int().min(0).optional(),
    status: z.enum(BATCH_STATUSES).optional(),
    reason: z.string().min(2),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const batch = await prisma.batch.findUnique({ where: { id: String(req.params.id) } });
  if (!batch) return res.status(404).json({ error: 'Batch not found' });

  const nextQty = batch.qtyAvailable + (parsed.data.qtyDelta || 0) - (parsed.data.qtyDamaged || 0);
  if (nextQty < 0) {
    return res.status(400).json({ error: 'Negative-stock prevention: available quantity cannot be less than 0' });
  }

  const updated = await prisma.batch.update({
    where: { id: batch.id },
    data: {
      qtyAvailable: nextQty,
      qtyDamaged: { increment: parsed.data.qtyDamaged || 0 },
      status: parsed.data.status ?? batch.status,
    },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'STOCK_ADJUST',
    entity: 'Batch',
    entityId: batch.id,
    oldValue: { qtyAvailable: batch.qtyAvailable, status: batch.status },
    newValue: { qtyAvailable: updated.qtyAvailable, status: updated.status, reason: parsed.data.reason },
  });

  return res.json({ batch: updated });
});

export default router;
