import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const registerWholesaleSchema = z.object({
  businessName: z.string().min(2),
  ownerName: z.string().min(2),
  gstin: z.string().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid 15-character Indian GSTIN'),
  pan: z.string().optional(),
  drugLicenceNumber: z.string().min(4),
  drugLicenceDocUrl: z.string().optional(),
  businessAddress: z.string().min(5),
  pinCode: z.string().regex(/^\d{6}$/),
  deliveryArea: z.string().min(2),
  customerCategory: z.enum(['CHEMIST', 'PHARMACY', 'CLINIC', 'HOSPITAL', 'RESELLER']).default('CHEMIST'),
  preferredPaymentMethod: z.string().default('CREDIT_ACCOUNT'),
});

router.post('/register', requireAuth, async (req, res) => {
  const parsed = registerWholesaleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const existing = await prisma.wholesaleBuyer.findUnique({ where: { userId: req.user!.id } });
  if (existing) {
    return res.status(400).json({ error: 'Wholesale profile already exists for this user' });
  }

  const buyer = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: req.user!.id },
      data: { role: 'WHOLESALE_BUYER', kycStatus: 'PENDING', preferredStorefront: 'WHOLESALE' },
    });
    return tx.wholesaleBuyer.create({
      data: {
        userId: req.user!.id,
        ...parsed.data,
        kycStatus: 'PENDING',
      },
    });
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'WHOLESALE_REGISTER',
    entity: 'WholesaleBuyer',
    entityId: buyer.id,
    newValue: { businessName: buyer.businessName, gstin: buyer.gstin },
  });

  return res.status(201).json({ wholesaleBuyer: buyer });
});

router.get('/me', requireAuth, async (req, res) => {
  const buyer = await prisma.wholesaleBuyer.findUnique({
    where: { userId: req.user!.id },
    include: { priceLists: { include: { product: { select: { id: true, name: true, sku: true, mrp: true, ptrRate: true } } } } },
  });
  if (!buyer) return res.status(404).json({ error: 'Wholesale profile not found' });
  return res.json({ wholesaleBuyer: buyer });
});

router.get('/buyers', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'BILLING_STAFF', 'SALESPERSON'), async (_req, res) => {
  const buyers = await prisma.wholesaleBuyer.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, name: true, mobile: true, email: true, status: true } },
    },
  });
  return res.json({ buyers });
});

const approveBuyerSchema = z.object({
  kycStatus: z.enum(['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED']),
  creditLimit: z.number().min(0).optional(),
  creditDays: z.number().int().min(0).max(180).optional(),
  creditHold: z.boolean().optional(),
  customerCategory: z.string().optional(),
});

router.patch('/buyers/:id/review', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'BILLING_STAFF'), async (req, res) => {
  const parsed = approveBuyerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const existing = await prisma.wholesaleBuyer.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Wholesale buyer not found' });

  const updated = await prisma.$transaction(async (tx) => {
    const wb = await tx.wholesaleBuyer.update({
      where: { id: existing.id },
      data: parsed.data,
    });
    await tx.user.update({
      where: { id: existing.userId },
      data: { kycStatus: parsed.data.kycStatus },
    });
    return wb;
  });

  await prisma.notification.create({
    data: {
      userId: existing.userId,
      channel: 'IN_APP',
      title: `Wholesale KYC ${parsed.data.kycStatus}`,
      body:
        parsed.data.kycStatus === 'APPROVED'
          ? `Your wholesale account (${existing.businessName}) is approved! Credit limit: ₹${updated.creditLimit}.`
          : `Your wholesale account status is now ${parsed.data.kycStatus}.`,
    },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'WHOLESALE_KYC_REVIEW',
    entity: 'WholesaleBuyer',
    entityId: existing.id,
    oldValue: { kycStatus: existing.kycStatus, creditLimit: existing.creditLimit },
    newValue: parsed.data,
  });

  return res.json({ wholesaleBuyer: updated });
});

export default router;
