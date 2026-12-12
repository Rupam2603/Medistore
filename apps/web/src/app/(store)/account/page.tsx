'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { isWholesaleCustomerRole, useAuth } from '@/context/AuthContext';
import {
  User,
  Lock,
  MapPin,
  CheckCircle2,
  Trash2,
  Star,
  Award,
  Building2,
  ClipboardList,
  Plus,
} from 'lucide-react';

export default function CustomerAccountPage() {
  const { user, loading, openAuthModal, refreshUser } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [consentMarketing, setConsentMarketing] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    line1: '',
    line2: '',
    city: 'Serampore',
    district: 'Hooghly',
    pinCode: '712201',
    isDefault: true,
  });

  const [busySection, setBusySection] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setEmail(user.email || '');
    setConsentMarketing(Boolean(user.consentMarketing));
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusySection('profile');
    try {
      await apiFetch('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim() || null,
          consentMarketing,
        }),
      });
      await refreshUser();
      setMessage('Profile details updated.');
    } catch (err: any) {
      setError(err.message || 'Could not update profile');
    } finally {
      setBusySection(null);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setBusySection('password');
    try {
      await apiFetch('/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: user?.hasPassword ? currentPassword : undefined,
          newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await refreshUser();
      setMessage('Password updated successfully.');
    } catch (err: any) {
      setError(err.message || 'Could not update password');
    } finally {
      setBusySection(null);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusySection('address');
    try {
      await apiFetch('/auth/addresses', {
        method: 'POST',
        body: JSON.stringify(addrForm),
      });
      setAddrForm({
        label: 'Home',
        line1: '',
        line2: '',
        city: 'Serampore',
        district: 'Hooghly',
        pinCode: '712201',
        isDefault: false,
      });
      await refreshUser();
      setMessage('Delivery address saved.');
    } catch (err: any) {
      setError(err.message || 'Could not save address');
    } finally {
      setBusySection(null);
    }
  };

  const handleSetDefaultAddress = async (id: string) => {
    setError('');
    setMessage('');
    try {
      await apiFetch(`/auth/addresses/${id}/default`, { method: 'PATCH' });
      await refreshUser();
      setMessage('Default delivery address updated.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    setError('');
    setMessage('');
    try {
      await apiFetch(`/auth/addresses/${id}`, { method: 'DELETE' });
      await refreshUser();
      setMessage('Address removed.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!loading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="glass-panel rounded-3xl p-8 text-center space-y-3">
          <User className="mx-auto h-10 w-10 text-slate-700" />
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Account Management</h1>
          <p className="text-sm text-slate-500">
            Sign in to manage your personal profile, security password, and saved delivery addresses.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="mt-2 rounded-full bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-slate-500">
        Loading account details...
      </div>
    );
  }

  const isWholesale = isWholesaleCustomerRole(user.role);

  return (
    <div className="mx-auto max-w-5xl px-3 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      {/* Account Summary Header */}
      <section className="glass-panel rounded-3xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white font-semibold text-lg">
            {user.name?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">{user.name}</h1>
              <span className="rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                {user.role.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Mobile: {user.mobile} {user.email ? `• ${user.email}` : ''}
              {user.createdAt ? ` • Member since ${new Date(user.createdAt).toLocaleDateString()}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/orders"
            className="flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/80 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-white transition"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Orders &amp; Invoices
          </Link>
          <Link
            href={isWholesale ? '/wholesale' : '/'}
            className="rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
          >
            {isWholesale ? 'Open Trade Store' : 'Back to Store'}
          </Link>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200/80 bg-red-50/85 backdrop-blur px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/85 backdrop-blur px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{message}</span>
        </div>
      )}

      {/* Loyalty or Wholesale Trade Status */}
      {!isWholesale && user.customerProfile && (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="glass-panel rounded-3xl p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Award className="h-4 w-4 text-emerald-700" /> Loyalty Points
            </div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900">
              {user.customerProfile.loyaltyPoints}
            </div>
          </div>
          <div className="glass-panel rounded-3xl p-5">
            <div className="text-xs font-medium text-slate-500">Wallet Balance</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900">
              ₹{user.customerProfile.walletBalance.toFixed(2)}
            </div>
          </div>
          <div className="glass-panel rounded-3xl p-5">
            <div className="text-xs font-medium text-slate-500">Referral Code</div>
            <div className="mt-1.5 text-lg font-semibold font-mono text-emerald-800">
              {user.customerProfile.referralCode}
            </div>
          </div>
        </section>
      )}

      {isWholesale && (
        <section className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Building2 className="h-5 w-5 text-indigo-700" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {user.wholesaleBuyer ? user.wholesaleBuyer.businessName : 'Wholesale Compliance Pending'}
              </div>
              <div className="text-xs text-slate-500">
                {user.wholesaleBuyer
                  ? `GSTIN: ${user.wholesaleBuyer.gstin} • DL: ${user.wholesaleBuyer.drugLicenceNumber} • Status: ${user.wholesaleBuyer.kycStatus}`
                  : 'Complete your GSTIN & Drug Licence registration on the Trade Portal.'}
              </div>
            </div>
          </div>
          <Link
            href="/wholesale"
            className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition"
          >
            Manage B2B Profile
          </Link>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {/* Profile Information */}
        <form onSubmit={handleSaveProfile} className="glass-panel rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">Profile Details</h2>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Registered Mobile Number</label>
            <input
              type="text"
              disabled
              value={user.mobile}
              className="w-full rounded-xl border border-slate-200/70 bg-slate-100/70 px-3 py-2 text-sm text-slate-500 cursor-not-allowed"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={consentMarketing}
              onChange={(e) => setConsentMarketing(e.target.checked)}
              className="rounded border-slate-300"
            />
            Receive refill reminders and health updates
          </label>

          <button
            type="submit"
            disabled={busySection === 'profile'}
            className="w-full rounded-2xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {busySection === 'profile' ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>

        {/* Password & Security */}
        <form onSubmit={handleUpdatePassword} className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              {user.hasPassword ? 'Change Password' : 'Set Account Password'}
            </h2>
          </div>

          {user.hasPassword && (
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busySection === 'password'}
            className="w-full rounded-2xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {busySection === 'password' ? 'Updating...' : user.hasPassword ? 'Update Password' : 'Save Password'}
          </button>
        </form>
      </div>

      {/* Saved Delivery Addresses */}
      <section className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-slate-700" />
          <h2 className="text-base font-semibold text-slate-900">Saved Delivery Addresses</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {!user.addresses || user.addresses.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-slate-200/70 bg-white/50 p-5 text-center text-xs text-slate-500">
              No saved delivery addresses yet. Add one below for faster checkout.
            </div>
          ) : (
            user.addresses.map((addr) => (
              <div
                key={addr.id}
                className="rounded-2xl border border-slate-200/70 bg-white/75 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">{addr.label}</span>
                    {addr.isDefault && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    {addr.city}, {addr.district}, {addr.state} – {addr.pinCode}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleSetDefaultAddress(addr.id)}
                      className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition"
                    >
                      <Star className="h-3 w-3" /> Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    className="flex items-center gap-1 rounded-full border border-red-200 bg-red-50/80 px-3 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100 transition"
                  >
                    <Trash2 className="h-3 w-3" /> Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAddAddress} className="border-t border-slate-200/60 pt-5 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Plus className="h-3.5 w-3.5" /> Add New Address
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={addrForm.label}
              onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
              placeholder="Label (Home / Clinic)"
              className="rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
            />
            <input
              type="text"
              required
              value={addrForm.line1}
              onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
              placeholder="Street Address / House No."
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
            />
            <input
              type="text"
              value={addrForm.city}
              onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
              required
              placeholder="City / Town"
              className="rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
            />
            <input
              type="text"
              value={addrForm.district}
              onChange={(e) => setAddrForm({ ...addrForm, district: e.target.value })}
              required
              placeholder="District"
              className="rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
            />
            <input
              type="text"
              required
              pattern="\d{6}"
              value={addrForm.pinCode}
              onChange={(e) => setAddrForm({ ...addrForm, pinCode: e.target.value })}
              placeholder="6-Digit PIN Code"
              className="rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={addrForm.isDefault}
                onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })}
                className="rounded border-slate-300"
              />
              Set as default delivery address
            </label>
            <button
              type="submit"
              disabled={busySection === 'address'}
              className="rounded-full bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
            >
              {busySection === 'address' ? 'Saving...' : 'Save Address'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
