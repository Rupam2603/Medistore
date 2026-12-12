'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { Lock, Mail, Eye, EyeOff, ArrowLeft } from 'lucide-react';

const STORE_URL = process.env.NEXT_PUBLIC_STORE_URL || 'http://localhost:3000';

export default function AdminLoginPage() {
  const router = useRouter();
  const { adminUser, loading, loginAdmin } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && adminUser) {
      router.replace('/');
    }
  }, [loading, adminUser, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginAdmin(email, password);
      router.replace('/');
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-slate-950 px-4 py-10"
      style={{
        backgroundImage:
          'radial-gradient(at 20% 15%, rgba(99, 102, 241, 0.18) 0px, transparent 50%), radial-gradient(at 80% 85%, rgba(16, 185, 129, 0.12) 0px, transparent 50%)',
      }}
    >
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <img
            src="/logo.jpg"
            alt="SubhOne Logo"
            className="mx-auto h-14 w-14 rounded-2xl border border-white/20 bg-white object-contain p-1 shadow-xl"
          />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
            SubhOne Ops Portal
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Standalone Admin &amp; Staff Console • Role-based access
          </p>
        </div>

        <div className="glass-dark rounded-3xl p-6 sm:p-7">
          {error && (
            <div className="mb-4 rounded-2xl border border-red-400/30 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1.5">
                Admin / Staff Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@subhone.in"
                  className="w-full rounded-xl border border-white/10 bg-slate-950/70 pl-9 pr-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-white/10 bg-slate-950/70 pl-9 pr-10 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-white py-2.5 text-xs font-semibold text-slate-950 shadow-md hover:bg-slate-100 disabled:opacity-50 transition"
            >
              {busy ? 'Authenticating...' : 'Sign In to Operations App'}
            </button>
          </form>
        </div>

        <div className="text-center">
          <a
            href={STORE_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Open Customer Storefront
          </a>
        </div>
      </div>
    </div>
  );
}
