import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const DISPATCH_HUB_COORDS = { lat: 22.7525, lng: 88.3421 }; // Serampore Dispatch Hub

const HOOGHLY_PIN_COORDS: Record<string, { lat: number; lng: number }> = {
  '712201': { lat: 22.7525, lng: 88.3421 }, // Serampore
  '712202': { lat: 22.7420, lng: 88.3478 }, // Mahesh
  '712203': { lat: 22.7485, lng: 88.3360 }, // Mallickpara
  '712204': { lat: 22.7590, lng: 88.3375 }, // Chatra
  '712221': { lat: 22.8015, lng: 88.3428 }, // Angus
  '712222': { lat: 22.7905, lng: 88.3264 }, // Baidyabati
  '712223': { lat: 22.7712, lng: 88.3248 }, // Sheoraphuli
  '712232': { lat: 22.6778, lng: 88.3465 }, // Bhadrakali
  '712233': { lat: 22.6902, lng: 88.3489 }, // Hindmotor
  '712234': { lat: 22.7058, lng: 88.3164 }, // Kanaipur
  '712235': { lat: 22.7024, lng: 88.3498 }, // Konnagar
  '712245': { lat: 22.6650, lng: 88.3352 }, // Makhla
  '712246': { lat: 22.7105, lng: 88.3312 }, // Nabagram
  '712248': { lat: 22.7196, lng: 88.3536 }, // Rishra
  '712249': { lat: 22.7458, lng: 88.3320 }, // Prabasnagar
  '712250': { lat: 22.7284, lng: 88.3412 }, // Morepukur
  '712258': { lat: 22.6685, lng: 88.3418 }, // Uttarpara
};

function resolveDestinationCoords(deliveryAddressJson: string): {
  lat: number;
  lng: number;
  addressSummary: string;
} {
  try {
    const addr = JSON.parse(deliveryAddressJson || '{}');
    const summary = [addr.line1, addr.area, addr.city, addr.pinCode].filter(Boolean).join(', ');
    if (typeof addr.lat === 'number' && typeof addr.lng === 'number') {
      return { lat: addr.lat, lng: addr.lng, addressSummary: summary };
    }
    const pinCoord = HOOGHLY_PIN_COORDS[String(addr.pinCode || '').trim()];
    if (pinCoord) {
      return { ...pinCoord, addressSummary: summary };
    }
    return { lat: 22.7350, lng: 88.3450, addressSummary: summary };
  } catch {
    return { lat: 22.7350, lng: 88.3450, addressSummary: '' };
  }
}

function computeDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

router.post('/assign', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'PICKER'), async (req, res) => {
  const schema = z.object({ orderId: z.string(), riderId: z.string() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'orderId and riderId required' });

  const order = await prisma.order.findUnique({
    where: { id: parsed.data.orderId },
    include: { items: { include: { product: true } } },
  });
  if (!order) return res.status(404).json({ error: 'Order not found' });

  // Compliance check: never dispatch Rx order without pharmacist approval
  const hasRx = order.items.some((i) => i.product.prescriptionRequired);
  if (hasRx && !['APPROVED', 'PARTIALLY_APPROVED'].includes(order.prescriptionStatus)) {
    return res.status(403).json({ error: 'Cannot dispatch Rx order without pharmacist approval' });
  }

  const dest = resolveDestinationCoords(order.deliveryAddressJson);

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      riderId: parsed.data.riderId,
      deliveryStatus: 'ASSIGNED',
      status: 'DISPATCHED',
      riderLat: order.riderLat ?? DISPATCH_HUB_COORDS.lat,
      riderLng: order.riderLng ?? DISPATCH_HUB_COORDS.lng,
      destinationLat: order.destinationLat ?? dest.lat,
      destinationLng: order.destinationLng ?? dest.lng,
    },
  });

  return res.json({ order: updated });
});

