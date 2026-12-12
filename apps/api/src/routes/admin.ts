import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getUploadsRoot } from '../lib/uploads';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { hashPassword } from '../lib/password';
import { ADMIN_PORTAL_ROLES } from '../lib/roles';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

const uploadsRoot = getUploadsRoot();
const bannerUploadsDir = path.join(uploadsRoot, 'banners');
const productUploadsDir = path.join(uploadsRoot, 'products');
fs.mkdirSync(bannerUploadsDir, { recursive: true });
fs.mkdirSync(productUploadsDir, { recursive: true });

function createImageUpload(destDir: string, prefix: string) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, destDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '.png').toLowerCase();
        const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.png';
        cb(null, `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
      },
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ok = /^image\/(png|jpeg|jpg|webp)$/i.test(file.mimetype);
      if (!ok) return cb(new Error('Only PNG, JPG, and WebP images are supported'));
      cb(null, true);
    },
  });
}

const bannerUpload = createImageUpload(bannerUploadsDir, 'banner');
const productUpload = createImageUpload(productUploadsDir, 'product');

// Section 6.14 Dashboard KPIs (restricted to management/admin, not pharmacists or riders)
router.get('/dashboard', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'BILLING_STAFF', 'INVENTORY_STAFF'), async (_req, res) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [
    todayOrders,
    pendingPrescriptions,
    awaitingPacking,
    outForDelivery,
    deliveredOrders,
    nearExpiryBatches,
    expiredBatches,
    wholesaleBuyers,
    recentOrders,
  ] = await Promise.all([
    prisma.order.findMany({ where: { createdAt: { gte: startOfDay } } }),
    prisma.prescription.count({ where: { status: { in: ['UPLOADED', 'UNDER_REVIEW'] } } }),
    prisma.order.count({ where: { status: { in: ['CONFIRMED', 'PICKING'] } } }),
    prisma.order.count({ where: { status: 'OUT_FOR_DELIVERY' } }),
    prisma.order.count({ where: { status: 'DELIVERED' } }),
    prisma.batch.count({
      where: {
        status: 'NEAR_EXPIRY',
        qtyAvailable: { gt: 0 },
      },
    }),
    prisma.batch.count({
      where: {
        OR: [{ status: 'EXPIRED' }, { expiryDate: { lte: new Date() } }],
        qtyAvailable: { gt: 0 },
      },
    }),
    prisma.wholesaleBuyer.findMany({ where: { kycStatus: 'APPROVED' } }),
    prisma.order.findMany({
      take: 8,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true, mobile: true } } },
    }),
  ]);

  const todaySalesValue = todayOrders.reduce((s, o) => s + o.grandTotal, 0);
  const retailSales = todayOrders.filter((o) => o.storefront === 'RETAIL').reduce((s, o) => s + o.grandTotal, 0);
  const wholesaleSales = todayOrders.filter((o) => o.storefront === 'WHOLESALE').reduce((s, o) => s + o.grandTotal, 0);
  const outstandingReceivables = wholesaleBuyers.reduce((s, b) => s + b.outstandingBalance, 0);

  return res.json({
    kpis: {
      todayOrdersCount: todayOrders.length,
      todaySalesValue: Number(todaySalesValue.toFixed(2)),
      retailSales: Number(retailSales.toFixed(2)),
      wholesaleSales: Number(wholesaleSales.toFixed(2)),
      pendingPrescriptions,
      awaitingPacking,
      outForDelivery,
      deliveredOrders,
      nearExpiryBatches,
      expiredBatches,
      outstandingReceivables: Number(outstandingReceivables.toFixed(2)),
    },
    recentOrders,
  });
});

// Store Catalogue Product Listing, Upload & Management (synced live to Web & Mobile)
const productSchema = z.object({
  sku: z.string().trim().min(2),
  name: z.string().trim().min(2),
  brandName: z.string().trim().min(2),
  genericName: z.string().trim().min(2),
  composition: z.string().trim().min(2),
  manufacturer: z.string().trim().min(2),
  category: z.string().trim().min(2),
  dosageForm: z.string().trim().min(2),
  packSize: z.string().trim().min(1),
  unitOfSale: z.string().trim().min(1),
  hsnCode: z.string().trim().min(4),
  gstRate: z.number().min(0).max(28),
  mrp: z.number().positive(),
  purchaseRate: z.number().positive(),
  ptrRate: z.number().positive(),
  retailPrice: z.number().positive(),
  wholesalePrice: z.number().positive(),
  imageUrl: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  storageConditions: z.string().trim().optional().nullable(),
  returnPolicy: z.string().trim().optional(),
  searchKeywords: z.string().trim().optional().nullable(),
  prescriptionRequired: z.boolean().default(false),
  scheduleCategory: z.string().trim().optional().nullable(),
  coldChain: z.boolean().default(false),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  initialStockQty: z.number().int().min(0).optional(),
  initialBatchNumber: z.string().trim().optional(),
  initialExpiryDate: z.string().optional(),
  rackLocation: z.string().trim().optional(),
});

router.get(
  '/products',
  requireAuth,
  requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF', 'PHARMACIST'),
  async (req, res) => {
    const { q, category } = req.query as Record<string, string>;
    const where: any = {};
    if (category && category !== 'ALL') {
      where.category = category;
    }
    if (q && q.trim()) {
      const term = q.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { sku: { contains: term, mode: 'insensitive' } },
        { brandName: { contains: term, mode: 'insensitive' } },
        { genericName: { contains: term, mode: 'insensitive' } },
        { manufacturer: { contains: term, mode: 'insensitive' } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
      include: {
        batches: {
          where: { status: { in: ['SALEABLE', 'NEAR_EXPIRY'] }, qtyAvailable: { gt: 0 } },
          select: { id: true, qtyAvailable: true, expiryDate: true },
        },
        _count: { select: { batches: true } },
      },
    });

    return res.json({
      products: products.map((p) => ({
        ...p,
        availableStock: p.batches.reduce((sum, b) => sum + b.qtyAvailable, 0),
        batchCount: p._count.batches,
      })),
    });
  }
);

router.post(
  '/products/upload',
  requireAuth,
  requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'),
  productUpload.single('image'),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Product image file is required' });
    }
    return res.status(201).json({ imageUrl: `/api/uploads/products/${req.file.filename}` });
  }
);

router.post(
  '/products',
  requireAuth,
  requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'),
  async (req, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const {
      initialStockQty,
      initialBatchNumber,
      initialExpiryDate,
      rackLocation,
      ...productFields
    } = parsed.data;

    const existingSku = await prisma.product.findUnique({ where: { sku: productFields.sku } });
    if (existingSku) {
      return res.status(409).json({ error: `SKU "${productFields.sku}" already exists` });
    }

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          ...productFields,
          imageUrl: productFields.imageUrl || null,
          description: productFields.description || null,
          storageConditions: productFields.storageConditions || null,
          scheduleCategory: productFields.scheduleCategory || null,
          searchKeywords: productFields.searchKeywords || null,
        },
      });

      if (initialStockQty && initialStockQty > 0) {
        const defaultExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
        const expiry = initialExpiryDate ? new Date(initialExpiryDate) : defaultExpiry;
        const validExpiry = Number.isNaN(expiry.getTime()) ? defaultExpiry : expiry;
        const daysToExpiry = Math.ceil((validExpiry.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
        const batchStatus = daysToExpiry <= 0 ? 'EXPIRED' : daysToExpiry <= 90 ? 'NEAR_EXPIRY' : 'SALEABLE';

        await tx.batch.create({
          data: {
            productId: created.id,
            batchNumber:
              initialBatchNumber && initialBatchNumber.length >= 2
                ? initialBatchNumber
                : `B-${Date.now().toString().slice(-6)}`,
            expiryDate: validExpiry,
            purchaseRate: created.purchaseRate,
            mrp: created.mrp,
            ptrRate: created.ptrRate,
            taxRate: created.gstRate,
            qtyReceived: initialStockQty,
            qtyAvailable: initialStockQty,
            rackLocation: rackLocation && rackLocation.length >= 1 ? rackLocation : 'A-01',
            coldChainStatus: created.coldChain ? 'COLD_2_8C' : 'AMBIENT',
            status: batchStatus,
          },
        });
      }

      return created;
    });

    await recordAudit({
      userId: req.user!.id,
      action: 'PRODUCT_CREATED',
      entity: 'Product',
      entityId: product.id,
      newValue: {
        sku: product.sku,
        name: product.name,
        retailPrice: product.retailPrice,
        initialStockQty: initialStockQty ?? 0,
      },
    });

    return res.status(201).json({ product });
  }
);

router.patch(
  '/products/:id',
  requireAuth,
  requireRole('SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'),
  async (req, res) => {
    const updateSchema = productSchema
      .omit({ initialStockQty: true, initialBatchNumber: true, initialExpiryDate: true, rackLocation: true })
      .partial();
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const existing = await prisma.product.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) return res.status(404).json({ error: 'Product not found' });

    if (parsed.data.sku && parsed.data.sku !== existing.sku) {
      const conflict = await prisma.product.findUnique({ where: { sku: parsed.data.sku } });
      if (conflict) return res.status(409).json({ error: `SKU "${parsed.data.sku}" already exists` });
    }

    const updated = await prisma.product.update({
      where: { id: existing.id },
      data: parsed.data,
    });

    await recordAudit({
      userId: req.user!.id,
      action: 'PRODUCT_UPDATED',
      entity: 'Product',
      entityId: existing.id,
      oldValue: { name: existing.name, retailPrice: existing.retailPrice, isActive: existing.isActive },
      newValue: parsed.data,
    });

    return res.json({ product: updated });
  }
);

router.delete(
  '/products/:id',
  requireAuth,
  requireRole('SUPER_ADMIN', 'MANAGER'),
  async (req, res) => {
    const existing = await prisma.product.findUnique({
      where: { id: String(req.params.id) },
      include: { _count: { select: { orderItems: true, cartItems: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Product not found' });

    if (existing._count.orderItems > 0 || existing._count.cartItems > 0) {
      const archived = await prisma.product.update({
        where: { id: existing.id },
        data: { isActive: false },
      });
      return res.json({ archived: true, product: archived });
    }

    await prisma.product.delete({ where: { id: existing.id } });
    await recordAudit({
      userId: req.user!.id,
      action: 'PRODUCT_DELETED',
      entity: 'Product',
      entityId: existing.id,
      oldValue: { sku: existing.sku, name: existing.name },
    });

    return res.json({ deleted: true });
  }
);

router.patch('/products/:id/pricing', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const schema = z.object({
    mrp: z.number().positive().optional(),
    retailPrice: z.number().positive().optional(),
    wholesalePrice: z.number().positive().optional(),
    ptrRate: z.number().positive().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const existing = await prisma.product.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  const updated = await prisma.product.update({ where: { id: existing.id }, data: parsed.data });
  await recordAudit({
    userId: req.user!.id,
    action: 'PRICE_CHANGE',
    entity: 'Product',
    entityId: existing.id,
    oldValue: { mrp: existing.mrp, retailPrice: existing.retailPrice, wholesalePrice: existing.wholesalePrice },
    newValue: parsed.data,
  });

  return res.json({ product: updated });
});

router.get('/audit-logs', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (_req, res) => {
  const logs = await prisma.auditLog.findMany({
    take: 100,
    orderBy: { createdAt: 'desc' },
    include: { user: { select: { name: true, mobile: true, role: true } } },
  });
  return res.json({ logs });
});

router.get('/riders', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'PICKER'), async (_req, res) => {
  const riders = await prisma.user.findMany({
    where: { role: 'DELIVERY_STAFF', status: 'ACTIVE' },
    select: {
      id: true,
      name: true,
      mobile: true,
      staffProfile: {
        select: {
          employeeCode: true,
          partnerAgency: true,
          vehicleType: true,
          vehicleNumber: true,
          assignedZones: true,
          isAvailableForDispatch: true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });
  return res.json({ riders });
});

router.get('/reports/gst-sales', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER', 'BILLING_STAFF'), async (_req, res) => {
  const invoices = await prisma.invoice.findMany({
    orderBy: { createdAt: 'desc' },
    include: { order: { select: { orderNumber: true, storefront: true, createdAt: true } } },
  });
  return res.json({ invoices });
});

// Promotional Banners Management (Admin Dashboard controlled)
const bannerSchema = z.object({
  title: z.string().trim().optional().default(''),
  subtitle: z.string().trim().optional().nullable(),
  badge: z.string().trim().optional().nullable(),
  imageUrl: z.string().trim().min(1, 'Banner image URL is required'),
  ctaLabel: z.string().trim().optional().nullable(),
  ctaLink: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

router.get('/banners', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (_req, res) => {
  const banners = await prisma.promoBanner.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  });
  return res.json({ banners });
});

router.post(
  '/banners/upload',
  requireAuth,
  requireRole('SUPER_ADMIN', 'MANAGER'),
  bannerUpload.single('image'),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Image file is required' });
    }
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const imageUrl = `${baseUrl}/api/uploads/banners/${req.file.filename}`;
    return res.status(201).json({ imageUrl });
  }
);

router.post('/banners', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const createSchema = bannerSchema.extend({
    notifyMobile: z.boolean().optional(),
  });
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const { notifyMobile, ...bannerData } = parsed.data;
  const banner = await prisma.promoBanner.create({ data: bannerData });
  await recordAudit({
    userId: req.user!.id,
    action: 'BANNER_CREATED',
    entity: 'PromoBanner',
    entityId: banner.id,
    newValue: { title: banner.title, imageUrl: banner.imageUrl, isActive: banner.isActive },
  });

  if (notifyMobile && banner.isActive) {
    await prisma.offerNotification.create({
      data: {
        title: banner.title.trim() || 'New Offer on SubhOne MediStore',
        body: banner.subtitle?.trim() || 'Tap to check new deals and savings in the store.',
        badge: banner.badge?.trim() || 'NEW OFFER',
        imageUrl: banner.imageUrl,
        targetStorefront: 'ALL',
        sentById: req.user!.id,
      },
    });
  }

  return res.status(201).json({ banner });
});

router.patch('/banners/:id', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const parsed = bannerSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const existing = await prisma.promoBanner.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Banner not found' });

  const updated = await prisma.promoBanner.update({
    where: { id: existing.id },
    data: parsed.data,
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'BANNER_UPDATED',
    entity: 'PromoBanner',
    entityId: updated.id,
    oldValue: { title: existing.title, imageUrl: existing.imageUrl, isActive: existing.isActive, sortOrder: existing.sortOrder },
    newValue: parsed.data,
  });

  return res.json({ banner: updated });
});

router.delete('/banners/:id', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const existing = await prisma.promoBanner.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Banner not found' });

  await prisma.promoBanner.delete({ where: { id: existing.id } });
  await recordAudit({
    userId: req.user!.id,
    action: 'BANNER_DELETED',
    entity: 'PromoBanner',
    entityId: existing.id,
    oldValue: { title: existing.title, imageUrl: existing.imageUrl },
  });

  return res.json({ deleted: true });
});

// Mobile Store App Theme / Notification Bar Colour (live synced to Store Mobile App)
const DEFAULT_MOBILE_THEME = {
  statusBarColor: '#EBDEFA',
  lightStatusBarIcons: true,
};

router.get('/theme', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (_req, res) => {
  const row = await prisma.appSetting.findUnique({ where: { key: 'mobile_theme' } });
  if (!row) return res.json(DEFAULT_MOBILE_THEME);
  try {
    return res.json(JSON.parse(row.value));
  } catch {
    return res.json(DEFAULT_MOBILE_THEME);
  }
});

router.patch('/theme', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const schema = z.object({
    statusBarColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Enter a valid 6-digit hex color like #EBDEFA'),
    lightStatusBarIcons: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const hex = parsed.data.statusBarColor.toUpperCase();
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const lightIcons = parsed.data.lightStatusBarIcons ?? luminance > 0.6;
  const payload = { statusBarColor: hex, lightStatusBarIcons: lightIcons };

  await prisma.appSetting.upsert({
    where: { key: 'mobile_theme' },
    update: { value: JSON.stringify(payload) },
    create: { key: 'mobile_theme', value: JSON.stringify(payload) },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'THEME_UPDATED',
    entity: 'AppSetting',
    entityId: 'mobile_theme',
    newValue: payload,
  });

  return res.json(payload);
});

// Send & Manage Mobile App Offer / Deal Notifications
const offerNotificationSchema = z.object({
  title: z.string().trim().min(2, 'Notification title is required'),
  body: z.string().trim().min(3, 'Notification message is required'),
  badge: z.string().trim().optional().nullable(),
  promoCode: z.string().trim().optional().nullable(),
  targetStorefront: z.enum(['ALL', 'RETAIL', 'WHOLESALE']).default('ALL'),
  category: z.string().trim().optional().nullable(),
  imageUrl: z.string().trim().optional().nullable(),
});

router.get('/offer-notifications', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (_req, res) => {
  const notifications = await prisma.offerNotification.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return res.json({ notifications });
});

router.post('/offer-notifications', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const parsed = offerNotificationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const data = parsed.data;
  const offer = await prisma.offerNotification.create({
    data: {
      title: data.title,
      body: data.body,
      badge: data.badge?.trim() || 'OFFER ALERT',
      promoCode: data.promoCode?.trim() ? data.promoCode.trim().toUpperCase() : null,
      targetStorefront: data.targetStorefront,
      category: data.category?.trim() || null,
      imageUrl: data.imageUrl?.trim() || null,
      sentById: req.user!.id,
    },
  });

  // Also log IN_APP / PUSH notification records for matching registered customer accounts
  const roleFilter =
    data.targetStorefront === 'RETAIL'
      ? ['RETAIL_CUSTOMER']
      : data.targetStorefront === 'WHOLESALE'
        ? ['WHOLESALE_BUYER']
        : ['RETAIL_CUSTOMER', 'WHOLESALE_BUYER'];

  const customers = await prisma.user.findMany({
    where: { role: { in: roleFilter }, status: 'ACTIVE' },
    select: { id: true },
  });

  if (customers.length > 0) {
    await prisma.notification.createMany({
      data: customers.map((c) => ({
        userId: c.id,
        channel: 'PUSH',
        title: offer.title,
        body: offer.promoCode ? `${offer.body} (Code: ${offer.promoCode})` : offer.body,
        status: 'SENT',
      })),
    });
  }

  await recordAudit({
    userId: req.user!.id,
    action: 'OFFER_NOTIFICATION_SENT',
    entity: 'OfferNotification',
    entityId: offer.id,
    newValue: {
      title: offer.title,
      promoCode: offer.promoCode,
      targetStorefront: offer.targetStorefront,
      recipientsCount: customers.length,
    },
  });

  return res.status(201).json({ notification: offer, recipientsCount: customers.length });
});

router.delete('/offer-notifications/:id', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const existing = await prisma.offerNotification.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Notification not found' });

  await prisma.offerNotification.delete({ where: { id: existing.id } });
  await recordAudit({
    userId: req.user!.id,
    action: 'OFFER_NOTIFICATION_DELETED',
    entity: 'OfferNotification',
    entityId: existing.id,
  });

  return res.json({ deleted: true });
});

// Staff & Delivery Partners Management (Admin Dashboard)
const STAFF_ROLES_ENUM = z.enum(ADMIN_PORTAL_ROLES);
const STAFF_STATUS_ENUM = z.enum(['ACTIVE', 'SUSPENDED', 'BLACKLISTED']);
const STAFF_KYC_ENUM = z.enum(['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED']);
const EMPLOYMENT_TYPES = z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'PARTNER']);

const staffProfileInputSchema = z.object({
  employeeCode: z.string().trim().optional().nullable(),
  department: z.string().trim().optional().nullable(),
  designation: z.string().trim().optional().nullable(),
  employmentType: EMPLOYMENT_TYPES.optional(),
  shiftTiming: z.string().trim().optional().nullable(),
  dateOfJoining: z.string().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  emergencyContactName: z.string().trim().optional().nullable(),
  emergencyContactPhone: z.string().trim().optional().nullable(),
  governmentIdType: z.string().trim().optional().nullable(),
  governmentIdNumber: z.string().trim().optional().nullable(),
  pharmacistRegNo: z.string().trim().optional().nullable(),
  bankAccountNumber: z.string().trim().optional().nullable(),
  bankIfsc: z.string().trim().optional().nullable(),
  upiId: z.string().trim().optional().nullable(),
  partnerAgency: z.string().trim().optional().nullable(),
  vehicleType: z.string().trim().optional().nullable(),
  vehicleNumber: z.string().trim().optional().nullable(),
  drivingLicenceNo: z.string().trim().optional().nullable(),
  drivingLicenceExpiry: z.string().optional().nullable(),
  assignedZones: z.string().trim().optional().nullable(),
  isAvailableForDispatch: z.boolean().optional(),
  baseSalaryOrPayout: z.number().min(0).optional(),
  notes: z.string().trim().optional().nullable(),
});

const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Name is required'),
  mobile: z.string().trim().regex(/^\d{10,15}$/, 'Valid mobile number (10-15 digits) is required'),
  email: z.string().trim().email('Valid email address is required').optional().nullable().or(z.literal('')),
  password: z.string().min(6, 'Password must be at least 6 characters').optional().or(z.literal('')),
  role: STAFF_ROLES_ENUM,
  status: STAFF_STATUS_ENUM.default('ACTIVE'),
  kycStatus: STAFF_KYC_ENUM.default('APPROVED'),
  profile: staffProfileInputSchema.optional(),
});

const updateStaffSchema = z.object({
  name: z.string().trim().min(2).optional(),
  mobile: z.string().trim().regex(/^\d{10,15}$/, 'Valid mobile number (10-15 digits) is required').optional(),
  email: z.string().trim().email('Valid email address is required').optional().nullable().or(z.literal('')),
  password: z.string().min(6, 'Password must be at least 6 characters').optional().or(z.literal('')),
  role: STAFF_ROLES_ENUM.optional(),
  status: STAFF_STATUS_ENUM.optional(),
  kycStatus: STAFF_KYC_ENUM.optional(),
  profile: staffProfileInputSchema.optional(),
});

function parseOptionalDate(value?: string | null): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value.trim() === '') return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date value: ${value}`);
  }
  return parsed;
}

