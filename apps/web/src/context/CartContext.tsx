'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiFetch } from '@/lib/api';

interface CartContextType {
  cartOpen: boolean;
  cartCount: number;
  cartTotal: number;
  openCart: () => void;
  closeCart: () => void;
  setCartMeta: (count: number, total: number) => void;
  pinCode: string;
  addressLine: string;
  city: string;
  district: string;
  pinStatus: string;
  pinServiceable: boolean | null;
  locatingGps: boolean;
  selectedCategory: string;
  setSelectedCategory: (category: string) => void;
  setPinCode: (pin: string) => void;
  setAddressLine: (address: string) => void;
  setCity: (city: string) => void;
  setDistrict: (district: string) => void;
  verifyPin: (pinToCheck?: string) => Promise<boolean>;
  detectGpsLocation: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cartOpen, setCartOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [cartTotal, setCartTotal] = useState(0);

  const [pinCode, setPinCode] = useState('712201');
  const [addressLine, setAddressLine] = useState('12 Station Road');
  const [city, setCity] = useState('Serampore');
  const [district, setDistrict] = useState('Hooghly');
  const [pinStatus, setPinStatus] = useState('');
  const [pinServiceable, setPinServiceable] = useState<boolean | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const openCart = useCallback(() => setCartOpen(true), []);
  const closeCart = useCallback(() => setCartOpen(false), []);
  const setCartMeta = useCallback((count: number, total: number) => {
    setCartCount(count);
    setCartTotal(total);
  }, []);

  const verifyPin = useCallback(
    async (pinToCheck?: string): Promise<boolean> => {
      const target = (pinToCheck ?? pinCode).trim();
      if (!target) return false;
      try {
        const res = await apiFetch<{ serviceable: boolean; area?: any }>(
          `/catalogue/delivery-areas?pinCode=${encodeURIComponent(target)}`
        );
        if (res.serviceable && res.area) {
          setPinServiceable(true);
          setPinStatus(
            `Serviceable: ${res.area.areaName}, ${res.area.city} — Free delivery above ₹${res.area.freeDeliveryThreshold}`
          );
          setCity(res.area.city);
          setDistrict(res.area.district);
          return true;
        } else {
          setPinServiceable(false);
          setPinStatus(
            `Not serviceable for PIN ${target}. Please check a valid Hooghly delivery PIN code.`
          );
          return false;
        }
      } catch {
        setPinServiceable(false);
        setPinStatus('Unable to verify PIN right now.');
        return false;
      }
    },
    [pinCode]
  );

  const detectGpsLocation = useCallback(async () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setPinServiceable(false);
      setPinStatus('GPS location is not supported by your browser. Please enter your PIN code.');
      return;
    }

    setLocatingGps(true);
    try {
      const acquireBestPosition = () =>
        new Promise<GeolocationPosition>((resolve, reject) => {
          let best: GeolocationPosition | null = null;
          let settled = false;
          let watchId: number | null = null;

          const finish = (pos: GeolocationPosition | null, err?: GeolocationPositionError) => {
            if (settled) return;
            settled = true;
            if (watchId !== null) navigator.geolocation.clearWatch(watchId);
            if (pos) resolve(pos);
            else reject(err ?? new Error('Unable to acquire GPS fix'));
          };

          const timer = window.setTimeout(() => {
            if (best) {
              finish(best);
            } else {
              navigator.geolocation.getCurrentPosition(
                (fallbackPos) => finish(fallbackPos),
                (fallbackErr) => finish(null, fallbackErr),
                { enableHighAccuracy: false, timeout: 6000, maximumAge: 0 }
              );
            }
          }, 3500);

          watchId = navigator.geolocation.watchPosition(
            (pos) => {
              if (!best || pos.coords.accuracy < best.coords.accuracy) {
                best = pos;
              }
              if (pos.coords.accuracy <= 60) {
                window.clearTimeout(timer);
                finish(pos);
              }
            },
            (err) => {
              if (err.code === 1) {
                window.clearTimeout(timer);
                finish(null, err);
              }
            },
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
          );
        });

      const position = await acquireBestPosition();
      const { latitude, longitude, accuracy } = position.coords;
      const res = await apiFetch<{
        pinCode: string;
        addressLine: string;
        city: string;
        district: string;
        displayName: string;
        serviceable: boolean;
        area?: {
          areaName: string;
          city: string;
          district: string;
          freeDeliveryThreshold: number;
        } | null;
      }>(`/catalogue/reverse-geocode?lat=${encodeURIComponent(String(latitude))}&lng=${encodeURIComponent(String(longitude))}`);

      if (res.pinCode) setPinCode(res.pinCode);
      if (res.addressLine) setAddressLine(res.addressLine);
      if (res.city) setCity(res.city);
      if (res.district) setDistrict(res.district);

      const accuracyNote =
        accuracy && accuracy > 1500
          ? ` (approx. ±${Math.round(accuracy / 1000)} km browser network estimate — verify PIN if needed)`
          : accuracy
            ? ` (±${Math.round(accuracy)} m)`
            : '';

      const placeLabel = res.addressLine
        ? `${res.addressLine}, ${res.city || ''}`.replace(/,\s*$/, '')
        : res.area
          ? `${res.area.areaName}, ${res.area.city}`
          : res.city;

      if (res.serviceable && res.area) {
        setPinServiceable(true);
        setPinStatus(
          `GPS${accuracyNote}: ${placeLabel} (${res.pinCode}) — Free delivery above ₹${res.area.freeDeliveryThreshold}`
        );
      } else if (res.pinCode) {
        setPinServiceable(false);
        setPinStatus(
          `Detected PIN ${res.pinCode}${placeLabel ? ` (${placeLabel})` : ''}${accuracyNote}, which is outside our Hooghly delivery zone.`
        );
      } else {
        setPinServiceable(false);
        setPinStatus('GPS detected your coordinates, but no postal PIN code was found. Please verify manually.');
      }
    } catch (err: unknown) {
      const geoErr = err as { code?: number; message?: string };
      let message = 'Unable to detect GPS location right now. Please enter your PIN code manually.';
      if (geoErr?.code === 1) {
        message = 'Location permission denied. Please enter your PIN code manually.';
      } else if (geoErr?.code === 3) {
        message = 'Location request timed out. Please try again or enter your PIN code.';
      } else if (geoErr?.message && !geoErr.message.includes('Geolocation')) {
        message = geoErr.message;
      }
      setPinServiceable(false);
      setPinStatus(message);
    } finally {
      setLocatingGps(false);
    }
  }, []);

  return (
    <CartContext.Provider
      value={{
        cartOpen,
        cartCount,
        cartTotal,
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
        setDistrict,
        verifyPin,
        detectGpsLocation,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
