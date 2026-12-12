import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { optionalAuth } from '../middleware/auth';

const router = Router();

/**
 * GET /api/catalogue/products
 * Supports search by name, brand, generic/salt, composition, manufacturer, barcode
 * Enforces Section 5.4 Catalogue visibility rules:
 * - Retail / Guest: never sees ptrRate, purchaseRate, margin, or wholesalePrice
 * - Wholesale: only sees ptrRate & wholesalePrice if KYC approved
 */
router.get('/products', optionalAuth, async (req, res) => {
  const {
    q,
    category,
    brand,
    prescriptionRequired,
    inStockOnly,
    sort = 'relevance',
    storefront = 'RETAIL',
    page = '1',
    limit = '100',
  } = req.query as Record<string, string>;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 250));

  const user = req.user;
  const isStaff = user && ['SUPER_ADMIN', 'MANAGER', 'PHARMACIST', 'INVENTORY_STAFF', 'BILLING_STAFF', 'SALESPERSON'].includes(user.role);
  const isApprovedWholesale =
    user &&
    ['WHOLESALE_BUYER', 'CORPORATE_BUYER'].includes(user.role) &&
    user.kycStatus === 'APPROVED';

  const canSeeWholesale = storefront === 'WHOLESALE' && (isApprovedWholesale || isStaff);

  const CATEGORY_ALIASES: Record<string, string[]> = {
    'Pain Relief': ['Pain Relief', 'OTC & Pain Relief'],
    'Medical Supplies': ['Medical Supplies', 'Medical Devices'],
  };

  const where: any = { isActive: true };
  if (category && category !== 'ALL') {
    const aliases = CATEGORY_ALIASES[category];
    where.category = aliases ? { in: aliases } : category;
  }
  if (brand) {
    where.brandName = { contains: brand, mode: 'insensitive' };
  }
  if (prescriptionRequired === 'true') {
    where.prescriptionRequired = true;
  } else if (prescriptionRequired === 'false') {
    where.prescriptionRequired = false;
  }
  if (q && q.trim()) {
    const term = q.trim();
    where.OR = [
      { name: { contains: term, mode: 'insensitive' } },
      { brandName: { contains: term, mode: 'insensitive' } },
      { genericName: { contains: term, mode: 'insensitive' } },
      { composition: { contains: term, mode: 'insensitive' } },
      { manufacturer: { contains: term, mode: 'insensitive' } },
      { barcode: { equals: term } },
      { sku: { contains: term, mode: 'insensitive' } },
      { searchKeywords: { contains: term, mode: 'insensitive' } },
    ];
  }

  let orderBy: any = [{ isFeatured: 'desc' }, { createdAt: 'desc' }, { name: 'asc' }];
  if (sort === 'price_asc') orderBy = { retailPrice: 'asc' };
  if (sort === 'price_desc') orderBy = { retailPrice: 'desc' };
  if (sort === 'newest') orderBy = { createdAt: 'desc' };

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
      include: {
        batches: {
          where: {
            status: { in: ['SALEABLE', 'NEAR_EXPIRY'] },
            qtyAvailable: { gt: 0 },
            expiryDate: { gt: new Date() },
          },
          orderBy: { expiryDate: 'asc' }, // FEFO order
        },
      },
    }),
    prisma.product.count({ where }),
  ]);

  let wholesaleBuyerId: string | undefined;
  let customPriceMap = new Map<string, { customPrice: number; schemeBuyQty: number | null; schemeFreeQty: number | null }>();
  if (canSeeWholesale && user) {
    const wb = await prisma.wholesaleBuyer.findUnique({ where: { userId: user.id } });
    if (wb) {
      wholesaleBuyerId = wb.id;
      const customPrices = await prisma.priceList.findMany({
        where: {
          isActive: true,
          OR: [{ wholesaleBuyerId: wb.id }, { customerType: wb.customerCategory }],
        },
      });
      for (const cp of customPrices) {
        customPriceMap.set(cp.productId, {
          customPrice: cp.customPrice,
          schemeBuyQty: cp.schemeBuyQty,
          schemeFreeQty: cp.schemeFreeQty,
        });
      }
    }
  }

  const sanitized = products
    .map((p) => {
      const totalAvailableQty = p.batches.reduce((sum, b) => sum + b.qtyAvailable, 0);
      const inStock = totalAvailableQty > 0;
      if (inStockOnly === 'true' && !inStock) return null;

      const base = {
        id: p.id,
        sku: p.sku,
        name: p.name,
        brandName: p.brandName,
        genericName: p.genericName,
        composition: p.composition,
        manufacturer: p.manufacturer,
        category: p.category,
        subcategory: p.subcategory,
        therapeuticClass: p.therapeuticClass,
        dosageForm: p.dosageForm,
        packSize: p.packSize,
        unitOfSale: p.unitOfSale,
        hsnCode: p.hsnCode,
        gstRate: p.gstRate,
        mrp: p.mrp,
        retailPrice: p.retailPrice,
        barcode: p.barcode,
        imageUrl: p.imageUrl,
        description: p.description,
        storageConditions: p.storageConditions,
        prescriptionRequired: p.prescriptionRequired,
        scheduleCategory: p.scheduleCategory,
        coldChain: p.coldChain,
        returnPolicy: p.returnPolicy,
        isFeatured: p.isFeatured,
        substituteSkus: p.substituteSkus,
        inStock,
        // Section 5.4: Retail sees availability only; wholesale can see exact stock
        ...(canSeeWholesale
          ? {
              availableStock: totalAvailableQty,
              ptrRate: p.ptrRate,
              wholesalePrice: customPriceMap.get(p.id)?.customPrice ?? p.wholesalePrice,
              schemeBuyQty: customPriceMap.get(p.id)?.schemeBuyQty ?? null,
              schemeFreeQty: customPriceMap.get(p.id)?.schemeFreeQty ?? null,
              wholesaleBuyerId,
            }
          : {}),
        ...(isStaff
          ? {
              purchaseRate: p.purchaseRate,
              availableStock: totalAvailableQty,
            }
          : {}),
      };
      return base;
    })
    .filter(Boolean);

  return res.json({
    products: sanitized,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    },
  });
});

