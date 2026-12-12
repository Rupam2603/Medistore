'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { isWholesaleCustomerRole, useAuth, UserInfo } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import {
  Building2,
  ClipboardList,
  ShoppingBag,
  MapPin,
  LocateFixed,
  LogIn,
  LogOut,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Smartphone,
  LayoutGrid,
  Sparkles,
  Pill,
  Scale,
  HeartPulse,
  Baby,
  Flower2,
  Dumbbell,
  Apple,
  Droplets,
  Stethoscope,
  Leaf,
  HeartHandshake,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

type AuthMethod = 'PASSWORD' | 'OTP';
type PasswordMode = 'SIGN_IN' | 'REGISTER';

const STORE_CATEGORIES = [
  { label: 'All', value: 'ALL', icon: LayoutGrid },
  { label: 'Skin Care', value: 'Skin Care', icon: Sparkles },
  { label: 'Pain Relief', value: 'Pain Relief', icon: Pill },
  { label: 'Weight Loss', value: 'Weight Loss', icon: Scale },
  { label: 'Wellness', value: 'Wellness', icon: HeartPulse },
  { label: 'Baby Care', value: 'Baby Care', icon: Baby },
  { label: 'Women', value: 'Women', icon: Flower2 },
  { label: 'Men', value: 'Men', icon: Dumbbell },
  { label: 'Diet', value: 'Diet', icon: Apple },
  { label: 'Hair Care', value: 'Hair Care', icon: Droplets },
  { label: 'Medical Supplies', value: 'Medical Supplies', icon: Stethoscope },
  { label: 'Ayurveda', value: 'Ayurveda', icon: Leaf },
  { label: 'Sexual Health', value: 'Sexual Health', icon: HeartHandshake },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const catScrollRef = useRef<HTMLDivElement | null>(null);
  const {
    user,
    authModalOpen,
    openAuthModal,
    closeAuthModal,
    sendOtp,
    loginWithOtp,
    loginWithPassword,
    registerWithPassword,
    logout,
  } = useAuth();
  const {
    cartCount,
    cartTotal,
    openCart,
    pinCode,
    pinStatus,
    pinServiceable,
    locatingGps,
    selectedCategory,
    setSelectedCategory,
    setPinCode,
    verifyPin,
    detectGpsLocation,
  } = useCart();
  const [locationOpen, setLocationOpen] = useState(false);
  const [checkingPin, setCheckingPin] = useState(false);
  const [authMethod, setAuthMethod] = useState<AuthMethod>('PASSWORD');
  const [passwordMode, setPasswordMode] = useState<PasswordMode>('SIGN_IN');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<'RETAIL_CUSTOMER' | 'WHOLESALE_BUYER'>('RETAIL_CUSTOMER');
  const [otpHint, setOtpHint] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const routeToCustomerStore = (loggedInUser: UserInfo) => {
    const target = isWholesaleCustomerRole(loggedInUser.role) ? '/wholesale' : '/';
    router.push(target);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const loggedInUser =
        passwordMode === 'SIGN_IN'
          ? await loginWithPassword(email, password)
          : await registerWithPassword({ name, email, mobile, password, accountType });
      closeAuthModal();
      routeToCustomerStore(loggedInUser);
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async () => {
    setAuthError('');
    setOtpHint('');
    setBusy(true);
    try {
      const res = await sendOtp(mobile);
      setOtpHint(res.devOtp ? `Verification code sent (Dev OTP: ${res.devOtp})` : res.message);
    } catch (err: any) {
      setAuthError(err.message || 'Unable to send verification code');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const loggedInUser = await loginWithOtp(mobile, otp, name.trim() || undefined, accountType);
      closeAuthModal();
      routeToCustomerStore(loggedInUser);
    } catch (err: any) {
      setAuthError(err.message || 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  const isWholesale = isWholesaleCustomerRole(user?.role);

  const navLinks = useMemo(() => {
    if (!user) return [];
    if (isWholesale) {
      return [
        { href: '/wholesale', label: 'Trade Catalogue', icon: Building2 },
        { href: '/orders', label: 'Orders & Invoices', icon: ClipboardList },
      ];
    }
    return [{ href: '/orders', label: 'Orders & Invoices', icon: ClipboardList }];
  }, [user, isWholesale]);

  const homeHref = isWholesale ? '/wholesale' : '/';

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/60 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-7 min-w-0">
            <Link href={homeHref} className="flex items-center gap-2 sm:gap-3 group min-w-0">
              <img
                src="/logo.jpg"
                alt="SubhOne MediStore"
                className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-2xl border border-slate-200/70 bg-white object-contain p-0.5 shadow-sm transition group-hover:scale-[1.02]"
              />
              <div className="min-w-0">
                <div className="text-sm sm:text-[15px] font-semibold tracking-tight text-slate-900 truncate">
                  SubhOne
                </div>
                <div className="hidden md:block text-[11px] font-medium text-slate-500 truncate">
                  Licensed Pharmacy • Hooghly, Howrah &amp; Kolkata
                </div>
              </div>
            </Link>

            {navLinks.length > 0 && (
              <nav className="flex items-center gap-1 shrink-0">
                {navLinks.map((link) => {
                  const Icon = link.icon;
                  const active = pathname === link.href;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={`flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium transition ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'border border-slate-200/70 bg-white/70 text-slate-700 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden sm:inline">{link.label}</span>
                      <span className="sm:hidden">{link.href === '/orders' ? 'Orders' : 'Trade'}</span>
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setLocationOpen((prev) => !prev)}
                aria-label="Verify delivery location"
                title={pinStatus || 'Verify delivery PIN'}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/80 text-slate-700 shadow-sm hover:bg-white hover:text-slate-900 transition"
              >
                <MapPin className="h-4 w-4" />
                {pinServiceable === true && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                )}
              </button>

              {locationOpen && (
                <div className="glass-modal fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 rounded-2xl p-4 z-50">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-semibold text-slate-900">Delivery Location</span>
                    <button
                      type="button"
                      onClick={() => setLocationOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-700"
                      aria-label="Close location popover"
                    >
                      ✕
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void detectGpsLocation();
                    }}
                    disabled={locatingGps}
                    className="mb-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/80 disabled:opacity-50 transition"
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    {locatingGps ? 'Detecting GPS location...' : 'Use Current Location (GPS)'}
                  </button>
                  <div className="mb-2 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    <span className="h-px flex-1 bg-slate-200/80" />
                    <span>or enter PIN</span>
                    <span className="h-px flex-1 bg-slate-200/80" />
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setCheckingPin(true);
                      const ok = await verifyPin(pinCode);
                      setCheckingPin(false);
                      if (ok) {
                        setLocationOpen(false);
                      }
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      placeholder="Enter PIN code"
                      className="flex-1 rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={checkingPin}
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
                    >
                      {checkingPin ? '...' : 'Verify'}
                    </button>
                  </form>
                  {pinStatus && (
                    <p
                      className={`mt-2.5 text-[11px] leading-relaxed font-medium ${
                        pinServiceable ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {pinStatus}
                    </p>
                  )}
                  <div className="mt-3 pt-2.5 border-t border-slate-200/70">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Popular Hooghly PINs
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { pin: '712201', label: '712201 Serampore' },
                        { pin: '712203', label: '712203 Mallickpara' },
                        { pin: '712235', label: '712235 Konnagar' },
                        { pin: '712248', label: '712248 Rishra' },
                        { pin: '712258', label: '712258 Uttarpara' },
                      ].map((item) => (
                        <button
                          key={item.pin}
                          type="button"
                          onClick={async () => {
                            setPinCode(item.pin);
                            setCheckingPin(true);
                            const ok = await verifyPin(item.pin);
                            setCheckingPin(false);
                            if (ok) setLocationOpen(false);
                          }}
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium border transition ${
                            pinCode === item.pin
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white/80 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {!isWholesale && (
              <button
                type="button"
                onClick={() => {
                  if (pathname !== '/') {
                    router.push('/?cart=1');
                  } else {
                    openCart();
                  }
                }}
                aria-label={`Open cart (${cartCount} items)`}
                className="flex items-center gap-1.5 sm:gap-2 rounded-full border border-slate-200/80 bg-white/80 px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-slate-900 shadow-sm hover:bg-white transition"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-emerald-700" />
                <span className="sm:hidden">{cartCount}</span>
                <span className="hidden sm:inline">Cart ({cartCount})</span>
                {cartCount > 0 && (
                  <>
                    <span className="hidden sm:inline text-slate-300">•</span>
                    <span className="hidden sm:inline">₹{cartTotal}</span>
                  </>
                )}
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                <div className="hidden sm:flex flex-col items-end pr-1">
                  <span className="text-xs font-semibold text-slate-900">{user.name}</span>
                  <span className="text-[11px] font-medium text-emerald-700">
                    {user.role.replace(/_/g, ' ')} {user.role === 'WHOLESALE_BUYER' ? `• KYC ${user.kycStatus}` : ''}
                  </span>
                </div>
                <Link
                  href="/account"
                  className={`flex items-center gap-1 rounded-full px-2.5 sm:px-3.5 py-1.5 text-xs font-medium transition ${
                    pathname === '/account'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'border border-slate-200/80 bg-white/75 text-slate-700 hover:bg-white'
                  }`}
                >
                  <User className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">My Account</span>
                  <span className="sm:hidden">Account</span>
                </Link>
                <button
                  onClick={handleLogout}
                  aria-label="Sign Out"
                  className="flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-100/80 p-2 sm:px-3 sm:py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200/80 transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                onClick={openAuthModal}
                className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3 sm:px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 transition"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {!isWholesale && (
        <div className="border-b border-white/60 bg-white/55 backdrop-blur-lg">
          <div className="relative mx-auto flex max-w-7xl items-center px-2 py-2 sm:px-6">
            <button
              type="button"
              onClick={() => catScrollRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
              aria-label="Scroll categories left"
              className="hidden sm:flex mr-1.5 h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-600 shadow-sm hover:bg-white hover:text-slate-900 transition"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <div
              ref={catScrollRef}
              onWheel={(e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && catScrollRef.current) {
                  catScrollRef.current.scrollLeft += e.deltaY;
                }
              }}
              className="no-scrollbar flex flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto scroll-smooth px-1"
            >
              {STORE_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = selectedCategory === cat.value && pathname === '/';
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.value);
                      if (pathname !== '/') {
                        router.push('/');
                      }
                    }}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white/85 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => catScrollRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
              aria-label="Scroll categories right"
              className="hidden sm:flex ml-1.5 h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-600 shadow-sm hover:bg-white hover:text-slate-900 transition"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-sm p-3 sm:p-4">
          <div className="glass-modal w-full max-w-md rounded-3xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between mb-5">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">Account Access</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sign in with email and password or verify via mobile OTP
                </p>
              </div>
              <button
                onClick={closeAuthModal}
                className="rounded-full p-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100/80 p-1 mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('PASSWORD');
                  setAuthError('');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  authMethod === 'PASSWORD' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                Email &amp; Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('OTP');
                  setAuthError('');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  authMethod === 'OTP' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Mobile OTP
              </button>
            </div>

            {authError && (
              <div className="mb-4 rounded-2xl border border-red-200/80 bg-red-50/80 px-3.5 py-2.5 text-xs text-red-700">
                {authError}
              </div>
            )}
            {otpHint && authMethod === 'OTP' && (
              <div className="mb-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-700">
                {otpHint}
              </div>
            )}

            {authMethod === 'PASSWORD' ? (
              <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600">
                    {passwordMode === 'SIGN_IN' ? 'Registered customers & buyers' : 'Create your SubhOne account'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPasswordMode(passwordMode === 'SIGN_IN' ? 'REGISTER' : 'SIGN_IN');
                      setAuthError('');
                    }}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    {passwordMode === 'SIGN_IN' ? 'Create Account' : 'Existing Account?'}
                  </button>
                </div>

                {passwordMode === 'REGISTER' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                        placeholder="Full name"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Mobile Number</label>
                      <input
                        type="text"
                        required
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                        placeholder="10-digit mobile"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Email Address</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white/80 pl-9 pr-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                      placeholder="name@company.com"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Password</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white/80 pl-9 pr-9 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                      placeholder="Enter your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {passwordMode === 'REGISTER' && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Account Category</label>
                    <select
                      value={accountType}
                      onChange={(e) => setAccountType(e.target.value as 'RETAIL_CUSTOMER' | 'WHOLESALE_BUYER')}
                      className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="RETAIL_CUSTOMER">Retail Customer</option>
                      <option value="WHOLESALE_BUYER">Wholesale Partner (B2B)</option>
                    </select>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 transition"
                >
                  {busy
                    ? 'Authenticating...'
                    : passwordMode === 'SIGN_IN'
                    ? 'Sign In'
                    : 'Create Account'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleOtpSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Mobile Number</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                      placeholder="10-digit mobile number"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSendOtp}
                      className="rounded-xl border border-slate-300 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-white disabled:opacity-50 transition"
                    >
                      Send OTP
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">One-Time Password</label>
                  <input
                    type="text"
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                    placeholder="6-digit verification code"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Full Name (New User)</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                      placeholder="Optional"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Account Category</label>
                    <select
                      value={accountType}
                      onChange={(e) => setAccountType(e.target.value as 'RETAIL_CUSTOMER' | 'WHOLESALE_BUYER')}
                      className="w-full rounded-xl border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="RETAIL_CUSTOMER">Retail Customer</option>
                      <option value="WHOLESALE_BUYER">Wholesale Partner (B2B)</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 transition"
                >
                  {busy ? 'Verifying...' : 'Verify & Sign In'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
