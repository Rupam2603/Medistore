'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { adminApiFetch, clearPortalToken, getPortalToken, setPortalToken } from '@/lib/api';

export interface AdminUserInfo {
  id: string;
  mobile: string;
  email: string | null;
  name: string;
  role: string;
  kycStatus: string;
  preferredStorefront: 'RETAIL' | 'WHOLESALE';
}

interface AdminAuthContextType {
  adminUser: AdminUserInfo | null;
  loading: boolean;
  loginAdmin: (email: string, password: string) => Promise<void>;
  logoutAdmin: () => void;
  refreshAdmin: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [adminUser, setAdminUser] = useState<AdminUserInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAdmin = async () => {
    const token = getPortalToken('ADMIN');
    if (!token) {
      setAdminUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await adminApiFetch<{ user: AdminUserInfo }>('/auth/admin/me');
      setAdminUser(data.user);
    } catch {
      clearPortalToken('ADMIN');
      setAdminUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshAdmin();
  }, []);

  const loginAdmin = async (email: string, password: string) => {
    const data = await adminApiFetch<{ accessToken: string; user: AdminUserInfo }>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setPortalToken('ADMIN', data.accessToken);
    setAdminUser(data.user);
  };

  const logoutAdmin = () => {
    clearPortalToken('ADMIN');
    setAdminUser(null);
  };

  return (
    <AdminAuthContext.Provider value={{ adminUser, loading, loginAdmin, logoutAdmin, refreshAdmin }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