router.get('/products/:id', optionalAuth, async (req, res) => {
  const product = await prisma.product.findUnique({
    where: { id: String(req.params.id) },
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
  });
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const totalAvailableQty = product.batches.reduce((sum, b) => sum + b.qtyAvailable, 0);
  const substituteList = product.substituteSkus
    ? await prisma.product.findMany({
        where: { sku: { in: product.substituteSkus.split(',').map((s) => s.trim()) }, isActive: true },
        select: { id: true, sku: true, name: true, brandName: true, genericName: true, mrp: true, retailPrice: true, packSize: true },
      })
    : [];

  const user = req.user;
  const isStaff = user && ['SUPER_ADMIN', 'MANAGER', 'PHARMACIST', 'INVENTORY_STAFF'].includes(user.role);
  const isApprovedWholesale =
    user && ['WHOLESALE_BUYER', 'CORPORATE_BUYER'].includes(user.role) && user.kycStatus === 'APPROVED';

  return res.json({
    product: {
      id: product.id,
      sku: product.sku,
      name: product.name,
      brandName: product.brandName,
      genericName: product.genericName,
      composition: product.composition,
      manufacturer: product.manufacturer,
      category: product.category,
      therapeuticClass: product.therapeuticClass,
      dosageForm: product.dosageForm,
      packSize: product.packSize,
      unitOfSale: product.unitOfSale,
      hsnCode: product.hsnCode,
      gstRate: product.gstRate,
      mrp: product.mrp,
      retailPrice: product.retailPrice,
      imageUrl: product.imageUrl,
      description: product.description,
      storageConditions: product.storageConditions,
      prescriptionRequired: product.prescriptionRequired,
      scheduleCategory: product.scheduleCategory,
      coldChain: product.coldChain,
      returnPolicy: product.returnPolicy,
      inStock: totalAvailableQty > 0,
      ...(isApprovedWholesale || isStaff
        ? {
            availableStock: totalAvailableQty,
            ptrRate: product.ptrRate,
            wholesalePrice: product.wholesalePrice,
          }
        : {}),
      substitutes: substituteList,
    },
  });
});

const DEFAULT_MOBILE_THEME = {
  statusBarColor: '#EBDEFA',
  lightStatusBarIcons: true,
};

router.get('/theme', async (_req, res) => {
  const row = await prisma.appSetting.findUnique({ where: { key: 'mobile_theme' } });
  if (!row) return res.json(DEFAULT_MOBILE_THEME);
  try {
    const parsed = JSON.parse(row.value);
    return res.json({
      statusBarColor: parsed.statusBarColor || DEFAULT_MOBILE_THEME.statusBarColor,
      lightStatusBarIcons:
        typeof parsed.lightStatusBarIcons === 'boolean'
          ? parsed.lightStatusBarIcons
          : DEFAULT_MOBILE_THEME.lightStatusBarIcons,
    });
  } catch {
    return res.json(DEFAULT_MOBILE_THEME);
  }
});

