'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, clearPortalToken, getPortalToken, setPortalToken } from '@/lib/api';

export interface SavedAddress {
  id: string;
  label: string;
  line1: string;
  line2?: string | null;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  isDefault: boolean;
}

export interface UserInfo {
  id: string;
  mobile: string;
  email?: string | null;
  name: string;
  role: string;
  kycStatus: string;
  preferredStorefront: 'RETAIL' | 'WHOLESALE';
  consentMarketing?: boolean;
  hasPassword?: boolean;
  createdAt?: string;
  customerProfile?: {
    loyaltyPoints: number;
    walletBalance: number;
    referralCode: string;
  } | null;
  wholesaleBuyer?: {
    businessName: string;
    gstin: string;
    drugLicenceNumber: string;
    kycStatus: string;
    creditLimit: number;
    creditDays: number;
    outstandingBalance: number;
  } | null;
  addresses?: SavedAddress[];
}

export interface RegisterPayload {
  name: string;
  email: string;
  mobile: string;
  password: string;
  accountType?: 'RETAIL_CUSTOMER' | 'WHOLESALE_BUYER';
}

export function isWholesaleCustomerRole(role?: string | null): boolean {
  return role === 'WHOLESALE_BUYER' || role === 'CORPORATE_BUYER';
}

interface AuthContextType {
  user: UserInfo | null;
  loading: boolean;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  sendOtp: (mobile: string) => Promise<{ message: string; devOtp?: string }>;
  loginWithOtp: (
    mobile: string,
    otp: string,
    name?: string,
    accountType?: 'RETAIL_CUSTOMER' | 'WHOLESALE_BUYER'
  ) => Promise<UserInfo>;
  loginWithPassword: (email: string, password: string) => Promise<UserInfo>;
  registerWithPassword: (payload: RegisterPayload) => Promise<UserInfo>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const applyStoreSession = (data: { accessToken: string; user: UserInfo }): UserInfo => {
    setPortalToken('STORE', data.accessToken);
    setUser(data.user);
    return data.user;
  };

  const refreshUser = async () => {
    const token = getPortalToken('STORE');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: UserInfo }>('/auth/me', {}, 'STORE');
      setUser(data.user);
    } catch {
      clearPortalToken('STORE');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const sendOtp = async (mobile: string) => {
    return apiFetch<{ message: string; devOtp?: string }>(
      '/auth/send-otp',
      {
        method: 'POST',
        body: JSON.stringify({ mobile }),
      },
      'STORE'
    );
  };

  const loginWithOtp = async (
    mobile: string,
    otp: string,
    name?: string,
    accountType?: 'RETAIL_CUSTOMER' | 'WHOLESALE_BUYER'
  ) => {
    const data = await apiFetch<{ accessToken: string; user: UserInfo }>(
      '/auth/verify-otp',
      {
        method: 'POST',
        body: JSON.stringify({ mobile, otp, name, accountType }),
      },
      'STORE'
    );
    return applyStoreSession(data);
  };

  const loginWithPassword = async (email: string, password: string) => {
    const data = await apiFetch<{ accessToken: string; user: UserInfo }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      'STORE'
    );
    return applyStoreSession(data);
  };

  const registerWithPassword = async (payload: RegisterPayload) => {
    const data = await apiFetch<{ accessToken: string; user: UserInfo }>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'STORE'
    );
    return applyStoreSession(data);
  };

  const logout = () => {
    clearPortalToken('STORE');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authModalOpen,
        openAuthModal: () => setAuthModalOpen(true),
        closeAuthModal: () => setAuthModalOpen(false),
        sendOtp,
        loginWithOtp,
        loginWithPassword,
        registerWithPassword,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