function buildStaffProfilePayload(profile?: z.infer<typeof staffProfileInputSchema>) {
  if (!profile) return {};
  const joiningDate = parseOptionalDate(profile.dateOfJoining);
  const licenceExpiry = parseOptionalDate(profile.drivingLicenceExpiry);

  return {
    ...(profile.employeeCode !== undefined ? { employeeCode: profile.employeeCode || null } : {}),
    ...(profile.department !== undefined ? { department: profile.department || null } : {}),
    ...(profile.designation !== undefined ? { designation: profile.designation || null } : {}),
    ...(profile.employmentType !== undefined ? { employmentType: profile.employmentType } : {}),
    ...(profile.shiftTiming !== undefined ? { shiftTiming: profile.shiftTiming || null } : {}),
    ...(joiningDate !== undefined ? { dateOfJoining: joiningDate } : {}),
    ...(profile.address !== undefined ? { address: profile.address || null } : {}),
    ...(profile.emergencyContactName !== undefined ? { emergencyContactName: profile.emergencyContactName || null } : {}),
    ...(profile.emergencyContactPhone !== undefined ? { emergencyContactPhone: profile.emergencyContactPhone || null } : {}),
    ...(profile.governmentIdType !== undefined ? { governmentIdType: profile.governmentIdType || null } : {}),
    ...(profile.governmentIdNumber !== undefined ? { governmentIdNumber: profile.governmentIdNumber || null } : {}),
    ...(profile.pharmacistRegNo !== undefined ? { pharmacistRegNo: profile.pharmacistRegNo || null } : {}),
    ...(profile.bankAccountNumber !== undefined ? { bankAccountNumber: profile.bankAccountNumber || null } : {}),
    ...(profile.bankIfsc !== undefined ? { bankIfsc: profile.bankIfsc || null } : {}),
    ...(profile.upiId !== undefined ? { upiId: profile.upiId || null } : {}),
    ...(profile.partnerAgency !== undefined ? { partnerAgency: profile.partnerAgency || null } : {}),
    ...(profile.vehicleType !== undefined ? { vehicleType: profile.vehicleType || null } : {}),
    ...(profile.vehicleNumber !== undefined ? { vehicleNumber: profile.vehicleNumber || null } : {}),
    ...(profile.drivingLicenceNo !== undefined ? { drivingLicenceNo: profile.drivingLicenceNo || null } : {}),
    ...(licenceExpiry !== undefined ? { drivingLicenceExpiry: licenceExpiry } : {}),
    ...(profile.assignedZones !== undefined ? { assignedZones: profile.assignedZones || null } : {}),
    ...(profile.isAvailableForDispatch !== undefined ? { isAvailableForDispatch: profile.isAvailableForDispatch } : {}),
    ...(profile.baseSalaryOrPayout !== undefined ? { baseSalaryOrPayout: profile.baseSalaryOrPayout } : {}),
    ...(profile.notes !== undefined ? { notes: profile.notes || null } : {}),
  };
}

