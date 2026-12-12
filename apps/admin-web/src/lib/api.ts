const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');
const STORE_ORIGIN = (process.env.NEXT_PUBLIC_STORE_URL || API_ORIGIN).replace(/\/+$/, '');

export function resolveMediaUrl(raw?: string | null): string {
  if (!raw) return '';
  if (raw.startsWith('/api/uploads/')) {
    return `${API_ORIGIN}${raw}`;
  }
  if (raw.startsWith('/products/') || raw.startsWith('/banners/') || raw.startsWith('/categories/')) {
    return `${STORE_ORIGIN}${raw}`;
  }
  const uploadsIdx = raw.indexOf('/api/uploads/');
  if (uploadsIdx !== -1 && (raw.startsWith('http://') || raw.startsWith('https://'))) {
    return `${API_ORIGIN}${raw.slice(uploadsIdx)}`;
  }
  return raw;
}

export type PortalScope = 'STORE' | 'ADMIN';

const TOKEN_KEYS: Record<PortalScope, string> = {
  STORE: 'subhone_token',
  ADMIN: 'subhone_admin_token',
};

export function getPortalToken(portal: PortalScope): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEYS[portal]);
}

export function setPortalToken(portal: PortalScope, token: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEYS[portal], token);
}

export function clearPortalToken(portal: PortalScope): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEYS[portal]);
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {},
  portal: PortalScope = 'STORE'
): Promise<T> {
  const token = getPortalToken(portal);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function adminApiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  return apiFetch<T>(path, options, 'ADMIN');
}

export async function adminUploadFile(path: string, file: File): Promise<{ imageUrl: string }> {
  const token = getPortalToken('ADMIN');
  const formData = new FormData();
  formData.append('image', file);

  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Upload failed (${res.status})`);
  }
  return data as { imageUrl: string };
}
