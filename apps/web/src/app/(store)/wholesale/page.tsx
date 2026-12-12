'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getCartGstBreakdown, GstBreakdownItem } from '@/lib/gst';
import { isWholesaleCustomerRole, useAuth } from '@/context/AuthContext';
import { ProductThumbnail } from '@/components/ProductThumbnail';
import { Building2, ShieldCheck, AlertTriangle, PackagePlus, CreditCard, CheckCircle2 } from 'lucide-react';

export default function WholesalePortalPage() {
  const router = useRouter();
  const { user, loading, openAuthModal, refreshUser } = useAuth();
  const [buyer, setBuyer] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState<'CREDIT_ACCOUNT' | 'NEFT' | 'UPI'>('CREDIT_ACCOUNT');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [regForm, setRegForm] = useState({
    businessName: '',
    ownerName: '',
    gstin: '',
    drugLicenceNumber: '',
    businessAddress: '',
    pinCode: '712201',
    deliveryArea: 'Hooghly',
    customerCategory: 'CHEMIST',
  });

  const loadData = async () => {
    if (!user) return;
    try {
      const [bRes, pRes, cRes] = await Promise.all([
        apiFetch<{ wholesaleBuyer: any }>('/wholesale/me').catch(() => ({ wholesaleBuyer: null })),
        apiFetch<{ products: any[] }>('/catalogue/products?storefront=WHOLESALE&limit=100'),
        apiFetch<{ cart: any }>('/cart?storefront=WHOLESALE').catch(() => ({ cart: null })),
      ]);
      setBuyer(bRes.wholesaleBuyer);
      setProducts(pRes.products);
      setCart(cRes.cart);
    } catch (err: any) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (!loading && user && !isWholesaleCustomerRole(user.role)) {
      router.replace('/');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (user && isWholesaleCustomerRole(user.role)) {
      loadData();
    }
  }, [user]);

  useEffect(() => {
    if (!user || !isWholesaleCustomerRole(user.role)) return;
    let lastVersion = '';
    const checkSync = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await apiFetch<{ version: string }>('/catalogue/version');
        if (res.version && lastVersion && lastVersion !== res.version) {
          loadData();
        }
        if (res.version) lastVersion = res.version;
      } catch {}
    };
    void checkSync();
    const timer = setInterval(checkSync, 10000);
    window.addEventListener('focus', checkSync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', checkSync);
    };
  }, [user]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/wholesale/register', {
        method: 'POST',
        body: JSON.stringify(regForm),
      });
      setMessage('Business registration submitted for regulatory verification.');
      await refreshUser();
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const addBulkItem = async (productId: string) => {
    const qty = qtyMap[productId] || 10;
    setError('');
    try {
      const res = await apiFetch<{ cart: any }>('/cart/items', {
        method: 'POST',
        body: JSON.stringify({ productId, quantity: qty, storefront: 'WHOLESALE' }),
      });
      setCart(res.cart);
      setMessage(`Added ${qty} units to trade order`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const placeWholesaleOrder = async () => {
    if (!user) {
      setError('Please sign in to place a trade order.');
      openAuthModal();
      return;
    }
    setError('');
    try {
      const res = await apiFetch<{ order: any }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          storefront: 'WHOLESALE',
          paymentMethod,
          deliveryAddress: {
            line1: buyer.businessAddress,
            city: buyer.deliveryArea,
            district: buyer.deliveryArea,
            state: 'West Bengal',
            pinCode: buyer.pinCode,
          },
        }),
      });
      setMessage(`Trade order ${res.order.orderNumber} confirmed • Total ₹${res.order.grandTotal}`);
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!loading && user && !isWholesaleCustomerRole(user.role)) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-slate-500">
        Redirecting to Retail Store...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="glass-panel rounded-3xl p-8 text-center space-y-4">
          <Building2 className="mx-auto h-10 w-10 text-slate-800" />
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">SubhOne Trade Portal</h1>
          <p className="text-sm text-slate-500">
            Access contract PTR pricing, trade schemes, and GST tax invoicing with an authorized wholesale account.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={openAuthModal}
              className="rounded-full bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              Sign In
            </button>
            <Link
              href="/"
              className="rounded-full border border-slate-200 bg-white/80 px-5 py-2 text-xs font-semibold text-slate-700 hover:bg-white transition"
            >
              Return to Store
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      <section className="glass-panel rounded-3xl p-4 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div>
            <span className="inline-flex items-center rounded-full border border-indigo-200/80 bg-indigo-50/80 px-3 py-1 text-[11px] font-semibold tracking-wide text-indigo-800">
              Licensed B2B Pharmaceutical Distribution
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Wholesale Trade Catalogue
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
              Customer-specific PTR rates, promotional scheme quantities, credit limit tracking, and GST tax invoicing.
            </p>
          </div>
          {buyer && (
            <div className="rounded-2xl border border-slate-200/70 bg-white/75 p-4 text-xs space-y-1.5 w-full md:w-auto md:min-w-[260px]">
              <div className="font-semibold text-sm text-slate-900">{buyer.businessName}</div>
              <div className="text-slate-500">GSTIN: {buyer.gstin} • DL: {buyer.drugLicenceNumber}</div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-500">Compliance Status</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                    buyer.kycStatus === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {buyer.kycStatus}
                </span>
              </div>
              {buyer.kycStatus === 'APPROVED' && (
                <div className="pt-1.5 border-t border-slate-200/60 flex justify-between">
                  <span className="text-slate-500">Available Credit</span>
                  <span className="font-semibold text-slate-900">
                    ₹{(buyer.creditLimit - buyer.outstandingBalance).toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200/80 bg-red-50/85 backdrop-blur p-3.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/85 backdrop-blur p-3.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {message}
        </div>
      )}

      {!buyer ? (
        <form onSubmit={handleRegister} className="glass-panel max-w-2xl mx-auto rounded-3xl p-6 sm:p-8 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Business &amp; Licensing Registration</h2>
            <p className="text-xs text-slate-500 mt-0.5">Submit your GSTIN and Drug Licence details to unlock trade rates.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="Registered Business Name" value={regForm.businessName} onChange={(e) => setRegForm({ ...regForm, businessName: e.target.value })} className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none" />
            <input required placeholder="Proprietor / Director Name" value={regForm.ownerName} onChange={(e) => setRegForm({ ...regForm, ownerName: e.target.value })} className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none" />
            <input required placeholder="15-Digit GSTIN" value={regForm.gstin} onChange={(e) => setRegForm({ ...regForm, gstin: e.target.value })} className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none" />
            <input required placeholder="Drug Licence Number (20B / 21B)" value={regForm.drugLicenceNumber} onChange={(e) => setRegForm({ ...regForm, drugLicenceNumber: e.target.value })} className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none" />
            <input required placeholder="Registered Business Address" value={regForm.businessAddress} onChange={(e) => setRegForm({ ...regForm, businessAddress: e.target.value })} className="sm:col-span-2 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none" />
            <input required placeholder="PIN Code" value={regForm.pinCode} onChange={(e) => setRegForm({ ...regForm, pinCode: e.target.value })} className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none" />
            <input required placeholder="Delivery District" value={regForm.deliveryArea} onChange={(e) => setRegForm({ ...regForm, deliveryArea: e.target.value })} className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none" />
          </div>
          <button type="submit" className="w-full rounded-2xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition">
            Submit Verification Application
          </button>
        </form>
      ) : buyer.kycStatus !== 'APPROVED' ? (
        <div className="glass-panel rounded-3xl p-8 text-center space-y-2">
          <AlertTriangle className="mx-auto h-9 w-9 text-amber-600" />
          <h2 className="text-lg font-semibold text-slate-900">Verification Status: {buyer.kycStatus}</h2>
          <p className="text-sm text-slate-500 max-w-xl mx-auto">
            Wholesale PTR rates, custom price lists, and real-time stock quantities become available once your Drug Licence and GSTIN are approved.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-panel rounded-3xl overflow-hidden">
            <div className="border-b border-slate-200/60 px-5 py-3.5 flex items-center justify-between bg-white/50">
              <h2 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" /> Approved Trade Catalogue
              </h2>
              <span className="text-xs text-slate-500">{products.length} SKUs</span>
            </div>
            <div className="md:hidden divide-y divide-slate-200/50">
              {products.map((p) => (
                <div key={p.id} className="p-3.5 space-y-3">
                  <div className="flex items-start gap-3">
                    <ProductThumbnail src={p.imageUrl} alt={p.name} className="h-12 w-12 shrink-0 p-1" />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-xs text-slate-900">{p.name}</div>
                      <div className="text-[11px] text-slate-500">{p.genericName} • {p.packSize}</div>
                      {p.schemeBuyQty && (
                        <span className="inline-block mt-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Offer: Buy {p.schemeBuyQty} Get {p.schemeFreeQty} Free
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-50/90 p-2 text-[11px]">
                    <div><span className="text-slate-400 block">MRP</span>₹{p.mrp}</div>
                    <div><span className="text-slate-400 block">PTR</span>₹{p.ptrRate}</div>
                    <div><span className="text-slate-400 block">Trade</span><span className="font-semibold text-slate-900">₹{p.wholesalePrice}</span></div>
                    <div><span className="text-slate-400 block">Stock</span><span className="font-semibold text-emerald-700">{p.availableStock}</span></div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={qtyMap[p.id] ?? 10}
                      onChange={(e) => setQtyMap({ ...qtyMap, [p.id]: Number(e.target.value) })}
                      className="w-20 rounded-xl border border-slate-200 bg-white/90 px-2.5 py-2 text-xs focus:outline-none"
                    />
                    <button
                      onClick={() => addBulkItem(p.id)}
                      className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 flex items-center justify-center gap-1.5 transition"
                    >
                      <PackagePlus className="h-3.5 w-3.5" /> Add to Order
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/40 text-slate-500 border-b border-slate-200/60">
                  <tr>
                    <th className="px-4 py-3 font-medium">Product</th>
                    <th className="px-3 py-3 font-medium">MRP</th>
                    <th className="px-3 py-3 font-medium">PTR</th>
                    <th className="px-3 py-3 font-medium">Trade Rate</th>
                    <th className="px-3 py-3 font-medium">Available</th>
                    <th className="px-3 py-3 font-medium">Quantity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-white/60 transition">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <ProductThumbnail src={p.imageUrl} alt={p.name} className="h-12 w-12 shrink-0 p-1" />
                          <div>
                            <div className="font-semibold text-slate-900">{p.name}</div>
                            <div className="text-[11px] text-slate-500">{p.genericName} • {p.packSize}</div>
                            {p.schemeBuyQty && (
                              <span className="inline-block mt-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                Offer: Buy {p.schemeBuyQty} Get {p.schemeFreeQty} Free
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-slate-500">₹{p.mrp}</td>
                      <td className="px-3 py-3.5 font-medium text-slate-700">₹{p.ptrRate}</td>
                      <td className="px-3 py-3.5 font-semibold text-slate-900">₹{p.wholesalePrice}</td>
                      <td className="px-3 py-3.5 text-emerald-700 font-semibold">{p.availableStock}</td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            value={qtyMap[p.id] ?? 10}
                            onChange={(e) => setQtyMap({ ...qtyMap, [p.id]: Number(e.target.value) })}
                            className="w-16 rounded-xl border border-slate-200 bg-white/80 px-2 py-1.5 text-xs focus:outline-none"
                          />
                          <button
                            onClick={() => addBulkItem(p.id)}
                            className="rounded-xl bg-slate-900 px-3 py-1.5 text-white font-semibold hover:bg-slate-800 flex items-center gap-1 transition"
                          >
                            <PackagePlus className="h-3.5 w-3.5" /> Add
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="glass-panel rounded-3xl p-5 h-fit space-y-4">
            <h2 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-slate-700" /> Trade Order Summary
            </h2>
            {!cart || cart.items.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">Select SKUs from the catalogue to build a B2B order.</p>
            ) : (
              <>
                <div className="space-y-2.5 max-h-64 overflow-y-auto">
                  {cart.items.map((item: any) => (
                    <div key={item.id} className="flex justify-between text-xs border-b border-slate-200/60 pb-2.5">
                      <div>
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        <div className="text-slate-500">
                          {item.quantity} × ₹{item.unitRate} {item.freeQty > 0 ? `+ ${item.freeQty} Free` : ''}
                          {' · '}GST {item.gstRate}% (₹{Number(item.taxAmount ?? 0).toFixed(2)})
                        </div>
                      </div>
                      <div className="font-semibold text-slate-900">₹{item.lineTotal}</div>
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5 text-xs pt-2 border-t border-slate-200/60">
                  <div className="flex justify-between text-slate-500">
                    <span>Subtotal</span>
                    <span>₹{Number(cart.summary.subtotal).toFixed(2)}</span>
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
                  <div className="flex justify-between text-base font-semibold text-slate-900 pt-1">
                    <span>Order Total</span><span>₹{Number(cart.summary.grandTotal).toFixed(2)}</span>
                  </div>
                </div>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs focus:outline-none"
                >
                  <option value="CREDIT_ACCOUNT">Trade Credit ({buyer.creditDays} Days)</option>
                  <option value="NEFT">NEFT / RTGS / IMPS</option>
                  <option value="UPI">Business UPI</option>
                </select>
                <button
                  onClick={placeWholesaleOrder}
                  className="w-full rounded-2xl bg-slate-900 py-3 text-xs font-semibold text-white hover:bg-slate-800 transition"
                >
                  Submit Wholesale Order
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