const staffMemberSelect = {
  id: true,
  name: true,
  mobile: true,
  email: true,
  role: true,
  status: true,
  kycStatus: true,
  preferredStorefront: true,
  createdAt: true,
  updatedAt: true,
  staffProfile: true,
  _count: {
    select: {
      assignedDeliveries: true,
      verifiedPrescriptions: true,
    },
  },
  assignedDeliveries: {
    where: {
      deliveryStatus: { in: ['ASSIGNED', 'OUT_FOR_DELIVERY'] },
    },
    select: {
      id: true,
      orderNumber: true,
      deliveryStatus: true,
    },
  },
};

router.get('/staff', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const { q, role, status, group } = req.query as Record<string, string>;

  const where: any = {
    role: { in: [...ADMIN_PORTAL_ROLES] },
  };
  if (role) {
    where.role = role;
  } else if (group === 'DELIVERY') {
    where.role = 'DELIVERY_STAFF';
  } else if (group === 'STAFF') {
    where.role = { in: ADMIN_PORTAL_ROLES.filter((r) => r !== 'DELIVERY_STAFF') };
  }
  if (status) where.status = status;

  if (q && q.trim()) {
    const term = q.trim();
    where.OR = [
      { name: { contains: term, mode: 'insensitive' } },
      { mobile: { contains: term, mode: 'insensitive' } },
      { email: { contains: term, mode: 'insensitive' } },
      { staffProfile: { is: { employeeCode: { contains: term, mode: 'insensitive' } } } },
      { staffProfile: { is: { department: { contains: term, mode: 'insensitive' } } } },
      { staffProfile: { is: { partnerAgency: { contains: term, mode: 'insensitive' } } } },
      { staffProfile: { is: { vehicleNumber: { contains: term, mode: 'insensitive' } } } },
      { staffProfile: { is: { assignedZones: { contains: term, mode: 'insensitive' } } } },
    ];
  }

  const members = await prisma.user.findMany({
    where,
    select: staffMemberSelect,
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  });

  return res.json({ members });
});