// Lightweight live sync version endpoint for Store Web & Mobile apps
router.get('/version', async (_req, res) => {
  const [prodAgg, batchAgg, bannerAgg, settingAgg, offerAgg] = await Promise.all([
    prisma.product.aggregate({
      where: { isActive: true },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.batch.aggregate({
      where: { status: { in: ['SALEABLE', 'NEAR_EXPIRY'] }, qtyAvailable: { gt: 0 } },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.promoBanner.aggregate({
      where: { isActive: true },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    prisma.appSetting.aggregate({
      _max: { updatedAt: true },
    }),
    prisma.offerNotification.aggregate({
      where: { isActive: true },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
  ]);

  const latestProductMs = prodAgg._max.updatedAt?.getTime() ?? 0;
  const latestBatchMs = batchAgg._max.updatedAt?.getTime() ?? 0;
  const latestBannerMs = bannerAgg._max.updatedAt?.getTime() ?? 0;
  const latestSettingMs = settingAgg._max.updatedAt?.getTime() ?? 0;
  const latestOfferMs = offerAgg._max.updatedAt?.getTime() ?? 0;
  const version = [
    prodAgg._count._all,
    latestProductMs,
    batchAgg._count._all,
    latestBatchMs,
    bannerAgg._count._all,
    latestBannerMs,
    latestSettingMs,
    offerAgg._count._all,
    latestOfferMs,
  ].join(':');

  return res.json({
    version,
    productCount: prodAgg._count._all,
    activeBatchCount: batchAgg._count._all,
    activeBannerCount: bannerAgg._count._all,
    activeOfferCount: offerAgg._count._all,
  });
});

router.get('/categories', async (_req, res) => {
  const rows = await prisma.product.findMany({
    where: { isActive: true },
    select: { category: true },
    distinct: ['category'],
  });
  return res.json({ categories: rows.map((r) => r.category) });
});

router.get('/banners', async (_req, res) => {
  const banners = await prisma.promoBanner.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  });
  return res.json({ banners });
});

router.get('/offer-notifications', async (req, res) => {
  const storefront = String(req.query.storefront || 'ALL').toUpperCase();
  const where: any = { isActive: true };
  if (storefront === 'RETAIL' || storefront === 'WHOLESALE') {
    where.targetStorefront = { in: ['ALL', storefront] };
  }
  const notifications = await prisma.offerNotification.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  return res.json({ notifications });
});

router.get('/delivery-areas', async (req, res) => {
  const { pinCode } = req.query as { pinCode?: string };
  if (pinCode) {
    const area = await prisma.deliveryArea.findUnique({ where: { pinCode } });
    return res.json({ serviceable: Boolean(area?.isServiceable), area });
  }
  const areas = await prisma.deliveryArea.findMany({ orderBy: { city: 'asc' } });
  return res.json({ areas });
});

router.get('/reverse-geocode', async (req, res) => {
  const latNum = Number(req.query.lat);
  const lngNum = Number(req.query.lng);

  if (
    !req.query.lat ||
    !req.query.lng ||
    !Number.isFinite(latNum) ||
    !Number.isFinite(lngNum) ||
    latNum < -90 ||
    latNum > 90 ||
    lngNum < -180 ||
    lngNum > 180
  ) {
    return res.status(400).json({ error: 'Valid lat and lng query parameters are required' });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(latNum)
    )}&lon=${encodeURIComponent(String(lngNum))}&zoom=18&addressdetails=1`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'SubhOne-MediStore/1.0',
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      return res.status(502).json({ error: 'Unable to resolve GPS coordinates right now' });
    }

    const payload = (await response.json()) as {
      display_name?: string;
      address?: Record<string, string | undefined>;
    };

    const addr = payload.address ?? {};
    const rawPostcode = addr.postcode ?? '';
    const digits = rawPostcode.replace(/\D/g, '');
    let pinCode = digits.length >= 6 ? digits.slice(0, 6) : '';

    if (pinCode.length !== 6 && payload.display_name) {
      const match = payload.display_name.match(/\b([1-9]\d{5})\b/);
      if (match) pinCode = match[1];
    }

    const lineParts = [
      addr.house_number,
      addr.building || addr.amenity || addr.shop,
      addr.road || addr.pedestrian || addr.footway,
      addr.neighbourhood || addr.hamlet || addr.residential || addr.suburb || addr.city_district,
    ]
      .filter((part): part is string => Boolean(part && part.trim()))
      .filter((part, idx, arr) => arr.indexOf(part) === idx);

    const addressLine = lineParts.join(', ');
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.suburb ||
      '';
    const district = addr.state_district || addr.county || addr.state || '';

    let area =
      pinCode.length === 6
        ? await prisma.deliveryArea.findUnique({ where: { pinCode } })
        : null;

    // Fallback when OSM omits postcode on an inner lane: match most-specific locality first
    if (!area && pinCode.length === 0) {
      const candidates = [addr.neighbourhood, addr.suburb, addr.village, addr.town, addr.city]
        .filter((v): v is string => Boolean(v && v.trim()))
        .map((v) => v.toLowerCase());
      if (candidates.length > 0) {
        const allAreas = await prisma.deliveryArea.findMany({ where: { isServiceable: true } });
        for (const c of candidates) {
          area =
            allAreas.find(
              (a) =>
                a.areaName.toLowerCase().includes(c) ||
                c.includes(a.areaName.toLowerCase()) ||
                a.city.toLowerCase() === c
            ) ?? null;
          if (area) break;
        }
        if (area) {
          pinCode = area.pinCode;
        }
      }
    }

    return res.json({
      pinCode,
      addressLine: addressLine || payload.display_name?.split(',').slice(0, 3).join(',').trim() || '',
      city: area?.city || city,
      district: area?.district || district,
      displayName: payload.display_name || '',
      serviceable: Boolean(area?.isServiceable),
      area,
    });
  } catch {
    return res.status(502).json({ error: 'Unable to resolve GPS coordinates right now' });
  }
});

export default router;