router.post('/:orderId/status', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'DELIVERY_STAFF'), async (req, res) => {
  const schema = z.object({
    deliveryStatus: z.enum(['OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED']),
    deliveryOtp: z.string().optional(),
    proofOfDeliveryUrl: z.string().optional(),
    failedReason: z.string().optional(),
    cashCollected: z.boolean().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    heading: z.number().min(0).max(360).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const order = await prisma.order.findUnique({ where: { id: String(req.params.orderId) } });
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (parsed.data.deliveryStatus === 'DELIVERED' && order.deliveryOtp && parsed.data.deliveryOtp !== order.deliveryOtp) {
    return res.status(400).json({ error: 'Invalid delivery OTP' });
  }

  const orderStatusMap: Record<string, string> = {
    OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
    DELIVERED: 'DELIVERED',
    FAILED: 'READY_FOR_DISPATCH',
  };

  const dest = resolveDestinationCoords(order.deliveryAddressJson);
  const startLat = parsed.data.lat ?? order.riderLat ?? DISPATCH_HUB_COORDS.lat;
  const startLng = parsed.data.lng ?? order.riderLng ?? DISPATCH_HUB_COORDS.lng;

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      deliveryStatus: parsed.data.deliveryStatus,
      status: orderStatusMap[parsed.data.deliveryStatus],
      proofOfDeliveryUrl: parsed.data.proofOfDeliveryUrl,
      failedReason: parsed.data.failedReason,
      ...(req.user!.role === 'DELIVERY_STAFF' && !order.riderId ? { riderId: req.user!.id } : {}),
      ...(parsed.data.deliveryStatus === 'OUT_FOR_DELIVERY'
        ? {
            riderLat: startLat,
            riderLng: startLng,
            riderHeading: parsed.data.heading ?? order.riderHeading ?? 0,
            riderLocationUpdatedAt: new Date(),
            destinationLat: order.destinationLat ?? dest.lat,
            destinationLng: order.destinationLng ?? dest.lng,
          }
        : {}),
      ...(parsed.data.cashCollected ? { paymentStatus: 'PAID' } : {}),
    },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'DELIVERY_UPDATE',
    entity: 'Order',
    entityId: order.id,
    newValue: { deliveryStatus: parsed.data.deliveryStatus },
  });

  return res.json({ order: updated });
});

// Live GPS ping from delivery partner app or ops console
router.post('/:orderId/location', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'DELIVERY_STAFF'), async (req, res) => {
  const schema = z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    heading: z.number().min(0).max(360).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const order = await prisma.order.findUnique({ where: { id: String(req.params.orderId) } });
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (req.user!.role === 'DELIVERY_STAFF' && order.riderId && order.riderId !== req.user!.id) {
    return res.status(403).json({ error: 'Forbidden: Order is assigned to another delivery partner' });
  }

  const dest = resolveDestinationCoords(order.deliveryAddressJson);
  const destLat = order.destinationLat ?? dest.lat;
  const destLng = order.destinationLng ?? dest.lng;

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      riderLat: parsed.data.lat,
      riderLng: parsed.data.lng,
      riderHeading: parsed.data.heading ?? order.riderHeading ?? 0,
      riderLocationUpdatedAt: new Date(),
      destinationLat: destLat,
      destinationLng: destLng,
    },
  });

  const distanceKm = computeDistanceKm(parsed.data.lat, parsed.data.lng, destLat, destLng);
  const etaMinutes = Math.max(2, Math.ceil((distanceKm / 24) * 60));

  return res.json({
    riderLocation: {
      lat: updated.riderLat,
      lng: updated.riderLng,
      heading: updated.riderHeading,
      updatedAt: updated.riderLocationUpdatedAt,
    },
    distanceKm,
    etaMinutes,
  });
});

// Live tracking endpoint for Retail & Wholesale customers (plus staff/rider)
router.get('/:orderId/track', requireAuth, async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: String(req.params.orderId) },
    include: {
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
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const isStaff = ['SUPER_ADMIN', 'MANAGER', 'PICKER', 'BILLING_STAFF', 'SUPPORT_AGENT'].includes(req.user!.role);
  const isOwner = order.userId === req.user!.id;
  const isAssignedRider = order.riderId === req.user!.id;

  if (!isOwner && !isStaff && !isAssignedRider) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const dest = resolveDestinationCoords(order.deliveryAddressJson);
  const destLat = order.destinationLat ?? dest.lat;
  const destLng = order.destinationLng ?? dest.lng;
  const riderLat = order.riderLat ?? DISPATCH_HUB_COORDS.lat;
  const riderLng = order.riderLng ?? DISPATCH_HUB_COORDS.lng;
  const distanceKm = computeDistanceKm(riderLat, riderLng, destLat, destLng);
  const etaMinutes = Math.max(2, Math.ceil((distanceKm / 24) * 60));

  return res.json({
    orderId: order.id,
    orderNumber: order.orderNumber,
    storefront: order.storefront,
    status: order.status,
    deliveryStatus: order.deliveryStatus,
    deliveryOtp: order.deliveryOtp,
    rider: order.rider
      ? {
          id: order.rider.id,
          name: order.rider.name,
          mobile: order.rider.mobile,
          vehicleType: order.rider.staffProfile?.vehicleType || 'SCOOTER',
          vehicleNumber: order.rider.staffProfile?.vehicleNumber || null,
        }
      : null,
    riderLocation: {
      lat: riderLat,
      lng: riderLng,
      heading: order.riderHeading ?? 0,
      updatedAt: order.riderLocationUpdatedAt ?? order.updatedAt,
    },
    destination: {
      lat: destLat,
      lng: destLng,
      addressSummary: dest.addressSummary,
    },
    distanceKm,
    etaMinutes,
  });
});

export default router;