router.post('/staff', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const parsed = createStaffSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const d = parsed.data;
  const normalizedEmail = d.email && d.email.trim() ? d.email.trim().toLowerCase() : null;

  const existingMobile = await prisma.user.findUnique({ where: { mobile: d.mobile } });
  if (existingMobile) return res.status(409).json({ error: 'A user with this mobile number already exists' });

  if (normalizedEmail) {
    const existingEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingEmail) return res.status(409).json({ error: 'A user with this email address already exists' });
  }

  if (d.profile?.employeeCode) {
    const existingCode = await prisma.staffProfile.findUnique({ where: { employeeCode: d.profile.employeeCode } });
    if (existingCode) return res.status(409).json({ error: 'Employee code is already assigned to another member' });
  }

  let profilePayload: Record<string, any> = {};
  try {
    profilePayload = buildStaffProfilePayload(d.profile);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }

  if (profilePayload.isAvailableForDispatch === undefined) {
    profilePayload.isAvailableForDispatch = d.role === 'DELIVERY_STAFF';
  }
  if (profilePayload.employmentType === undefined) {
    profilePayload.employmentType = d.role === 'DELIVERY_STAFF' ? 'PARTNER' : 'FULL_TIME';
  }

  const created = await prisma.user.create({
    data: {
      name: d.name,
      mobile: d.mobile,
      email: normalizedEmail,
      passwordHash: d.password ? hashPassword(d.password) : undefined,
      role: d.role,
      status: d.status,
      kycStatus: d.kycStatus,
      preferredStorefront: 'RETAIL',
      staffProfile: {
        create: profilePayload,
      },
    },
    select: staffMemberSelect,
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'STAFF_CREATED',
    entity: 'User',
    entityId: created.id,
    newValue: {
      name: created.name,
      mobile: created.mobile,
      role: created.role,
      employeeCode: created.staffProfile?.employeeCode,
    },
  });

  return res.status(201).json({ member: created });
});

