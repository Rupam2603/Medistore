'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { Bike, ClipboardList, FileText, MapPin, Phone, Receipt, XCircle } from 'lucide-react';
import { LiveDeliveryTracker } from '@/components/LiveDeliveryTracker';

export default function OrdersPage() {
  const { user, openAuthModal } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [expandedTracks, setExpandedTracks] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');

  const loadOrders = async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ orders: any[] }>('/orders');
      setOrders(data.orders);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadOrders();
    if (!user) return;
    const timer = setInterval(loadOrders, 10000);
    return () => clearInterval(timer);
  }, [user]);

  const cancelOrder = async (orderId: string) => {
    try {
      await apiFetch(`/orders/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by customer' }),
      });
      loadOrders();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const viewInvoice = async (orderId: string) => {
    try {
      const data = await apiFetch<{ invoice: any }>(`/invoices/${orderId}`);
      setSelectedInvoice(data.invoice);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="glass-panel rounded-3xl p-8 text-center space-y-3">
          <ClipboardList className="mx-auto h-10 w-10 text-slate-700" />
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Orders &amp; Tax Invoices</h1>
          <p className="text-sm text-slate-500">
            Sign in to view order history, prescription verification status, delivery codes, and GST invoices.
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

  return (
    <div className="mx-auto max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
      <div className="mb-5 sm:mb-6">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">Orders &amp; Tax Invoices</h1>
        <p className="text-xs text-slate-500 mt-1">Track fulfillment milestones, batch allocations, and GST billing records.</p>
      </div>

      {error && (
        <div className="mb-4 rounded-2xl border border-red-200/80 bg-red-50/80 backdrop-blur p-3.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {orders.length === 0 ? (
          <div className="glass-panel rounded-3xl p-10 text-center text-sm text-slate-500">
            No orders have been placed on this account yet.
          </div>
        ) : (
          orders.map((o) => (
            <div key={o.id} className="glass-panel rounded-3xl p-4 sm:p-6">
              <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5 sm:gap-3 border-b border-slate-200/60 pb-3.5 sm:pb-4 mb-3.5 sm:mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{o.orderNumber}</span>
                    <span className="rounded-full bg-slate-100/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                      {o.storefront}
                    </span>
                    <span className="rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                      {o.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5">
                    {new Date(o.createdAt).toLocaleString()} • {o.paymentMethod} ({o.paymentStatus})
                    {o.deliveryOtp ? ` • Delivery OTP: ${o.deliveryOtp}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold text-slate-900">₹{o.grandTotal}</div>
                  {o.prescriptionStatus !== 'NOT_REQUIRED' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                      <FileText className="h-3 w-3" /> Rx: {o.prescriptionStatus}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-600 mb-4">
                {o.items.map((item: any) => (
                  <div key={item.id} className="flex items-start justify-between gap-3">
                    <span className="min-w-0 flex-1">
                      {item.product.name} × {item.quantity}
                      {item.batch && <span className="text-slate-400 ml-2">Batch {item.batch.batchNumber}</span>}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-900">₹{item.lineTotal}</span>
                  </div>
                ))}
              </div>

              {(o.status === 'OUT_FOR_DELIVERY' || o.deliveryStatus === 'OUT_FOR_DELIVERY') ? (
                <div className="mb-4">
                  <LiveDeliveryTracker orderId={o.id} />
                </div>
              ) : (o.rider || o.status === 'DISPATCHED') ? (
                <div className="mb-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/80 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2 text-sky-900">
                      <Bike className="h-4 w-4 text-sky-700" />
                      <span>
                        <strong>{o.rider?.name || 'Delivery Partner Assigned'}</strong>
                        {o.rider?.mobile ? ` • +91 ${o.rider.mobile}` : ''}
                        <span className="ml-1.5 text-sky-700">
                          (Dispatched — live route activates once Out for Delivery)
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {o.rider?.mobile && (
                        <a
                          href={`tel:+91${o.rider.mobile}`}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 transition"
                        >
                          <Phone className="h-3 w-3" /> Call
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTracks((prev) => ({ ...prev, [o.id]: !prev[o.id] }))
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 transition"
                      >
                        <MapPin className="h-3 w-3" />
                        {expandedTracks[o.id] ? 'Hide Live Map' : 'Track Location'}
                      </button>
                    </div>
                  </div>
                  {expandedTracks[o.id] && <LiveDeliveryTracker orderId={o.id} />}
                </div>
              ) : !['DELIVERED', 'CANCELLED'].includes(o.status) ? (
                <div className="mb-4 flex items-center gap-2 rounded-2xl border border-slate-200/70 bg-slate-50/75 px-3.5 py-2 text-[11px] text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-500" />
                  Live delivery partner GPS tracking appears here as soon as a courier is assigned &amp; out for delivery.
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 pt-1">
                {o.invoice && (
                  <button
                    onClick={() => viewInvoice(o.id)}
                    className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition"
                  >
                    <Receipt className="h-3.5 w-3.5" /> View Tax Invoice ({o.invoice.invoiceNumber})
                  </button>
                )}
                {!['PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(o.status) && (
                  <button
                    onClick={() => cancelOrder(o.id)}
                    className="flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50/80 px-3.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 transition"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Cancel Order
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/35 backdrop-blur-sm p-2 sm:p-4">
          <div className="glass-modal w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200/70 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">GST Tax Invoice</h2>
                <p className="text-xs text-slate-500">{selectedInvoice.invoiceNumber} • {selectedInvoice.invoiceType}</p>
              </div>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="rounded-full p-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="text-xs space-y-1.5 text-slate-600">
              <div><strong className="text-slate-900">Supplier:</strong> SubhOne Healthcare (West Bengal)</div>
              <div><strong className="text-slate-900">Place of Supply:</strong> {selectedInvoice.placeOfSupply}</div>
              {selectedInvoice.customerGstin && (
                <div><strong className="text-slate-900">Buyer GSTIN:</strong> {selectedInvoice.customerGstin}</div>
              )}
            </div>
            <div className="border-t border-b border-slate-200/70 py-3 space-y-1.5 text-xs text-slate-600">
              <div className="flex justify-between"><span>Taxable Value</span><span>₹{selectedInvoice.subtotal}</span></div>
              <div className="flex justify-between"><span>CGST</span><span>₹{selectedInvoice.cgst}</span></div>
              <div className="flex justify-between"><span>SGST</span><span>₹{selectedInvoice.sgst}</span></div>
              <div className="flex justify-between"><span>IGST</span><span>₹{selectedInvoice.igst}</span></div>
              <div className="flex justify-between text-base font-semibold text-slate-900 pt-2">
                <span>Invoice Total</span><span>₹{selectedInvoice.totalAmount}</span>
              </div>
            </div>
            <button
              onClick={() => window.print()}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              Print or Save PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
