import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { AuthPortal, isAdminPortalRole } from '../lib/roles';

export interface AuthUser {
  id: string;
  mobile: string;
  email?: string | null;
  name: string;
  role: string;
  kycStatus: string;
  preferredStorefront: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      authPortal?: AuthPortal;
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'subhone-medistore-dev-jwt-secret-change-in-prod';

export function toAuthUser(user: {
  id: string;
  mobile: string;
  email?: string | null;
  name: string;
  role: string;
  kycStatus: string;
  preferredStorefront: string;
}): AuthUser {
  return {
    id: user.id,
    mobile: user.mobile,
    email: user.email ?? null,
    name: user.name,
    role: user.role,
    kycStatus: user.kycStatus,
    preferredStorefront: user.preferredStorefront,
  };
}

export function signAccessToken(user: AuthUser, portal: AuthPortal = 'STORE'): string {
  return jwt.sign(
    {
      sub: user.id,
      mobile: user.mobile,
      name: user.name,
      role: user.role,
      kycStatus: user.kycStatus,
      preferredStorefront: user.preferredStorefront,
      portal,
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function signRefreshToken(userId: string, portal: AuthPortal = 'STORE'): string {
  const refreshSecret = process.env.JWT_REFRESH_SECRET || 'subhone-medistore-dev-refresh-secret-change-in-prod';
  return jwt.sign({ sub: userId, portal }, refreshSecret, { expiresIn: '30d' });
}

function resolvePortal(rawPortal: unknown): AuthPortal {
  return rawPortal === 'ADMIN' ? 'ADMIN' : 'STORE';
}

function isPortalRoleConsistent(portal: AuthPortal, role: string): boolean {
  return portal === 'ADMIN' ? isAdminPortalRole(role) : !isAdminPortalRole(role);
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next();
  }
  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string; portal?: AuthPortal };
    const portal = resolvePortal(payload.portal);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (user && user.status === 'ACTIVE' && isPortalRoleConsistent(portal, user.role)) {
      req.user = toAuthUser(user);
      req.authPortal = portal;
    }
  } catch {
    // Ignore invalid optional token
  }
  return next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string; portal?: AuthPortal };
    const portal = resolvePortal(payload.portal);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }
    if (user.status !== 'ACTIVE') {
      return res.status(403).json({ error: `Account is ${user.status.toLowerCase()}` });
    }
    if (!isPortalRoleConsistent(portal, user.role)) {
      return res.status(403).json({ error: 'Session portal does not match account role' });
    }
    req.user = toAuthUser(user);
    req.authPortal = portal;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireAdminPortal(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Admin authentication required' });
  }
  if (req.authPortal !== 'ADMIN' || !isAdminPortalRole(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden: Admin Portal authentication required' });
  }
  return next();
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (isAdminPortalRole(req.user.role) && req.authPortal !== 'ADMIN') {
      return res.status(403).json({ error: 'Forbidden: Admin Portal authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role permissions' });
    }
    return next();
  };
}
