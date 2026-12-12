import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const uploadRxSchema = z.object({
  fileUrl: z.string().min(1),
  fileType: z.enum(['IMAGE', 'PDF']).default('IMAGE'),
  doctorName: z.string().optional(),
  doctorRegNo: z.string().optional(),
  prescriptionDate: z.string().optional(),
  diagnosis: z.string().optional(),
});

router.post('/', requireAuth, async (req, res) => {
  const parsed = uploadRxSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const rx = await prisma.prescription.create({
    data: {
      userId: req.user!.id,
      fileUrl: parsed.data.fileUrl,
      fileType: parsed.data.fileType,
      doctorName: parsed.data.doctorName,
      doctorRegNo: parsed.data.doctorRegNo,
      prescriptionDate: parsed.data.prescriptionDate ? new Date(parsed.data.prescriptionDate) : null,
      diagnosis: parsed.data.diagnosis,
      status: 'UPLOADED',
    },
  });

  return res.status(201).json({ prescription: rx });
});

router.get('/', requireAuth, async (req, res) => {
  const isPharmacistOrAdmin = ['SUPER_ADMIN', 'MANAGER', 'PHARMACIST', 'SUPPORT_AGENT'].includes(req.user!.role);
  const where = isPharmacistOrAdmin ? {} : { userId: req.user!.id };

  const prescriptions = await prisma.prescription.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, name: true, mobile: true } },
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          grandTotal: true,
          items: { include: { product: { select: { name: true, genericName: true, prescriptionRequired: true, scheduleCategory: true } } } },
        },
      },
      verifiedBy: { select: { id: true, name: true } },
    },
  });

  return res.json({ prescriptions });
});

const verifyRxSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED']),
  remarks: z.string().optional(),
  validDays: z.number().int().min(1).max(365).default(30),
});

router.post('/:id/verify', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'PHARMACIST'), async (req, res) => {
  const parsed = verifyRxSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const existing = await prisma.prescription.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Prescription not found' });

  const { status, remarks, validDays } = parsed.data;
  const validUntil = new Date(Date.now() + validDays * 24 * 60 * 60 * 1000);

  const updated = await prisma.prescription.update({
    where: { id: existing.id },
    data: {
      status,
      remarks,
      verifiedById: req.user!.id,
      validUntil,
    },
  });

  // Update linked order status
  if (existing.orderId) {
    let orderStatus = 'PRESCRIPTION_UNDER_REVIEW';
    if (status === 'APPROVED' || status === 'PARTIALLY_APPROVED') orderStatus = 'CONFIRMED';
    if (status === 'REJECTED') orderStatus = 'PRESCRIPTION_REJECTED';

    await prisma.order.update({
      where: { id: existing.orderId },
      data: {
        prescriptionStatus: status,
        status: orderStatus,
      },
    });
  }

  await prisma.notification.create({
    data: {
      userId: existing.userId,
      channel: 'IN_APP',
      title: `Prescription ${status.replace('_', ' ')}`,
      body: remarks || `Your prescription has been marked ${status.toLowerCase()} by our pharmacist.`,
    },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'RX_VERIFY',
    entity: 'Prescription',
    entityId: existing.id,
    oldValue: { status: existing.status },
    newValue: { status, remarks },
  });

  return res.json({ prescription: updated });
});

export default router;
