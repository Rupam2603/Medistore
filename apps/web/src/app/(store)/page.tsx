'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getCartGstBreakdown, GstBreakdownItem } from '@/lib/gst';
import { isWholesaleCustomerRole, useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { ProductThumbnail } from '@/components/ProductThumbnail';
import { PromoCarousel, PromoBannerItem } from '@/components/PromoCarousel';
import {
  Search,
  Snowflake,
  FileText,
  CheckCircle2,
  Plus,
  Minus,
  Tag,
  ShieldAlert,
  LocateFixed,
  ChevronLeft,
  ChevronRight,
  MapPin,
  ShieldCheck,
  Truck,
  Sparkles,
  Upload,
  CreditCard,
  Smartphone,
  Banknote,
  PackageCheck,
  X,
} from 'lucide-react';

interface Product {
  id: string;
  sku: string;
  name: string;
  brandName: string;
  genericName: string;
  composition: string;
  manufacturer: string;
  category: string;
  packSize: string;
  unitOfSale: string;
  hsnCode?: string;
  gstRate?: number;
  imageUrl?: string | null;
  description?: string | null;
  storageConditions?: string | null;
  returnPolicy?: string | null;
  mrp: number;
  retailPrice: number;
  prescriptionRequired: boolean;
  scheduleCategory?: string;
  coldChain: boolean;
  inStock: boolean;
  substituteSkus?: string;
}

const GUEST_CART_KEY = 'subhone_guest_cart';

interface GuestCartItem {
  id: string;
  productId: string;
  name: string;
  unitRate: number;
  gstRate: number;
  quantity: number;
  prescriptionRequired: boolean;
  coldChain: boolean;
}

function buildGuestCart(items: GuestCartItem[]) {
  const mappedItems = items.map((item) => {
    const lineSubtotal = Number((item.unitRate * item.quantity).toFixed(2));
    const taxAmount = Number(((lineSubtotal * item.gstRate) / 100).toFixed(2));
    return {
      ...item,
      taxAmount,
      lineTotal: Number((lineSubtotal + taxAmount).toFixed(2)),
    };
  });
  const subtotal = Number(mappedItems.reduce((s, i) => s + i.unitRate * i.quantity, 0).toFixed(2));
  const taxTotal = Number(mappedItems.reduce((s, i) => s + i.taxAmount, 0).toFixed(2));
  const gstBreakdown = getCartGstBreakdown(mappedItems);
  const deliveryCharge = mappedItems.length === 0 ? 0 : subtotal > 149 ? 0 : 30;
  const grandTotal = Number((subtotal + taxTotal + deliveryCharge).toFixed(2));
  return {
    items: mappedItems,
    summary: {
      subtotal,
      discountTotal: 0,
      taxTotal,
      gstBreakdown,
      deliveryCharge,
      grandTotal,
      prescriptionRequired: mappedItems.some((i) => i.prescriptionRequired),
      coldChainRequired: mappedItems.some((i) => i.coldChain),
    },
  };
}

function readGuestCartItems(): GuestCartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    return raw ? (JSON.parse(raw) as GuestCartItem[]) : [];
  } catch {
    return [];
  }
}

function writeGuestCartItems(items: GuestCartItem[]) {
  if (typeof window === 'undefined') return;
  if (items.length === 0) localStorage.removeItem(GUEST_CART_KEY);
  else localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
}