router.patch('/staff/:id', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const parsed = updateStaffSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const id = String(req.params.id);
  const existing = await prisma.user.findUnique({
    where: { id },
    include: { staffProfile: true },
  });
  if (!existing || !(ADMIN_PORTAL_ROLES as readonly string[]).includes(existing.role)) {
    return res.status(404).json({ error: 'Staff or delivery partner account not found' });
  }

  const d = parsed.data;
  if (id === req.user!.id) {
    if (d.status && d.status !== 'ACTIVE') {
      return res.status(400).json({ error: 'You cannot suspend or blacklist your own active account' });
    }
    if (d.role && d.role !== existing.role) {
      return res.status(400).json({ error: 'You cannot change your own role from this console' });
    }
  }

  if (d.mobile && d.mobile !== existing.mobile) {
    const mobileConflict = await prisma.user.findUnique({ where: { mobile: d.mobile } });
    if (mobileConflict) return res.status(409).json({ error: 'Mobile number is already in use' });
  }

  let normalizedEmail: string | null | undefined;
  if (d.email !== undefined) {
    normalizedEmail = d.email && d.email.trim() ? d.email.trim().toLowerCase() : null;
    if (normalizedEmail && normalizedEmail !== existing.email) {
      const emailConflict = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (emailConflict) return res.status(409).json({ error: 'Email address is already in use' });
    }
  }

  if (d.profile?.employeeCode && d.profile.employeeCode !== existing.staffProfile?.employeeCode) {
    const codeConflict = await prisma.staffProfile.findUnique({
      where: { employeeCode: d.profile.employeeCode },
    });
    if (codeConflict && codeConflict.userId !== id) {
      return res.status(409).json({ error: 'Employee code is already assigned to another member' });
    }
  }

  let profilePayload: Record<string, any> = {};
  try {
    profilePayload = buildStaffProfilePayload(d.profile);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(d.name !== undefined ? { name: d.name } : {}),
      ...(d.mobile !== undefined ? { mobile: d.mobile } : {}),
      ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
      ...(d.password ? { passwordHash: hashPassword(d.password) } : {}),
      ...(d.role !== undefined ? { role: d.role } : {}),
      ...(d.status !== undefined ? { status: d.status } : {}),
      ...(d.kycStatus !== undefined ? { kycStatus: d.kycStatus } : {}),
      ...(d.profile
        ? {
            staffProfile: {
              upsert: {
                create: profilePayload,
                update: profilePayload,
              },
            },
          }
        : {}),
    },
    select: staffMemberSelect,
  });

  await recordAudit({
    userId: req.user!.id,
    action: d.role && d.role !== existing.role ? 'ROLE_CHANGE' : 'STAFF_UPDATED',
    entity: 'User',
    entityId: id,
    oldValue: {
      name: existing.name,
      role: existing.role,
      status: existing.status,
      kycStatus: existing.kycStatus,
    },
    newValue: {
      name: updated.name,
      role: updated.role,
      status: updated.status,
      kycStatus: updated.kycStatus,
      employeeCode: updated.staffProfile?.employeeCode,
    },
  });

  return res.json({ member: updated });
});

