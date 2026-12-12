'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { adminApiFetch } from '@/lib/api';
import { Bike, Clock, ExternalLink, LocateFixed, MapPin, Minus, Navigation, Phone, Plus, RefreshCw } from 'lucide-react';

interface AdminTrackSnapshot {
  orderId: string;
  orderNumber: string;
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

export function AdminLiveTrackingPanel({ orderId }: { orderId: string }) {
  const [tracking, setTracking] = useState<AdminTrackSnapshot | null>(null);
  const [zoom, setZoom] = useState(14);
  const [viewCenter, setViewCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; startCenter: { lat: number; lng: number } } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 520, height: 190 });

  const fetchTrack = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await adminApiFetch<AdminTrackSnapshot>(`/delivery/${orderId}/track`);
      setTracking(res);
      setErr('');
    } catch (e: any) {
      setErr(e.message || 'Unable to load tracking');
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
    const el = mapRef.current;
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
    setViewCenter(tileUnitsToLatLng(startProj.x - dxPx / 256, startProj.y - dyPx / 256, zoom));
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

  if (err) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{err}</div>
    );
  }

  if (!tracking) {
    return (
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-800">
        Loading delivery partner GPS...
      </div>
    );
  }

  const mapsHref = `https://www.google.com/maps/dir/?api=1&origin=${tracking.riderLocation.lat},${tracking.riderLocation.lng}&destination=${tracking.destination.lat},${tracking.destination.lng}`;

  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-emerald-900">
            {tracking.status === 'OUT_FOR_DELIVERY' ? 'Live Rider Map' : 'Partner Assigned (Dispatch Hub)'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
            <Clock className="h-3 w-3" /> ~{tracking.etaMinutes}m • {tracking.distanceKm} km
          </span>
        </div>
        <button
          type="button"
          onClick={() => void fetchTrack(true)}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div
        ref={mapRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`relative h-48 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 select-none touch-none ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {mapGeometry?.tiles.map((t) => (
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
            />
          </svg>
        )}
        {mapGeometry && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full flex flex-col items-center"
            style={{ left: `${mapGeometry.destPx.x}px`, top: `${mapGeometry.destPx.y}px` }}
          >
            <span className="mb-0.5 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
              Customer
            </span>
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white ring-2 ring-white">
              <MapPin className="h-3 w-3" />
            </div>
          </div>
        )}
        {mapGeometry && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
            style={{ left: `${mapGeometry.riderPx.x}px`, top: `${mapGeometry.riderPx.y}px` }}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white ring-4 ring-emerald-200 shadow">
              <Bike className="h-4 w-4" />
            </div>
            <span className="mt-1 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
              {tracking.rider?.name?.split(' ')[0] || 'Rider'}
            </span>
          </div>
        )}
        <div className="absolute right-2 top-2 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(18, z + 1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(11, z - 1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewCenter(null)}
            title="Recenter map"
            className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
              viewCenter ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white/95 text-slate-500'
            }`}
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </button>
        </div>
        <a
          href={mapsHref}
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-slate-800"
        >
          <Navigation className="h-3 w-3 text-emerald-600" /> Open Maps <ExternalLink className="h-2.5 w-2.5" />
        </a>
      </div>

      {tracking.rider && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
          <span>
            <strong>{tracking.rider.name}</strong> • {tracking.rider.vehicleType || 'SCOOTER'}
            {tracking.rider.vehicleNumber ? ` (${tracking.rider.vehicleNumber})` : ''} • +91 {tracking.rider.mobile}
          </span>
          <a
            href={`tel:+91${tracking.rider.mobile}`}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
          >
            <Phone className="h-3 w-3" /> Call Rider
          </a>
        </div>
      )}
    </div>
  );
}
