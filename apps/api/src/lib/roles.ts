export const STORE_ROLES = [
  'RETAIL_CUSTOMER',
  'WHOLESALE_BUYER',
  'CORPORATE_BUYER',
] as const;

export const ADMIN_PORTAL_ROLES = [
  'SUPER_ADMIN',
  'MANAGER',
  'PHARMACIST',
  'BILLING_STAFF',
  'INVENTORY_STAFF',
  'PICKER',
  'DELIVERY_STAFF',
  'SALESPERSON',
  'SUPPORT_AGENT',
] as const;

export type AuthPortal = 'STORE' | 'ADMIN';

export function isAdminPortalRole(role: string): boolean {
  return (ADMIN_PORTAL_ROLES as readonly string[]).includes(role);
}

export function isStoreRole(role: string): boolean {
  return (STORE_ROLES as readonly string[]).includes(role);
}
