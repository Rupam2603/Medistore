'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Bike, Phone, MapPin, Navigation, RefreshCw, Plus, Minus, ExternalLink, Clock, LocateFixed } from 'lucide-react';

export interface TrackingSnapshot {
  orderId: string;
  orderNumber: string;
  storefront: string;
  status: string;
  deliveryStatus: string;
  deliveryOtp?: string | null;
  rider: {
    id: string;
    name: string;
    mobile: string;
    vehicleType?: string | null;
    vehicleNumber?: string | null;
  } | null;
  riderLocation: {
    lat: number;
    lng: number;
    heading?: number | null;
    updatedAt?: string | null;
  };
  destination: {
    lat: number;
    lng: number;
    addressSummary?: string | null;
  };
  distanceKm: number;
  etaMinutes: number;
}

function projectToTileUnits(lat: number, lng: number, zoom: number) {
  const sin = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.min(Math.max(sin, -0.9999), 0.9999);
  const n = Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * n;
  const y = (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) * n;
  return { x, y };
}

function tileUnitsToLatLng(tileX: number, tileY: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const lng = (tileX / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * tileY) / n)));
  const lat = (latRad * 180) / Math.PI;
  return {
    lat: Math.min(85, Math.max(-85, lat)),
    lng: ((lng + 540) % 360) - 180,
  };
}