router.delete('/staff/:id', requireAuth, requireRole('SUPER_ADMIN', 'MANAGER'), async (req, res) => {
  const id = String(req.params.id);
  if (id === req.user!.id) {
    return res.status(400).json({ error: 'You cannot delete your own active account' });
  }

  const existing = await prisma.user.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          assignedDeliveries: true,
          verifiedPrescriptions: true,
          orders: true,
          payments: true,
        },
      },
    },
  });

  if (!existing || !(ADMIN_PORTAL_ROLES as readonly string[]).includes(existing.role)) {
    return res.status(404).json({ error: 'Staff or delivery partner account not found' });
  }

  const linkedCount =
    existing._count.assignedDeliveries +
    existing._count.verifiedPrescriptions +
    existing._count.orders +
    existing._count.payments;

  if (linkedCount > 0) {
    return res.status(400).json({
      error: 'Cannot delete member with linked orders, deliveries, or prescriptions; suspend their account instead.',
    });
  }

  await prisma.auditLog.updateMany({ where: { userId: id }, data: { userId: null } });
  await prisma.user.delete({ where: { id } });

  await recordAudit({
    userId: req.user!.id,
    action: 'STAFF_DELETED',
    entity: 'User',
    entityId: id,
    oldValue: { name: existing.name, mobile: existing.mobile, role: existing.role },
  });

  return res.json({ deleted: true });
});

export default router;
