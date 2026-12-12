import { randomBytes } from 'crypto';
import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { hashPassword, verifyPassword } from '../lib/password';
import { AuthPortal, isAdminPortalRole } from '../lib/roles';
import {
  requireAdminPortal,
  requireAuth,
  signAccessToken,
  signRefreshToken,
  toAuthUser,
} from '../middleware/auth';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  message: { error: 'Too many authentication requests, please try again later.' },
});

const emailPasswordSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

/** Create a new retail or wholesale storefront user with an initial customer profile. */
async function createStoreUser(params: {
  mobile: string;
  name?: string;
  email?: string;
  passwordHash?: string;
  accountType?: 'RETAIL_CUSTOMER' | 'WHOLESALE_BUYER';
}) {
  const role = params.accountType || 'RETAIL_CUSTOMER';
  const preferredStorefront = role === 'WHOLESALE_BUYER' ? 'WHOLESALE' : 'RETAIL';
  const suffix = randomBytes(2).toString('hex').toUpperCase();
  return prisma.user.create({
    data: {
      mobile: params.mobile,
      email: params.email,
      passwordHash: params.passwordHash,
      name: params.name || `User ${params.mobile.slice(-4)}`,
      role,
      kycStatus: role === 'RETAIL_CUSTOMER' ? 'APPROVED' : 'PENDING',
      preferredStorefront,
      customerProfile: {
        create: {
          loyaltyPoints: 50, // Welcome bonus
          referralCode: `SUBH${params.mobile.slice(-4)}${suffix}`,
        },
      },
    },
  });
}

/** Shared email + password authentication parameterized by portal ('STORE' or 'ADMIN'). */
async function handleEmailPasswordLogin(req: Request, res: Response, portal: AuthPortal) {
  const parsed = emailPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const { password } = parsed.data;
  const invalidMsg = portal === 'ADMIN' ? 'Invalid staff email or password' : 'Invalid email or password';

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
  });
  if (!user) {
    return res.status(401).json({ error: invalidMsg });
  }

  if (portal === 'ADMIN' && !isAdminPortalRole(user.role)) {
    return res.status(403).json({
      error: 'Customer accounts cannot sign in to the Admin Portal. Use the Storefront login instead.',
    });
  }

  if (portal === 'STORE' && isAdminPortalRole(user.role)) {
    return res.status(403).json({
      error: 'Admin and staff accounts cannot sign in on the Storefront. Please use the Admin Portal (/admin/login).',
    });
  }

  if (user.status !== 'ACTIVE') {
    return res.status(403).json({ error: `Account is ${user.status.toLowerCase()}` });
  }

  if (!verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: invalidMsg });
  }

  await recordAudit({
    userId: user.id,
    action: portal === 'ADMIN' ? 'ADMIN_LOGIN' : 'STORE_LOGIN',
    entity: 'User',
    entityId: user.id,
    newValue: { email: user.email, role: user.role, portal },
  });

  const authUser = toAuthUser(user);

  return res.json({
    accessToken: signAccessToken(authUser, portal),
    refreshToken: signRefreshToken(user.id, portal),
    portal,
    user: authUser,
  });
}

const sendOtpSchema = z.object({
  mobile: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
});

// Storefront OTP request (retail & wholesale customers only)
router.post('/send-otp', authLimiter, async (req, res) => {
  const parsed = sendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const { mobile } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { mobile } });
  if (existing && isAdminPortalRole(existing.role)) {
    return res.status(403).json({
      error: 'Admin and staff accounts must sign in through the Admin Portal (/admin/login).',
    });
  }

  const otp = process.env.NODE_ENV === 'production'
    ? String(Math.floor(100000 + Math.random() * 900000))
    : '123456';

  await prisma.otpVerification.create({
    data: {
      mobile,
      otp,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  return res.json({
    message: 'OTP sent successfully',
    mobile,
    ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
  });
});

const verifyOtpSchema = z.object({
  mobile: z.string().regex(/^[6-9]\d{9}$/),
  otp: z.string().length(6),
  name: z.string().min(2).optional(),
  accountType: z.enum(['RETAIL_CUSTOMER', 'WHOLESALE_BUYER']).optional(),
});

// Storefront OTP verification (retail & wholesale customers only)
router.post('/verify-otp', authLimiter, async (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid mobile or OTP format' });
  }
  const { mobile, otp, name, accountType } = parsed.data;

  const existingUser = await prisma.user.findUnique({ where: { mobile } });
  if (existingUser && isAdminPortalRole(existingUser.role)) {
    return res.status(403).json({
      error: 'Admin and staff accounts cannot use store OTP login. Please sign in at /admin/login.',
    });
  }

  const record = await prisma.otpVerification.findFirst({
    where: {
      mobile,
      otp,
      used: false,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Allow dev shortcut 123456 in non-production if no OTP record was requested yet
  if (!record && !(process.env.NODE_ENV !== 'production' && otp === '123456')) {
    return res.status(401).json({ error: 'Invalid or expired OTP' });
  }

  if (record) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { used: true },
    });
  }

  const user = existingUser ?? await createStoreUser({ mobile, name, accountType });

  if (user.status !== 'ACTIVE') {
    return res.status(403).json({ error: `Account is ${user.status.toLowerCase()}` });
  }

  await recordAudit({
    userId: user.id,
    action: 'STORE_LOGIN',
    entity: 'User',
    entityId: user.id,
    newValue: { mobile: user.mobile, role: user.role, portal: 'STORE' },
  });

  const authUser = toAuthUser(user);

  return res.json({
    accessToken: signAccessToken(authUser, 'STORE'),
    refreshToken: signRefreshToken(user.id, 'STORE'),
    portal: 'STORE',
    user: authUser,
  });
});