export default function RetailStorePage() {
  const router = useRouter();
  const { user, loading, openAuthModal } = useAuth();
  const {
    cartOpen,
    openCart,
    closeCart,
    setCartMeta,
    pinCode,
    addressLine,
    city,
    district,
    pinStatus,
    pinServiceable,
    locatingGps,
    selectedCategory,
    setSelectedCategory,
    setPinCode,
    setAddressLine,
    setCity,
    verifyPin,
    detectGpsLocation,
  } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loadingCatalogue, setLoadingCatalogue] = useState(true);
  const [banners, setBanners] = useState<PromoBannerItem[]>([]);
  const [essentialTab, setEssentialTab] = useState<string>('ALL');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const wellBeingScrollRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [visibleAllCount, setVisibleAllCount] = useState(30);
  const [cart, setCart] = useState<any>(null);
  const [couponInput, setCouponInput] = useState('');
  const [rxDoctor, setRxDoctor] = useState('');
  const [rxFileUrl, setRxFileUrl] = useState('');
  const [rxFileName, setRxFileName] = useState('');
  const [rxId, setRxId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadCatalogue = async (searchTerm = debouncedQuery) => {
    try {
      const params = new URLSearchParams({ storefront: 'RETAIL', limit: '500' });
      if (searchTerm.trim()) params.set('q', searchTerm.trim());
      if (selectedCategory !== 'ALL') params.set('category', selectedCategory);
      const data = await apiFetch<{ products: Product[] }>(`/catalogue/products?${params.toString()}`);
      setProducts(data.products);
      if (selectedCategory === 'ALL' && !searchTerm.trim()) {
        setAllProducts(data.products);
        try {
          localStorage.setItem('subhone_retail_cache_v1', JSON.stringify(data.products.slice(0, 60)));
        } catch {}
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoadingCatalogue(false);
    }
  };

  const loadBanners = async () => {
    try {
      const data = await apiFetch<{ banners: PromoBannerItem[] }>('/catalogue/banners');
      setBanners(data.banners);
      try {
        localStorage.setItem('subhone_banners_cache_v1', JSON.stringify(data.banners));
      } catch {}
    } catch {}
  };

  const loadCart = async () => {
    if (!user) {
      const guestItems = readGuestCartItems();
      setCart(guestItems.length > 0 ? buildGuestCart(guestItems) : null);
      return;
    }
    if (isWholesaleCustomerRole(user.role)) return;
    try {
      const guestItems = readGuestCartItems();
      if (guestItems.length > 0) {
        for (const item of guestItems) {
          await apiFetch('/cart/items', {
            method: 'POST',
            body: JSON.stringify({ productId: item.productId, quantity: item.quantity, storefront: 'RETAIL' }),
          });
        }
        writeGuestCartItems([]);
      }
      const data = await apiFetch<{ cart: any }>('/cart?storefront=RETAIL');
      setCart(data.cart);
    } catch {}
  };

  useEffect(() => {
    try {
      const cachedProds = localStorage.getItem('subhone_retail_cache_v1');
      if (cachedProds) {
        const parsed = JSON.parse(cachedProds);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProducts(parsed);
          setAllProducts(parsed);
          setLoadingCatalogue(false);
        }
      }
      const cachedBanners = localStorage.getItem('subhone_banners_cache_v1');
      if (cachedBanners) {
        const parsedB = JSON.parse(cachedBanners);
        if (Array.isArray(parsedB)) setBanners(parsedB);
      }
    } catch {}
    loadBanners();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setVisibleAllCount(30);
    loadCatalogue(debouncedQuery);
  }, [selectedCategory, debouncedQuery, user]);

  // Automatic live sync with Admin catalogue & banners without page reload
  useEffect(() => {
    let lastVersion = '';
    let active = true;
    const checkSync = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await apiFetch<{ version: string }>('/catalogue/version');
        if (!active || !res.version) return;
        if (lastVersion && lastVersion !== res.version) {
          loadCatalogue();
          loadBanners();
        }
        lastVersion = res.version;
      } catch {}
    };
    void checkSync();
    const timer = setInterval(checkSync, 10000);
    window.addEventListener('focus', checkSync);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', checkSync);
    };
  }, [selectedCategory, query, user]);

  useEffect(() => {
    if (!loading && user && isWholesaleCustomerRole(user.role)) {
      router.replace('/wholesale');
    }
  }, [loading, user, router]);

  useEffect(() => {
    loadCart();
  }, [user]);

  useEffect(() => {
    if (user || products.length === 0) return;
    const guestItems = readGuestCartItems();
    if (guestItems.length === 0) return;
    let changed = false;
    const synced = guestItems.map((item) => {
      const match = products.find((p) => p.id === item.productId);
      if (!match) return item;
      const latestGst = match.gstRate ?? item.gstRate;
      const latestRate = match.retailPrice;
      if (item.gstRate !== latestGst || item.unitRate !== latestRate) {
        changed = true;
        return { ...item, gstRate: latestGst, unitRate: latestRate };
      }
      return item;
    });
    if (changed) {
      writeGuestCartItems(synced);
      setCart(buildGuestCart(synced));
    }
  }, [products, user]);

  useEffect(() => {
    setCartMeta(cart?.items?.length || 0, cart?.summary?.grandTotal ?? 0);
  }, [cart, setCartMeta]);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('cart') === '1') {
      openCart();
      router.replace('/');
    }
  }, [openCart, router]);

  const addToCart = async (productId: string) => {
    setError('');
    if (!user) {
      const product = products.find((p) => p.id === productId);
      if (!product) return;
      const items = readGuestCartItems();
      const existing = items.find((i) => i.productId === productId);
      if (existing) {
        existing.quantity += 1;
      } else {
        items.push({
          id: productId,
          productId,
          name: product.name,
          unitRate: product.retailPrice,
          gstRate: product.gstRate ?? 0,
          quantity: 1,
          prescriptionRequired: product.prescriptionRequired,
          coldChain: product.coldChain,
        });
      }
      writeGuestCartItems(items);
      setCart(buildGuestCart(items));
      setMessage('Added to cart');
      setTimeout(() => setMessage(''), 2000);
      return;
    }
    try {
      const data = await apiFetch<{ cart: any }>('/cart/items', {
        method: 'POST',
        body: JSON.stringify({ productId, quantity: 1, storefront: 'RETAIL' }),
      });
      setCart(data.cart);
      setMessage('Added to cart');
      setTimeout(() => setMessage(''), 2000);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const updateQty = async (productId: string, quantity: number) => {
    if (!user) {
      const items = readGuestCartItems()
        .map((i) => (i.productId === productId ? { ...i, quantity } : i))
        .filter((i) => i.quantity > 0);
      writeGuestCartItems(items);
      setCart(items.length > 0 ? buildGuestCart(items) : null);
      return;
    }
    try {
      const data = await apiFetch<{ cart: any }>(`/cart/items/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      });
      setCart(data.cart);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const applyCoupon = async () => {
    if (!user) {
      setError('Sign in to apply promotional codes and complete checkout.');
      openAuthModal();
      return;
    }
    try {
      const data = await apiFetch<{ cart: any }>('/cart/coupon', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput }),
      });
      setCart(data.cart);
      setMessage(`Coupon ${couponInput.toUpperCase()} applied`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const uploadPrescription = async () => {
    if (!user) {
      setError('Sign in to upload a prescription and complete your order.');
      openAuthModal();
      return;
    }
    try {
      const res = await apiFetch<{ prescription: { id: string } }>('/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          fileUrl: rxFileUrl,
          fileType: 'IMAGE',
          doctorName: rxDoctor || 'Dr. S. Mukherjee',
        }),
      });
      setRxId(res.prescription.id);
      setMessage('Prescription attached to your order');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const placeOrder = async () => {
    if (!user) {
      setError('Please sign in to place an order.');
      openAuthModal();
      return;
    }
    setError('');
    try {
      const res = await apiFetch<{ order: any }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          storefront: 'RETAIL',
          paymentMethod,
          prescriptionId: rxId || undefined,
          deliveryAddress: {
            line1: addressLine,
            city,
            district,
            state: 'West Bengal',
            pinCode,
          },
        }),
      });
      setCart(null);
      closeCart();
      setRxId('');
      setMessage(`Order ${res.order.orderNumber} confirmed (${res.order.status.replace(/_/g, ' ')})`);
      loadCart();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!loading && user && isWholesaleCustomerRole(user.role)) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-slate-500">
        Redirecting to Wholesale Trade Portal...
      </div>
    );
  }

  const showcasePool = allProducts.length > 0 ? allProducts : products;
  const essentialProducts = useMemo(() => {
    const filtered =
      essentialTab === 'ALL'
        ? showcasePool
        : showcasePool.filter((p) => p.category === essentialTab);
    return filtered.slice(0, 5);
  }, [showcasePool, essentialTab]);

  const lowestPriceDeals = useMemo(
    () =>
      [...showcasePool]
        .sort((a, b) => {
          const discA = (a.mrp - a.retailPrice) / a.mrp;
          const discB = (b.mrp - b.retailPrice) / b.mrp;
          return discB - discA;
        })
        .slice(0, 5),
    [showcasePool]
  );

  const getCartQty = (productId: string): number => {
    const found = cart?.items?.find((i: any) => i.productId === productId);
    return found ? Number(found.quantity) : 0;
  };

  const renderProductCard = (p: Product, compact = false) => {
    const discountPct = Math.round(((p.mrp - p.retailPrice) / p.mrp) * 100);
    const qtyInCart = getCartQty(p.id);
    return (
      <div
        key={p.id}
        className="glass-card group flex flex-col justify-between rounded-2xl p-2.5 sm:p-3 transition hover:-translate-y-0.5 hover:shadow-md"
      >
        <div>
          <div
            onClick={() => setSelectedProduct(p)}
            className="relative mb-2 sm:mb-2.5 cursor-pointer overflow-hidden rounded-xl bg-transparent"
          >
            <ProductThumbnail
              src={p.imageUrl}
              alt={p.name}
              className={`${compact ? 'h-28 sm:h-32' : 'h-32 sm:h-36'} w-full border-0 transition duration-300 group-hover:scale-105`}
            />
            <div className="absolute left-2 top-2 flex flex-wrap gap-1">
              {discountPct > 0 && (
                <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                  {discountPct}% OFF
                </span>
              )}
              {p.prescriptionRequired && (
                <span className="flex items-center gap-0.5 rounded-md bg-amber-100/95 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  <FileText className="h-2.5 w-2.5" /> Rx
                </span>
              )}
              {p.coldChain && (
                <span className="flex items-center gap-0.5 rounded-md bg-sky-100/95 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                  <Snowflake className="h-2.5 w-2.5" /> 2–8°C
                </span>
              )}
            </div>

            {p.inStock ? (
              qtyInCart > 0 ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-2 right-2 flex items-center gap-1 rounded-xl border border-emerald-600 bg-emerald-600 px-1.5 py-1 text-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => updateQty(p.id, qtyInCart - 1)}
                    className="rounded p-0.5 hover:bg-emerald-700"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="min-w-[1.1rem] text-center text-xs font-semibold">
                    {qtyInCart}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(p.id, qtyInCart + 1)}
                    className="rounded p-0.5 hover:bg-emerald-700"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    addToCart(p.id);
                  }}
                  className="absolute bottom-2 right-2 rounded-xl border border-emerald-600 bg-white/95 px-3 py-1 text-xs font-semibold text-emerald-700 shadow-sm hover:bg-emerald-600 hover:text-white transition"
                >
                  Add
                </button>
              )
            ) : (
              <span className="absolute bottom-2 right-2 rounded-xl bg-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                Out
              </span>
            )}
          </div>

          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
            {p.category}
          </p>
          <button
            type="button"
            onClick={() => setSelectedProduct(p)}
            className="mt-0.5 text-left line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900 hover:text-emerald-700 transition"
          >
            {p.name}
          </button>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
            {p.genericName} • {p.packSize}
          </p>
        </div>

        <div className="mt-2.5 flex items-baseline justify-between border-t border-slate-200/60 pt-2">
          <div>
            <span className="text-sm font-bold text-slate-900">₹{p.retailPrice.toFixed(0)}</span>
            {p.mrp > p.retailPrice && (
              <span className="ml-1.5 text-[11px] text-slate-400 line-through">
                ₹{p.mrp.toFixed(0)}
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-500">GST {p.gstRate ?? 12}%</span>
        </div>
      </div>
    );
  };

  const wellBeingCategories = [
    { label: 'Skin Care', value: 'Skin Care', img: '/categories/cat-skin-care.jpg', tint: 'from-rose-50 to-orange-50' },
    { label: 'Pain Relief', value: 'Pain Relief', img: '/categories/cat-pain-relief.jpg', tint: 'from-sky-50 to-indigo-50' },
    { label: 'Weight Loss', value: 'Weight Loss', img: '/categories/cat-weight-loss.jpg', tint: 'from-emerald-50 to-teal-50' },
    { label: 'Wellness', value: 'Wellness', img: '/categories/cat-wellness.jpg', tint: 'from-amber-50 to-yellow-50' },
    { label: 'Baby Care', value: 'Baby Care', img: '/categories/cat-baby-care.jpg', tint: 'from-cyan-50 to-sky-50' },
    { label: 'Women', value: 'Women', img: '/categories/cat-women.jpg', tint: 'from-pink-50 to-rose-50' },
    { label: 'Men', value: 'Men', img: '/categories/cat-men.jpg', tint: 'from-slate-100 to-blue-50' },
    { label: 'Diet', value: 'Diet', img: '/categories/cat-diet.jpg', tint: 'from-lime-50 to-emerald-50' },
    { label: 'Hair Care', value: 'Hair Care', img: '/categories/cat-hair-care.jpg', tint: 'from-violet-50 to-purple-50' },
    { label: 'Medical Supplies', value: 'Medical Supplies', img: '/categories/cat-medical-supplies.jpg', tint: 'from-teal-50 to-cyan-50' },
    { label: 'Ayurveda', value: 'Ayurveda', img: '/categories/cat-ayurveda.jpg', tint: 'from-emerald-50 to-lime-50' },
    { label: 'Sexual Health', value: 'Sexual Health', img: '/categories/cat-sexual-health.jpg', tint: 'from-rose-50 to-fuchsia-50' },
  ];

  const isFiltered = selectedCategory !== 'ALL' || query.trim().length > 0;

  return (
    <div className="mx-auto max-w-7xl px-3 py-3 pb-24 sm:px-6 sm:py-4 sm:pb-6 space-y-5 sm:space-y-6">
      {/* Standalone Search Bar */}
      <section aria-label="Search products">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search medicines, salts, skin care, or brands..."
            className="w-full rounded-2xl border border-slate-200/80 bg-white/85 backdrop-blur-xl pl-11 pr-10 py-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-[0_6px_24px_rgba(15,23,42,0.04)] focus:border-emerald-500 focus:bg-white focus:outline-none transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </section>

      {/* Promotional Banners */}
      <section>
        <PromoCarousel banners={banners} />
      </section>

      {loadingCatalogue && products.length === 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="glass-card rounded-2xl p-3 space-y-3 animate-pulse">
              <div className="h-32 rounded-xl bg-slate-200/70" />
              <div className="h-3 w-3/4 rounded bg-slate-200/70" />
              <div className="h-3 w-1/2 rounded bg-slate-200/70" />
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-200/80 bg-red-50/85 backdrop-blur px-4 py-3 text-xs text-red-700 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="font-semibold hover:opacity-75">✕</button>
        </div>
      )}
      {message && (
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/85 backdrop-blur px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{message}</span>
        </div>
      )}

      {/* When searching or filtering by category, show matching results immediately */}
      {isFiltered ? (
        <section id="catalogue" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {selectedCategory !== 'ALL' ? selectedCategory : 'Search Results'}
              </h2>
              <p className="text-xs text-slate-500">{products.length} products found</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('ALL');
                setQuery('');
              }}
              className="rounded-full border border-slate-200 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white transition"
            >
              Reset Filter
            </button>
          </div>

          {products.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
              <p className="text-sm text-slate-500">No products matched your current filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setQuery('');
                }}
                className="rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
              >
                View All Products
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
                {products.slice(0, visibleAllCount).map((p) => renderProductCard(p))}
              </div>
              {products.length > visibleAllCount && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleAllCount((c) => c + 30)}
                    className="rounded-2xl border border-slate-300/80 bg-white/90 px-6 py-2.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-white transition"
                  >
                    Load More Products ({products.length - visibleAllCount} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          {/* Section 1: Everyday Essentials with sub-tabs + horizontal/grid product strip */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                Everyday Essentials
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'Top Picks', value: 'ALL' },
                  { label: 'Pain Relief', value: 'Pain Relief' },
                  { label: 'Skin Care', value: 'Skin Care' },
                  { label: 'Wellness', value: 'Wellness' },
                ].map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setEssentialTab(t.value)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      essentialTab === t.value
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'border border-slate-200/80 bg-white/80 text-slate-600 hover:bg-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
              {essentialProducts.map((p) => renderProductCard(p, true))}
            </div>

            <div className="pt-1">
              <a
                href="#catalogue"
                className="flex w-full items-center justify-center gap-1 rounded-2xl border border-emerald-600/30 bg-white/80 py-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50/70 transition"
              >
                View All Products <ChevronRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </section>

          {/* Compact Promo Offer Strip */}
          <section className="glass-panel rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 border border-emerald-200/70 bg-gradient-to-r from-emerald-50/85 via-white/90 to-sky-50/85">
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                OFFER
              </span>
              <p className="text-xs sm:text-sm font-semibold text-slate-900">
                Save 10% extra with code <span className="font-mono text-emerald-700">SUBH10</span> on orders above ₹299
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCouponInput('SUBH10');
                openCart();
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Apply in Cart <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </section>

          {/* Section 2: Everything for Your Well-Being (Single-Line Side-Scrolling Categories) */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                Everything for Your Well-Being
              </h2>
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => wellBeingScrollRef.current?.scrollBy({ left: -320, behavior: 'smooth' })}
                    aria-label="Scroll well-being categories left"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-600 shadow-sm hover:bg-white hover:text-slate-900 transition"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => wellBeingScrollRef.current?.scrollBy({ left: 320, behavior: 'smooth' })}
                    aria-label="Scroll well-being categories right"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-600 shadow-sm hover:bg-white hover:text-slate-900 transition"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Explore All
                </button>
              </div>
            </div>
            <div
              ref={wellBeingScrollRef}
              className="no-scrollbar flex flex-nowrap gap-3 overflow-x-auto scroll-smooth snap-x pb-1"
            >
              {wellBeingCategories.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className="glass-card group flex w-28 sm:w-36 md:w-40 shrink-0 snap-start flex-col items-center rounded-2xl p-2.5 sm:p-3 text-center transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div
                    className={`mb-2 aspect-square w-full overflow-hidden rounded-xl bg-gradient-to-br ${cat.tint}`}
                  >
                    <img
                      src={cat.img}
                      alt={cat.label}
                      className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <span className="whitespace-nowrap text-xs font-semibold text-slate-800">{cat.label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Section 3: In The Spotlight */}
          <section className="space-y-3.5">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              In The Spotlight
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {[
                {
                  title: 'Skin & Barrier Care',
                  sub: 'Gentle dermatologist-tested cleansers & hydration',
                  badge: 'Up to 15% OFF',
                  cat: 'Skin Care',
                  img: '/products/SKIN-CETAPHIL-125.jpg',
                  gradient: 'from-amber-100/80 via-orange-50/80 to-white/90',
                },
                {
                  title: 'Cold-Chain Diabetes Care',
                  sub: '2°C–8°C insulin pens & glucose monitoring strips',
                  badge: '5% GST Essentials',
                  cat: 'Medical Supplies',
                  img: '/products/MED-LANTUS-PEN.jpg',
                  gradient: 'from-sky-100/80 via-cyan-50/80 to-white/90',
                },
                {
                  title: 'Daily Vitamins & Nutrition',
                  sub: 'Multivitamins & high-protein clinical nutrition',
                  badge: 'Bestsellers',
                  cat: 'Wellness',
                  img: '/products/WELL-SUPRADYN-15.jpg',
                  gradient: 'from-emerald-100/80 via-teal-50/80 to-white/90',
                },
              ].map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => setSelectedCategory(card.cat)}
                  className={`flex items-center justify-between gap-3 rounded-2xl border border-white/80 bg-gradient-to-br ${card.gradient} p-4 text-left shadow-sm transition hover:shadow-md`}
                >
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-800">
                      <Sparkles className="h-3 w-3 text-emerald-600" /> {card.badge}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
                    <p className="text-[11px] text-slate-600 leading-snug">{card.sub}</p>
                  </div>
                  <img
                    src={card.img}
                    alt={card.title}
                    className="h-20 w-20 shrink-0 rounded-xl bg-white object-contain p-1.5 shadow-sm"
                  />
                </button>
              ))}
            </div>
          </section>

          {/* Section 4: Lowest Price Deals */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                  Lowest Prices &amp; Value Picks
                </h2>
                <p className="text-xs text-slate-500">Top savings off MRP across authentic medicines</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
              {lowestPriceDeals.map((p) => renderProductCard(p, true))}
            </div>
          </section>

          {/* Section 5: Complete Store Catalogue */}
          <section id="catalogue" className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                  All Medicines &amp; Healthcare
                </h2>
                <p className="text-xs text-slate-500">{products.length} verified formulations in stock</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
              {products.slice(0, visibleAllCount).map((p) => renderProductCard(p))}
            </div>
            {products.length > visibleAllCount && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleAllCount((c) => c + 30)}
                  className="rounded-2xl border border-slate-300/80 bg-white/90 px-6 py-2.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-white transition"
                >
                  Load More Products ({products.length - visibleAllCount} remaining)
                </button>
              </div>
            )}
          </section>

          {/* Section 6: Service Assurance & Dispatch Hub Near You */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <div className="glass-dark rounded-3xl p-5 text-white space-y-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <h3 className="text-sm font-semibold">100% Genuine FEFO Medicines</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Every strip and bottle is batch-tracked with registered pharmacist oversight before dispatch.
              </p>
            </div>
            <div className="glass-dark rounded-3xl p-5 text-white space-y-2">
              <Truck className="h-5 w-5 text-sky-400" />
              <h3 className="text-sm font-semibold">Free Delivery Above ₹149</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Fast same-day doorstep delivery across Serampore, Rishra, Konnagar, Uttarpara &amp; 17 Hooghly PIN codes.
              </p>
            </div>
            <div className="glass-panel rounded-3xl p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">Dispatch Hub Near You</span>
                <MapPin className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="text-xs font-semibold text-slate-800">
                SubhOne Pharmacy • {city}, {district}
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {pinStatus || `Delivering to PIN ${pinCode}. Free delivery on orders above ₹149.`}
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void detectGpsLocation()}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                >
                  <LocateFixed className="h-3 w-3" /> Detect GPS
                </button>
                <button
                  type="button"
                  onClick={() => void verifyPin(pinCode)}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 transition"
                >
                  Verify {pinCode}
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Frosted Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white/95 backdrop-blur-2xl border-l border-white/80 h-full overflow-y-auto p-4 sm:p-6 shadow-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-4 mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Retail Cart</h2>
                  <p className="text-[11px] text-slate-500">Review items and delivery preferences</p>
                </div>
                <button
                  onClick={closeCart}
                  className="rounded-full p-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  ✕
                </button>
              </div>

              {!cart || cart.items.length === 0 ? (
                <div className="py-14 text-center space-y-2">
                  <PackageCheck className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="text-sm font-medium text-slate-600">Your cart is currently empty</p>
                  <p className="text-xs text-slate-400">Add medicines or healthcare items to unlock free delivery above ₹149.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Free Delivery Progress Bar */}
                  {(() => {
                    const sub = Number(cart.summary.subtotal ?? 0);
                    const unlocked = sub > 149;
                    const progress = Math.min(100, Math.round((sub / 150) * 100));
                    const remaining = Math.max(0, Math.ceil(150 - sub));
                    return (
                      <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/75 p-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800">
                          <span className="inline-flex items-center gap-1">
                            <Truck className="h-3.5 w-3.5" />
                            {unlocked
                              ? '✓ Unlocked FREE same-day delivery!'
                              : `Add ₹${remaining} more for FREE delivery`}
                          </span>
                          <span>{unlocked ? 'FREE' : `${progress}%`}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/70">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                  {cart.items.map((item: any) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-white/75 p-3 sm:p-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          ₹{item.unitRate} × {item.quantity} · GST {item.gstRate}% (₹
                          {Number(
                            item.taxAmount ?? (item.unitRate * item.quantity * item.gstRate) / 100
                          ).toFixed(2)}
                          )
                        </p>
                        {item.prescriptionRequired && (
                          <span className="text-[10px] font-medium text-amber-700">Prescription Required</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateQty(item.productId, item.quantity - 1)}
                          className="rounded-lg border border-slate-200 bg-white p-1 hover:bg-slate-50"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="text-xs font-semibold w-5 text-center">{item.quantity}</span>
                        <button
                          onClick={() => updateQty(item.productId, item.quantity + 1)}
                          className="rounded-lg border border-slate-200 bg-white p-1 hover:bg-slate-50"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="flex gap-2 pt-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Promo code"
                      className="flex-1 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      onClick={applyCoupon}
                      className="flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
                    >
                      <Tag className="h-3 w-3" /> Apply
                    </button>
                  </div>

                  {cart.summary.prescriptionRequired && (
                    <div className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-3.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                        <ShieldAlert className="h-4 w-4" />
                        Prescription Verification Required
                      </div>
                      <input
                        type="text"
                        value={rxDoctor}
                        onChange={(e) => setRxDoctor(e.target.value)}
                        placeholder="Prescribing Doctor Name (e.g. Dr. Ananya Sen)"
                        className="w-full rounded-xl border border-amber-200 bg-white/90 px-3 py-1.5 text-xs focus:outline-none"
                      />
                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-amber-300 bg-white/90 px-3 py-2 text-xs text-amber-900 hover:bg-white transition">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Upload className="h-3.5 w-3.5 shrink-0" />
                          {rxFileName || 'Upload Prescription Photo / PDF'}
                        </span>
                        <span className="shrink-0 rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-semibold">
                          Browse
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              setRxFileName(f.name);
                              setRxFileUrl(`uploaded://${f.name}`);
                            }
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={uploadPrescription}
                        className="w-full rounded-xl bg-amber-700 py-2 text-xs font-semibold text-white hover:bg-amber-800 transition"
                      >
                        {rxId ? '✓ Prescription Attached' : 'Attach Prescription'}
                      </button>
                    </div>
                  )}

                  <div className="space-y-2 pt-3 border-t border-slate-200/70">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-700">Delivery Details</p>
                      <button
                        type="button"
                        onClick={() => {
                          void detectGpsLocation();
                        }}
                        disabled={locatingGps}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/80 bg-emerald-50/80 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100/80 disabled:opacity-50 transition"
                      >
                        <LocateFixed className="h-3 w-3" />
                        {locatingGps ? 'Detecting...' : 'Use GPS'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none"
                      placeholder="Street Address"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none"
                        placeholder="City"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={pinCode}
                          onChange={(e) => setPinCode(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none"
                          placeholder="PIN Code"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void verifyPin(pinCode);
                          }}
                          className="shrink-0 rounded-xl border border-slate-200 bg-white/80 px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                    {pinStatus && (
                      <p
                        className={`text-[11px] leading-relaxed font-medium ${
                          pinServiceable ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {pinStatus}
                      </p>
                    )}
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(
                        [
                          { id: 'UPI', label: 'UPI / GPay', icon: Smartphone },
                          { id: 'CARD', label: 'Card', icon: CreditCard },
                          { id: 'COD', label: 'Cash (COD)', icon: Banknote },
                        ] as const
                      ).map((pm) => {
                        const Icon = pm.icon;
                        const active = paymentMethod === pm.id;
                        return (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setPaymentMethod(pm.id)}
                            className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-semibold transition ${
                              active
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white/80 text-slate-600 hover:bg-white'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{pm.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {cart && cart.items.length > 0 && (
              <div className="border-t border-slate-200/70 pt-4 mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span>₹{Number(cart.summary.subtotal).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-₹{Number(cart.summary.discountTotal).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600 font-medium">
                  <span>GST (Total)</span>
                  <span>₹{Number(cart.summary.taxTotal).toFixed(2)}</span>
                </div>
                {(() => {
                  const gstBreakdown: GstBreakdownItem[] =
                    cart.summary.gstBreakdown ?? getCartGstBreakdown(cart.items);
                  if (gstBreakdown.length === 0) return null;
                  return (
                    <div className="rounded-xl border border-slate-200/60 bg-slate-50/80 px-2.5 py-1.5 space-y-1 text-[11px] text-slate-500">
                      {gstBreakdown.map((slab) => (
                        <div key={slab.gstRate} className="flex justify-between">
                          <span>
                            GST {slab.gstRate}% (on ₹{slab.taxableAmount.toFixed(2)})
                          </span>
                          <span>₹{slab.taxAmount.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
                <div className="flex justify-between text-slate-500">
                  <span>Delivery</span>
                  {Number(cart.summary.deliveryCharge) === 0 ? (
                    <span className="font-semibold text-emerald-700">
                      <span className="mr-1.5 text-slate-400 line-through font-normal">₹30.00</span>
                      FREE
                    </span>
                  ) : (
                    <span>₹{Number(cart.summary.deliveryCharge).toFixed(2)}</span>
                  )}
                </div>
                <div className="flex justify-between text-base font-semibold text-slate-900 pt-1.5">
                  <span>Order Total</span><span>₹{Number(cart.summary.grandTotal).toFixed(2)}</span>
                </div>
                {user ? (
                  <button
                    onClick={placeOrder}
                    className="mt-3 w-full rounded-2xl bg-slate-900 py-3 text-xs font-semibold text-white hover:bg-slate-800 transition"
                  >
                    Confirm &amp; Place Order
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      closeCart();
                      openAuthModal();
                    }}
                    className="mt-3 w-full rounded-2xl bg-slate-900 py-3 text-xs font-semibold text-white hover:bg-slate-800 transition"
                  >
                    Sign In to Place Order
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Storefront Footer */}
      <footer className="glass-panel rounded-3xl p-5 mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500">
        <div>
          <p className="font-semibold text-slate-900">SubhOne — Health &amp; Medicine</p>
          <p className="mt-0.5">
            Licensed Retail &amp; Wholesale Pharmacy • Serampore, Hooghly • Dispatch 8:00 AM – 10:00 PM
          </p>
        </div>
        <div className="flex flex-wrap gap-3 font-medium text-slate-700">
          <a href="/orders" className="hover:text-emerald-700">My Orders &amp; Invoices</a>
          <a href="/account" className="hover:text-emerald-700">My Account</a>
          <a href="/wholesale" className="hover:text-emerald-700">Wholesale Portal</a>
        </div>
      </footer>

      {/* Mobile Sticky Cart Bar */}
      {cart && cart.items.length > 0 && !cartOpen && !selectedProduct && (
        <div className="sm:hidden fixed inset-x-3 bottom-3 z-30">
          <button
            type="button"
            onClick={openCart}
            className="flex w-full items-center justify-between rounded-2xl bg-slate-900/95 backdrop-blur-xl px-4 py-3 text-white shadow-xl border border-white/15"
          >
            <div className="flex items-center gap-2.5 text-left">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                {cart.items.reduce((sum: number, i: any) => sum + Number(i.quantity || 0), 0)}
              </div>
              <div>
                <div className="text-xs font-semibold">
                  ₹{Number(cart.summary?.grandTotal ?? 0).toFixed(0)} Total
                </div>
                <div className="text-[10px] text-slate-300">
                  {Number(cart.summary?.deliveryCharge ?? 0) === 0
                    ? 'FREE delivery unlocked'
                    : 'Tap to review & checkout'}
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950">
              View Cart <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* Medicine Quick-View Modal */}
      {selectedProduct && (() => {
        const p = selectedProduct;
        const disc = Math.round(((p.mrp - p.retailPrice) / p.mrp) * 100);
        const qtyInCart = getCartQty(p.id);
        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 backdrop-blur-sm p-2 sm:p-4">
            <div className="glass-modal relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl p-4 sm:p-6 space-y-4">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close medicine details"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex flex-col sm:flex-row gap-4">
                <div className="h-36 w-full sm:w-36 shrink-0 rounded-2xl border border-slate-100 bg-white p-2">
                  <ProductThumbnail src={p.imageUrl} alt={p.name} className="h-full w-full border-0" />
                </div>
                <div className="space-y-1.5 pr-4">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                      {p.category}
                    </span>
                    {p.prescriptionRequired && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        Rx {p.scheduleCategory || 'Required'}
                      </span>
                    )}
                    {p.coldChain && (
                      <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-semibold text-sky-800">
                        Cold Chain 2–8°C
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 leading-snug">{p.name}</h2>
                  <p className="text-xs font-medium text-emerald-700">{p.composition}</p>
                  <p className="text-[11px] text-slate-500">
                    {p.manufacturer} • {p.packSize}
                  </p>
                </div>
              </div>

              {p.description && (
                <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>
              )}

              <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200/70 bg-slate-50/80 p-3 text-[11px]">
                <div>
                  <span className="text-slate-400">Storage</span>
                  <p className="font-medium text-slate-700">{p.storageConditions || 'Store in a cool, dry place'}</p>
                </div>
                <div>
                  <span className="text-slate-400">Tax &amp; HSN</span>
                  <p className="font-medium text-slate-700">
                    GST {p.gstRate ?? 12}% {p.hsnCode ? `• HSN ${p.hsnCode}` : ''}
                  </p>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400">Return Policy</span>
                  <p className="font-medium text-slate-700">{p.returnPolicy || '7 days returnable if unopened'}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-bold text-slate-900">₹{p.retailPrice.toFixed(2)}</span>
                    {p.mrp > p.retailPrice && (
                      <span className="text-xs text-slate-400 line-through">₹{p.mrp.toFixed(2)}</span>
                    )}
                    {disc > 0 && (
                      <span className="text-xs font-semibold text-emerald-700">Save {disc}%</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">Inclusive of authentic FEFO batch verification</p>
                </div>

                {p.inStock ? (
                  qtyInCart > 0 ? (
                    <div className="flex items-center gap-2 rounded-2xl bg-emerald-600 px-3 py-2 text-white">
                      <button type="button" onClick={() => updateQty(p.id, qtyInCart - 1)}>
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-[1.5rem] text-center text-sm font-semibold">{qtyInCart}</span>
                      <button type="button" onClick={() => updateQty(p.id, qtyInCart + 1)}>
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addToCart(p.id)}
                      className="rounded-2xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
                    >
                      Add to Cart
                    </button>
                  )
                ) : (
                  <span className="rounded-2xl bg-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
                    Out of Stock
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