export function LiveDeliveryTracker({
  orderId,
  compact = false,
}: {
  orderId: string;
  compact?: boolean;
}) {
  const [tracking, setTracking] = useState<TrackingSnapshot | null>(null);
  const [zoom, setZoom] = useState(14);
  const [viewCenter, setViewCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; startCenter: { lat: number; lng: number } } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 560, height: compact ? 190 : 230 });

  const fetchTrack = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await apiFetch<TrackingSnapshot>(`/delivery/${orderId}/track`);
      setTracking(res);
    } catch {
    } finally {
      if (manual) setRefreshing(false);
    }
  };

  useEffect(() => {
    void fetchTrack();
    const timer = setInterval(() => {
      void fetchTrack();
    }, 6000);
    return () => clearInterval(timer);
  }, [orderId]);

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
        }
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [tracking]);

  const mapGeometry = useMemo(() => {
    if (!tracking) return null;
    const { riderLocation, destination } = tracking;
    const defaultLat = (riderLocation.lat + destination.lat) / 2;
    const defaultLng = (riderLocation.lng + destination.lng) / 2;
    const centerLat = viewCenter?.lat ?? defaultLat;
    const centerLng = viewCenter?.lng ?? defaultLng;
    const centerProj = projectToTileUnits(centerLat, centerLng, zoom);
    const riderProj = projectToTileUnits(riderLocation.lat, riderLocation.lng, zoom);
    const destProj = projectToTileUnits(destination.lat, destination.lng, zoom);

    const tileSize = 256;
    const maxTile = Math.pow(2, zoom);
    const centerTileX = Math.floor(centerProj.x);
    const centerTileY = Math.floor(centerProj.y);

    const toPx = (proj: { x: number; y: number }) => ({
      x: (proj.x - centerProj.x) * tileSize + size.width / 2,
      y: (proj.y - centerProj.y) * tileSize + size.height / 2,
    });

    const tiles: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let dx = -3; dx <= 3; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const tx = ((centerTileX + dx) % maxTile + maxTile) % maxTile;
        const ty = centerTileY + dy;
        if (ty < 0 || ty >= maxTile) continue;
        tiles.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`,
          left: (centerTileX + dx - centerProj.x) * tileSize + size.width / 2,
          top: (ty - centerProj.y) * tileSize + size.height / 2,
        });
      }
    }

    return {
      tiles,
      riderPx: toPx(riderProj),
      destPx: toPx(destProj),
      tileSize,
      activeCenter: { lat: centerLat, lng: centerLng },
    };
  }, [tracking, viewCenter, zoom, size.width, size.height]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    if (!mapGeometry) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startCenter: mapGeometry.activeCenter,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag) return;
    const dxPx = e.clientX - drag.x;
    const dyPx = e.clientY - drag.y;
    const startProj = projectToTileUnits(drag.startCenter.lat, drag.startCenter.lng, zoom);
    const nextTileX = startProj.x - dxPx / 256;
    const nextTileY = startProj.y - dyPx / 256;
    setViewCenter(tileUnitsToLatLng(nextTileX, nextTileY, zoom));
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      dragStartRef.current = null;
      setDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  if (!tracking) {
    return (
      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 text-xs text-emerald-800">
        Connecting to delivery partner GPS...
      </div>
    );
  }

  const riderPhone = tracking.rider?.mobile || '';
  const isOutForDelivery =
    tracking.status === 'OUT_FOR_DELIVERY' || tracking.deliveryStatus === 'OUT_FOR_DELIVERY';
  const mapsHref = `https://www.google.com/maps/dir/?api=1&origin=${tracking.riderLocation.lat},${tracking.riderLocation.lng}&destination=${tracking.destination.lat},${tracking.destination.lng}`;

  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/85 via-white/90 to-sky-50/80 p-3.5 sm:p-4 space-y-3 shadow-sm">
      {/* Live Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            {isOutForDelivery && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                isOutForDelivery ? 'bg-emerald-600' : 'bg-sky-600'
              }`}
            />
          </span>
          <span
            className={`text-xs font-bold uppercase tracking-wide ${
              isOutForDelivery ? 'text-emerald-800' : 'text-sky-800'
            }`}
          >
            {isOutForDelivery ? 'Out for Delivery • Live Tracking' : 'Courier Assigned • Dispatch Hub'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
            <Clock className="h-3 w-3" /> ~{tracking.etaMinutes} mins ({tracking.distanceKm} km)
          </span>
        </div>

        <div className="flex items-center gap-2">
          {tracking.deliveryOtp && (
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
              OTP: {tracking.deliveryOtp}
            </span>
          )}
          <button
            type="button"
            onClick={() => void fetchTrack(true)}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Small Interactive Street Map (drag/pan & zoomable) */}
      <div
        ref={mapContainerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`relative w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-100 select-none touch-none ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        } ${compact ? 'h-48' : 'h-56'}`}
      >
        {mapGeometry &&
          mapGeometry.tiles.map((t) => (
            <img
              key={t.key}
              src={t.url}
              alt=""
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{
                width: `${mapGeometry.tileSize}px`,
                height: `${mapGeometry.tileSize}px`,
                left: `${t.left}px`,
                top: `${t.top}px`,
              }}
            />
          ))}

        {/* Dashed route line connecting rider -> customer destination */}
        {mapGeometry && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            <line
              x1={mapGeometry.riderPx.x}
              y1={mapGeometry.riderPx.y}
              x2={mapGeometry.destPx.x}
              y2={mapGeometry.destPx.y}
              stroke="#059669"
              strokeWidth="3"
              strokeDasharray="6 5"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Destination Pin */}
        {mapGeometry && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full flex flex-col items-center"
            style={{ left: `${mapGeometry.destPx.x}px`, top: `${mapGeometry.destPx.y}px` }}
          >
            <span className="mb-0.5 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
              Drop Point
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white ring-2 ring-white shadow-md">
              <MapPin className="h-3.5 w-3.5" />
            </div>
          </div>
        )}

        {/* Live Delivery Partner Pin */}
        {mapGeometry && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition-all duration-700 ease-out"
            style={{ left: `${mapGeometry.riderPx.x}px`, top: `${mapGeometry.riderPx.y}px` }}
          >
            <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white ring-4 ring-emerald-200/90 shadow-lg">
              <Bike className="h-4 w-4" />
            </div>
            <span className="mt-1 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white shadow whitespace-nowrap">
              {tracking.rider?.name?.split(' ')[0] || 'Rider'} • Live
            </span>
          </div>
        )}

        {/* Map Zoom & Recenter Controls */}
        <div className="absolute right-2.5 top-2.5 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(18, z + 1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm hover:bg-white"
            aria-label="Zoom in map"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(11, z - 1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm hover:bg-white"
            aria-label="Zoom out map"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewCenter(null)}
            title="Recenter on rider & destination"
            className={`flex h-7 w-7 items-center justify-center rounded-lg border shadow-sm transition ${
              viewCenter
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-200 bg-white/95 text-slate-500 hover:bg-white'
            }`}
            aria-label="Recenter map"
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </button>
        </div>

        <a
          href={mapsHref}
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-slate-800 shadow-sm hover:bg-white"
        >
          <Navigation className="h-3 w-3 text-emerald-600" />
          Open Maps
          <ExternalLink className="h-2.5 w-2.5 text-slate-400" />
        </a>

        <div className="absolute bottom-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-medium text-slate-600 shadow-sm">
          {tracking.riderLocation.lat.toFixed(4)}, {tracking.riderLocation.lng.toFixed(4)}
        </div>
      </div>

      {/* Delivery Partner Name + Contact Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Bike className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 truncate">
              {tracking.rider ? tracking.rider.name : 'Assigned Delivery Partner'}
            </div>
            <div className="text-[11px] text-slate-500">
              {tracking.rider?.vehicleType || 'SCOOTER'}
              {tracking.rider?.vehicleNumber ? ` • ${tracking.rider.vehicleNumber}` : ''}
              {riderPhone ? ` • +91 ${riderPhone}` : ''}
            </div>
          </div>
        </div>

        {riderPhone && (
          <a
            href={`tel:+91${riderPhone}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition"
          >
            <Phone className="h-3.5 w-3.5" />
            Call {riderPhone}
          </a>
        )}
      </div>
    </div>
  );
}