// Storefront Email + Password login (retail & wholesale customers only)
router.post('/login', authLimiter, (req, res) => {
  return handleEmailPasswordLogin(req, res, 'STORE');
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name (at least 2 characters)'),
  email: z.string().trim().email('Enter a valid email address'),
  mobile: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  accountType: z.enum(['RETAIL_CUSTOMER', 'WHOLESALE_BUYER']).optional(),
});

// Storefront Email + Password registration (retail & wholesale customers only)
router.post('/register', authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }

  const email = parsed.data.email.toLowerCase();
  const { name, mobile, password, accountType } = parsed.data;

  const existingByEmail = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
  });
  if (existingByEmail) {
    if (isAdminPortalRole(existingByEmail.role)) {
      return res.status(403).json({ error: 'This email belongs to a staff account. Use /admin/login.' });
    }
    return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
  }

  const existingByMobile = await prisma.user.findUnique({ where: { mobile } });
  if (existingByMobile) {
    if (isAdminPortalRole(existingByMobile.role)) {
      return res.status(403).json({ error: 'This mobile belongs to a staff account. Use /admin/login.' });
    }
    return res.status(409).json({ error: 'An account with this mobile number already exists. Please sign in.' });
  }

  const user = await createStoreUser({
    mobile,
    name,
    email,
    passwordHash: hashPassword(password),
    accountType,
  });

  await recordAudit({
    userId: user.id,
    action: 'STORE_REGISTER',
    entity: 'User',
    entityId: user.id,
    newValue: { email: user.email, mobile: user.mobile, role: user.role, portal: 'STORE' },
  });

  const authUser = toAuthUser(user);

  return res.status(201).json({
    accessToken: signAccessToken(authUser, 'STORE'),
    refreshToken: signRefreshToken(user.id, 'STORE'),
    portal: 'STORE',
    user: authUser,
  });
});

// Dedicated Admin & Operations Portal Login (email + password only)
router.post('/admin/login', authLimiter, (req, res) => {
  return handleEmailPasswordLogin(req, res, 'ADMIN');
});

router.get('/admin/me', requireAuth, requireAdminPortal, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      name: true,
      mobile: true,
      email: true,
      role: true,
      status: true,
      kycStatus: true,
      preferredStorefront: true,
      createdAt: true,
    },
  });
  return res.json({ user, portal: 'ADMIN' });
});

router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(400).json({ error: 'refreshToken required' });
  try {
    const secret = process.env.JWT_REFRESH_SECRET || 'subhone-medistore-dev-refresh-secret-change-in-prod';
    const payload = jwt.verify(refreshToken, secret) as { sub: string; portal?: AuthPortal };
    const portal: AuthPortal = payload.portal === 'ADMIN' ? 'ADMIN' : 'STORE';
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.status !== 'ACTIVE') {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }
    if (portal === 'ADMIN' && !isAdminPortalRole(user.role)) {
      return res.status(403).json({ error: 'Invalid portal for user role' });
    }
    if (portal === 'STORE' && isAdminPortalRole(user.role)) {
      return res.status(403).json({ error: 'Invalid portal for user role' });
    }
    const authUser = toAuthUser(user);
    return res.json({
      accessToken: signAccessToken(authUser, portal),
      portal,
      user: authUser,
    });
  } catch {
    return res.status(401).json({ error: 'Invalid or expired refresh token' });
  }
});

function ensureStoreSession(req: Request, res: Response): boolean {
  if (req.authPortal !== 'STORE' || isAdminPortalRole(req.user!.role)) {
    res.status(403).json({ error: 'Store session required. Use /api/auth/admin/me for admin accounts.' });
    return false;
  }
  return true;
}

const storeUserSelect = {
  id: true,
  name: true,
  mobile: true,
  email: true,
  role: true,
  status: true,
  kycStatus: true,
  preferredStorefront: true,
  consentMarketing: true,
  createdAt: true,
  updatedAt: true,
  customerProfile: true,
  wholesaleBuyer: true,
  addresses: { orderBy: [{ isDefault: 'desc' as const }, { createdAt: 'desc' as const }] },
};

router.get('/me', requireAuth, async (req, res) => {
  if (!ensureStoreSession(req, res)) return;
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: { ...storeUserSelect, passwordHash: true },
  });
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { passwordHash, ...safeUser } = user;
  return res.json({ user: { ...safeUser, hasPassword: Boolean(passwordHash) }, portal: 'STORE' });
});

router.patch('/me', requireAuth, async (req, res) => {
  if (!ensureStoreSession(req, res)) return;
  const schema = z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').optional(),
    email: z.string().trim().email('Enter a valid email address').optional().nullable(),
    consentMarketing: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const normalizedEmail =
    parsed.data.email === undefined
      ? undefined
      : parsed.data.email
      ? parsed.data.email.toLowerCase()
      : null;

  if (normalizedEmail) {
    const conflict = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' }, id: { not: req.user!.id } },
    });
    if (conflict) {
      return res.status(409).json({ error: 'This email address is already linked to another account.' });
    }
  }

  const updated = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
      ...(parsed.data.consentMarketing !== undefined ? { consentMarketing: parsed.data.consentMarketing } : {}),
    },
    select: { ...storeUserSelect, passwordHash: true },
  });

  await recordAudit({
    userId: req.user!.id,
    action: 'PROFILE_UPDATED',
    entity: 'User',
    entityId: req.user!.id,
    newValue: { name: updated.name, email: updated.email, consentMarketing: updated.consentMarketing },
  });

  const { passwordHash, ...safeUser } = updated;
  return res.json({ user: { ...safeUser, hasPassword: Boolean(passwordHash) } });
});

router.patch('/password', requireAuth, async (req, res) => {
  if (!ensureStoreSession(req, res)) return;
  const schema = z.object({
    currentPassword: z.string().optional(),
    newPassword: z.string().min(6, 'New password must be at least 6 characters'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (user.passwordHash) {
    if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: hashPassword(parsed.data.newPassword) },
  });

  await recordAudit({
    userId: user.id,
    action: 'PASSWORD_CHANGED',
    entity: 'User',
    entityId: user.id,
  });

  return res.json({ message: 'Password updated successfully', hasPassword: true });
});

router.post('/addresses', requireAuth, async (req, res) => {
  if (!ensureStoreSession(req, res)) return;
  const schema = z.object({
    label: z.string().trim().min(1).default('Home'),
    line1: z.string().trim().min(3, 'Street address is required'),
    line2: z.string().trim().optional(),
    city: z.string().trim().min(2, 'City is required'),
    district: z.string().trim().min(2, 'District is required'),
    state: z.string().trim().default('West Bengal'),
    pinCode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
    isDefault: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const existingCount = await prisma.address.count({ where: { userId: req.user!.id } });
  const makeDefault = parsed.data.isDefault || existingCount === 0;

  const address = await prisma.$transaction(async (tx) => {
    if (makeDefault) {
      await tx.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
    }
    return tx.address.create({
      data: {
        userId: req.user!.id,
        label: parsed.data.label,
        line1: parsed.data.line1,
        line2: parsed.data.line2,
        city: parsed.data.city,
        district: parsed.data.district,
        state: parsed.data.state,
        pinCode: parsed.data.pinCode,
        isDefault: makeDefault,
      },
    });
  });

  return res.status(201).json({ address });
});

router.patch('/addresses/:id/default', requireAuth, async (req, res) => {
  if (!ensureStoreSession(req, res)) return;
  const addr = await prisma.address.findFirst({
    where: { id: String(req.params.id), userId: req.user!.id },
  });
  if (!addr) return res.status(404).json({ error: 'Address not found' });

  const updated = await prisma.$transaction(async (tx) => {
    await tx.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
    return tx.address.update({ where: { id: addr.id }, data: { isDefault: true } });
  });

  return res.json({ address: updated });
});

router.delete('/addresses/:id', requireAuth, async (req, res) => {
  if (!ensureStoreSession(req, res)) return;
  const addr = await prisma.address.findFirst({
    where: { id: String(req.params.id), userId: req.user!.id },
  });
  if (!addr) return res.status(404).json({ error: 'Address not found' });

  await prisma.address.delete({ where: { id: addr.id } });
  return res.json({ deleted: true });
});

router.patch('/storefront', requireAuth, async (req, res) => {
  const schema = z.object({ storefront: z.enum(['RETAIL', 'WHOLESALE']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid storefront' });
  }
  const { storefront } = parsed.data;
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: { wholesaleBuyer: true },
  });
  if (!user) return res.status(404).json({ error: 'User not found' });

  // Section 5.3: Retail customer cannot access wholesale storefront
  if (
    storefront === 'WHOLESALE' &&
    !['WHOLESALE_BUYER', 'CORPORATE_BUYER', 'SUPER_ADMIN', 'MANAGER', 'SALESPERSON'].includes(user.role)
  ) {
    return res.status(403).json({ error: 'Wholesale storefront requires a registered wholesale account' });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { preferredStorefront: storefront },
  });

  return res.json({ preferredStorefront: updated.preferredStorefront });
});

export default router;
