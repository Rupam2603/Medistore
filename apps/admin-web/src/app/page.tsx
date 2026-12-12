'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApiFetch, adminUploadFile, resolveMediaUrl } from '@/lib/api';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { AdminLiveTrackingPanel } from '@/components/AdminLiveTrackingPanel';
import {
  BarChart3,
  FileCheck2,
  Boxes,
  Building2,
  Truck,
  ScrollText,
  Image as ImageIcon,
  Upload,
  Trash2,
  Eye,
  EyeOff,
  Pencil,
  CheckCircle2,
  LogOut,
  ExternalLink,
  Plus,
  Minus,
  Search,
  X,
  Users,
  Bike,
  Phone,
  Mail,
  ShieldCheck,
  PackagePlus,
  Bell,
  Send,
} from 'lucide-react';

type Tab = 'dashboard' | 'products' | 'banners' | 'prescriptions' | 'inventory' | 'wholesale' | 'orders' | 'staff' | 'audit';

interface NavTab {
  id: Tab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
}

const ALL_TABS: NavTab[] = [
  { id: 'dashboard', label: 'Overview & KPIs', icon: BarChart3, roles: ['SUPER_ADMIN', 'MANAGER', 'BILLING_STAFF', 'INVENTORY_STAFF'] },
  { id: 'products', label: 'Store Catalogue', icon: PackagePlus, roles: ['SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF', 'PHARMACIST'] },
  { id: 'banners', label: 'Promotional Banners', icon: ImageIcon, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { id: 'prescriptions', label: 'Prescription Queue', icon: FileCheck2, roles: ['SUPER_ADMIN', 'MANAGER', 'PHARMACIST'] },
  { id: 'inventory', label: 'FEFO Inventory', icon: Boxes, roles: ['SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF', 'PHARMACIST', 'PICKER'] },
  { id: 'wholesale', label: 'Wholesale KYC', icon: Building2, roles: ['SUPER_ADMIN', 'MANAGER', 'BILLING_STAFF', 'SALESPERSON'] },
  { id: 'orders', label: 'Fulfillment & Dispatch', icon: Truck, roles: ['SUPER_ADMIN', 'MANAGER', 'PICKER', 'DELIVERY_STAFF', 'BILLING_STAFF', 'INVENTORY_STAFF'] },
  { id: 'staff', label: 'Delivery & Staff', icon: Users, roles: ['SUPER_ADMIN', 'MANAGER'] },
  { id: 'audit', label: 'Audit Trail', icon: ScrollText, roles: ['SUPER_ADMIN', 'MANAGER'] },
];

const PRODUCT_CATEGORIES = [
  'Skin Care',
  'Pain Relief',
  'Weight Loss',
  'Wellness',
  'Baby Care',
  'Women',
  'Men',
  'Diet',
  'Hair Care',
  'Medical Supplies',
  'Ayurveda',
  'Sexual Health',
] as const;

const EMPTY_PRODUCT_FORM = {
  sku: '',
  name: '',
  brandName: '',
  genericName: '',
  composition: '',
  manufacturer: '',
  category: 'Wellness',
  dosageForm: 'Tablet',
  packSize: '10 Tablets',
  unitOfSale: 'strip',
  hsnCode: '30049099',
  gstRate: '12',
  mrp: '',
  purchaseRate: '',
  ptrRate: '',
  retailPrice: '',
  wholesalePrice: '',
  imageUrl: '',
  description: '',
  storageConditions: 'Store in a cool, dry place',
  prescriptionRequired: false,
  scheduleCategory: 'OTC',
  coldChain: false,
  isFeatured: true,
  isActive: true,
  initialStockQty: '50',
  initialBatchNumber: '',
  initialExpiryDate: '',
  rackLocation: 'A-01',
};

const EMPTY_BANNER_FORM = {
  title: '',
  subtitle: '',
  badge: '',
  imageUrl: '',
  ctaLabel: '',
  ctaLink: '#catalogue',
  sortOrder: 0,
  isActive: true,
};

const BATCH_STATUS_OPTIONS = [
  'SALEABLE',
  'NEAR_EXPIRY',
  'EXPIRED',
  'QUARANTINE',
  'DAMAGED',
  'RETURNED',
] as const;

const EMPTY_BATCH_FORM = {
  productId: '',
  batchNumber: '',
  mfgDate: '',
  expiryDate: '',
  purchaseInvoiceNo: '',
  supplierName: '',
  purchaseRate: '',
  mrp: '',
  ptrRate: '',
  taxRate: '12',
  qtyAvailable: '50',
  qtyReserved: '0',
  qtyDamaged: '0',
  rackLocation: 'A-01',
  coldChainStatus: 'AMBIENT' as 'AMBIENT' | 'COLD_2_8C',
  status: 'SALEABLE' as (typeof BATCH_STATUS_OPTIONS)[number],
  reason: '',
};

function toDateInputValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

const STAFF_ROLES = [
  'DELIVERY_STAFF',
  'PHARMACIST',
  'PICKER',
  'INVENTORY_STAFF',
  'BILLING_STAFF',
  'SALESPERSON',
  'SUPPORT_AGENT',
  'MANAGER',
  'SUPER_ADMIN',
] as const;

const STAFF_STATUS_OPTIONS = ['ACTIVE', 'SUSPENDED', 'BLACKLISTED'] as const;
const STAFF_KYC_OPTIONS = ['APPROVED', 'UNDER_REVIEW', 'PENDING', 'REJECTED'] as const;
const EMPLOYMENT_TYPE_OPTIONS = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'PARTNER'] as const;
const VEHICLE_TYPE_OPTIONS = ['BIKE', 'SCOOTER', 'VAN', 'CYCLE', 'FOOT'] as const;
const GOV_ID_TYPE_OPTIONS = ['AADHAAR', 'PAN', 'VOTER_ID', 'PASSPORT'] as const;

const EMPTY_STAFF_FORM = {
  name: '',
  mobile: '',
  email: '',
  password: '',
  role: 'DELIVERY_STAFF' as (typeof STAFF_ROLES)[number],
  status: 'ACTIVE' as (typeof STAFF_STATUS_OPTIONS)[number],
  kycStatus: 'APPROVED' as (typeof STAFF_KYC_OPTIONS)[number],
  employeeCode: '',
  department: '',
  designation: '',
  employmentType: 'PARTNER' as (typeof EMPLOYMENT_TYPE_OPTIONS)[number],
  shiftTiming: '',
  dateOfJoining: '',
  address: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  governmentIdType: 'AADHAAR',
  governmentIdNumber: '',
  pharmacistRegNo: '',
  bankAccountNumber: '',
  bankIfsc: '',
  upiId: '',
  partnerAgency: '',
  vehicleType: 'SCOOTER',
  vehicleNumber: '',
  drivingLicenceNo: '',
  drivingLicenceExpiry: '',
  assignedZones: '',
  isAvailableForDispatch: true,
  baseSalaryOrPayout: '0',
  notes: '',
};

export default function AdminOpsPage() {
  const router = useRouter();
  const { adminUser, loading, logoutAdmin } = useAdminAuth();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [kpis, setKpis] = useState<any>(null);
  const [banners, setBanners] = useState<any[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<any[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('ALL');
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [uploadingProductImg, setUploadingProductImg] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [bannerForm, setBannerForm] = useState(EMPTY_BANNER_FORM);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [mobileStatusBarColor, setMobileStatusBarColor] = useState('#EBDEFA');
  const [mobileLightIcons, setMobileLightIcons] = useState(true);
  const [savingTheme, setSavingTheme] = useState(false);
  const [notifyMobileOnBanner, setNotifyMobileOnBanner] = useState(true);
  const [offerNotifications, setOfferNotifications] = useState<any[]>([]);
  const [offerNotifForm, setOfferNotifForm] = useState({
    title: '',
    body: '',
    badge: 'OFFER ALERT',
    promoCode: '',
    targetStorefront: 'ALL' as 'ALL' | 'RETAIL' | 'WHOLESALE',
    category: '',
  });
  const [sendingOfferNotif, setSendingOfferNotif] = useState(false);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [inventoryProducts, setInventoryProducts] = useState<any[]>([]);
  const [batchSearch, setBatchSearch] = useState('');
  const [batchStatusFilter, setBatchStatusFilter] = useState('');
  const [batchFormOpen, setBatchFormOpen] = useState(false);
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [batchForm, setBatchForm] = useState(EMPTY_BATCH_FORM);
  const [savingBatch, setSavingBatch] = useState(false);
  const [buyers, setBuyers] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [riders, setRiders] = useState<any[]>([]);
  const [staffMembers, setStaffMembers] = useState<any[]>([]);
  const [staffGroupFilter, setStaffGroupFilter] = useState<'ALL' | 'DELIVERY' | 'STAFF'>('ALL');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffStatusFilter, setStaffStatusFilter] = useState('');
  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffForm, setStaffForm] = useState(EMPTY_STAFF_FORM);
  const [savingStaff, setSavingStaff] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [openTrackMaps, setOpenTrackMaps] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const role = adminUser?.role || '';
  const canEditInventory = ['SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'].includes(role);

  const visibleTabs = useMemo(
    () => ALL_TABS.filter((t) => t.roles.includes(role)),
    [role]
  );

  useEffect(() => {
    if (!loading && !adminUser) {
      router.replace('/login');
    }
  }, [loading, adminUser, router]);

  useEffect(() => {
    if (!adminUser) return;
    if (role === 'PHARMACIST') setTab('prescriptions');
    else if (role === 'PICKER' || role === 'DELIVERY_STAFF') setTab('orders');
    else setTab('dashboard');
  }, [adminUser, role]);

  const loadTab = async (activeTab: Tab) => {
    if (!adminUser) return;
    setError('');
    try {
      if (activeTab === 'dashboard') {
        const res = await adminApiFetch('/admin/dashboard');
        setKpis(res.kpis);
      } else if (activeTab === 'products') {
        const params = new URLSearchParams();
        if (productSearch.trim()) params.set('q', productSearch.trim());
        if (productCategoryFilter !== 'ALL') params.set('category', productCategoryFilter);
        const querySuffix = params.toString() ? `?${params.toString()}` : '';
        const res = await adminApiFetch(`/admin/products${querySuffix}`);
        setCatalogProducts(res.products || []);
      } else if (activeTab === 'banners') {
        const [bRes, tRes, nRes] = await Promise.all([
          adminApiFetch('/admin/banners'),
          adminApiFetch('/admin/theme').catch(() => ({ statusBarColor: '#EBDEFA', lightStatusBarIcons: true })),
          adminApiFetch('/admin/offer-notifications').catch(() => ({ notifications: [] })),
        ]);
        setBanners(bRes.banners);
        setMobileStatusBarColor(tRes.statusBarColor || '#EBDEFA');
        setMobileLightIcons(Boolean(tRes.lightStatusBarIcons));
        setOfferNotifications(nRes.notifications || []);
      } else if (activeTab === 'prescriptions') {
        const res = await adminApiFetch('/prescriptions');
        setPrescriptions(res.prescriptions);
      } else if (activeTab === 'inventory') {
        const params = new URLSearchParams();
        if (batchSearch.trim()) params.set('q', batchSearch.trim());
        if (batchStatusFilter) params.set('status', batchStatusFilter);
        const querySuffix = params.toString() ? `?${params.toString()}` : '';
        const [bRes, pRes] = await Promise.all([
          adminApiFetch(`/inventory/batches${querySuffix}`),
          adminApiFetch('/inventory/products').catch(() => ({ products: [] })),
        ]);
        setBatches(bRes.batches);
        setInventoryProducts(pRes.products || []);
      } else if (activeTab === 'wholesale') {
        const res = await adminApiFetch('/wholesale/buyers');
        setBuyers(res.buyers);
      } else if (activeTab === 'orders') {
        const [oRes, rRes] = await Promise.all([
          adminApiFetch('/orders'),
          adminApiFetch('/admin/riders').catch(() => ({ riders: [] })),
        ]);
        setOrders(oRes.orders);
        setRiders(rRes.riders);
      } else if (activeTab === 'staff') {
        const params = new URLSearchParams();
        if (staffGroupFilter !== 'ALL') params.set('group', staffGroupFilter);
        if (staffSearch.trim()) params.set('q', staffSearch.trim());
        if (staffStatusFilter) params.set('status', staffStatusFilter);
        const querySuffix = params.toString() ? `?${params.toString()}` : '';
        const res = await adminApiFetch(`/admin/staff${querySuffix}`);
        setStaffMembers(res.members || []);
      } else if (activeTab === 'audit') {
        const res = await adminApiFetch('/admin/audit-logs');
        setAuditLogs(res.logs);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (adminUser) {
      loadTab(tab);
    }
  }, [tab, adminUser]);

  const verifyRx = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      await adminApiFetch(`/prescriptions/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          remarks: status === 'APPROVED' ? 'Verified by registered pharmacist' : 'Unclear or invalid prescription',
        }),
      });
      setMessage(`Prescription ${status.toLowerCase()}`);
      loadTab('prescriptions');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const reviewWholesale = async (id: string, kycStatus: 'APPROVED' | 'REJECTED') => {
    try {
      await adminApiFetch(`/wholesale/buyers/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          kycStatus,
          creditLimit: kycStatus === 'APPROVED' ? 150000 : 0,
          creditDays: kycStatus === 'APPROVED' ? 30 : 0,
        }),
      });
      setMessage(`Wholesale application ${kycStatus.toLowerCase()}`);
      loadTab('wholesale');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const packOrder = async (orderId: string) => {
    setError('');
    try {
      await adminApiFetch(`/orders/${orderId}/pack`, { method: 'POST' });
      setMessage('Order packed using FEFO batch allocation');
      loadTab('orders');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const assignRider = async (orderId: string, riderId: string) => {
    if (!riderId) return;
    try {
      await adminApiFetch('/delivery/assign', {
        method: 'POST',
        body: JSON.stringify({ orderId, riderId }),
      });
      setMessage('Courier assigned and order dispatched');
      loadTab('orders');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const generateInvoice = async (orderId: string) => {
    try {
      const res = await adminApiFetch(`/invoices/generate/${orderId}`, { method: 'POST' });
      setMessage(`GST Invoice ${res.invoice.invoiceNumber} generated`);
      loadTab('orders');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const pingRiderGps = async (orderId: string) => {
    setError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await adminApiFetch(`/delivery/${orderId}/location`, {
            method: 'POST',
            body: JSON.stringify({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              heading: typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading) ? pos.coords.heading : 0,
            }),
          });
          setMessage(`Live GPS sent (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)} • ETA ~${res.etaMinutes} min)`);
          loadTab('orders');
        } catch (err: any) {
          setError(err.message);
        }
      },
      () => setError('Location permission denied or unavailable on this browser.'),
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const updateDelivery = async (orderId: string, deliveryStatus: 'OUT_FOR_DELIVERY' | 'DELIVERED') => {
    setError('');
    try {
      let coords: { lat?: number; lng?: number } = {};
      if (deliveryStatus === 'OUT_FOR_DELIVERY' && typeof navigator !== 'undefined' && navigator.geolocation) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve({}),
            { enableHighAccuracy: true, timeout: 2500 }
          );
        });
      }
      await adminApiFetch(`/delivery/${orderId}/status`, {
        method: 'POST',
        body: JSON.stringify({
          deliveryStatus,
          deliveryOtp: deliveryStatus === 'DELIVERED' ? otpInputs[orderId] : undefined,
          ...coords,
        }),
      });
      setMessage(`Delivery status updated to ${deliveryStatus.replace(/_/g, ' ')}`);
      loadTab('orders');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSignOut = () => {
    logoutAdmin();
    router.replace('/login');
  };

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingProductImg(true);
    try {
      const res = await adminUploadFile('/admin/products/upload', file);
      setProductForm((prev) => ({ ...prev, imageUrl: res.imageUrl }));
      setMessage('Product photo uploaded');
    } catch (err: any) {
      setError(err.message || 'Product image upload failed');
    } finally {
      setUploadingProductImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSavingProduct(true);
    try {
      const payload: Record<string, any> = {
        sku: productForm.sku.trim(),
        name: productForm.name.trim(),
        brandName: productForm.brandName.trim(),
        genericName: productForm.genericName.trim(),
        composition: productForm.composition.trim(),
        manufacturer: productForm.manufacturer.trim(),
        category: productForm.category,
        dosageForm: productForm.dosageForm.trim(),
        packSize: productForm.packSize.trim(),
        unitOfSale: productForm.unitOfSale.trim(),
        hsnCode: productForm.hsnCode.trim(),
        gstRate: Number(productForm.gstRate) || 12,
        mrp: Number(productForm.mrp),
        purchaseRate: Number(productForm.purchaseRate),
        ptrRate: Number(productForm.ptrRate),
        retailPrice: Number(productForm.retailPrice),
        wholesalePrice: Number(productForm.wholesalePrice),
        imageUrl: productForm.imageUrl.trim() || null,
        description: productForm.description.trim() || null,
        storageConditions: productForm.storageConditions.trim() || null,
        prescriptionRequired: productForm.prescriptionRequired,
        scheduleCategory: productForm.scheduleCategory.trim() || null,
        coldChain: productForm.coldChain,
        isFeatured: productForm.isFeatured,
        isActive: productForm.isActive,
      };
      if (editingProductId) {
        await adminApiFetch(`/admin/products/${editingProductId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setMessage('Product updated and synced live to Web & Mobile apps');
      } else {
        payload.initialStockQty = Math.max(0, parseInt(productForm.initialStockQty || '0', 10) || 0);
        if (productForm.initialBatchNumber.trim()) payload.initialBatchNumber = productForm.initialBatchNumber.trim();
        if (productForm.initialExpiryDate.trim()) payload.initialExpiryDate = productForm.initialExpiryDate.trim();
        if (productForm.rackLocation.trim()) payload.rackLocation = productForm.rackLocation.trim();
        await adminApiFetch('/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMessage('New product published live to Store Web & Mobile apps!');
      }
      setEditingProductId(null);
      setProductForm(EMPTY_PRODUCT_FORM);
      setProductFormOpen(false);
      loadTab('products');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingProduct(false);
    }
  };

  const toggleProductActive = async (p: any) => {
    setError('');
    try {
      await adminApiFetch(`/admin/products/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      setMessage(`${p.name} ${!p.isActive ? 'activated' : 'hidden'} on storefront`);
      loadTab('products');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deleteCatalogProduct = async (p: any) => {
    setError('');
    try {
      const res = await adminApiFetch(`/admin/products/${p.id}`, { method: 'DELETE' });
      setMessage(res.archived ? `${p.name} archived (linked to past orders)` : `${p.name} deleted`);
      loadTab('products');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleBannerFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingBanner(true);
    try {
      const res = await adminUploadFile('/admin/banners/upload', file);
      setBannerForm((prev) => ({ ...prev, imageUrl: res.imageUrl }));
      setMessage('Banner image uploaded');
    } catch (err: any) {
      setError(err.message || 'Image upload failed');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const payload = {
        title: bannerForm.title,
        subtitle: bannerForm.subtitle || null,
        badge: bannerForm.badge || null,
        imageUrl: bannerForm.imageUrl,
        ctaLabel: bannerForm.ctaLabel || null,
        ctaLink: bannerForm.ctaLink || null,
        sortOrder: Number(bannerForm.sortOrder) || 0,
        isActive: bannerForm.isActive,
      };
      if (editingBannerId) {
        await adminApiFetch(`/admin/banners/${editingBannerId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setMessage('Promotional banner updated');
      } else {
        await adminApiFetch('/admin/banners', {
          method: 'POST',
          body: JSON.stringify({ ...payload, notifyMobile: notifyMobileOnBanner }),
        });
        setMessage(
          notifyMobileOnBanner
            ? 'Promotional banner added & mobile notification sent!'
            : 'Promotional banner added'
        );
      }
      setBannerForm(EMPTY_BANNER_FORM);
      setEditingBannerId(null);
      loadTab('banners');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleBannerActive = async (banner: any) => {
    setError('');
    try {
      await adminApiFetch(`/admin/banners/${banner.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !banner.isActive }),
      });
      setMessage(`Banner "${banner.title}" ${!banner.isActive ? 'enabled' : 'hidden'}`);
      loadTab('banners');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deleteBanner = async (banner: any) => {
    setError('');
    try {
      await adminApiFetch(`/admin/banners/${banner.id}`, { method: 'DELETE' });
      setMessage(`Banner "${banner.title}" deleted`);
      if (editingBannerId === banner.id) {
        setEditingBannerId(null);
        setBannerForm(EMPTY_BANNER_FORM);
      }
      loadTab('banners');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const applyProductDefaultsToBatch = (productId: string) => {
    const prod = inventoryProducts.find((p) => p.id === productId);
    if (!prod) return;
    setBatchForm((prev) => ({
      ...prev,
      productId,
      purchaseRate: String(prod.purchaseRate ?? prev.purchaseRate),
      mrp: String(prod.mrp ?? prev.mrp),
      ptrRate: String(prod.ptrRate ?? prev.ptrRate),
      taxRate: String(prod.gstRate ?? 12),
      coldChainStatus: prod.coldChain ? 'COLD_2_8C' : 'AMBIENT',
    }));
  };

  const openNewBatchForm = () => {
    const firstProd = inventoryProducts[0];
    const defaultExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    setEditingBatchId(null);
    setBatchForm({
      ...EMPTY_BATCH_FORM,
      productId: firstProd?.id || '',
      expiryDate: defaultExpiry,
      purchaseRate: firstProd ? String(firstProd.purchaseRate) : '',
      mrp: firstProd ? String(firstProd.mrp) : '',
      ptrRate: firstProd ? String(firstProd.ptrRate) : '',
      taxRate: firstProd ? String(firstProd.gstRate ?? 12) : '12',
      coldChainStatus: firstProd?.coldChain ? 'COLD_2_8C' : 'AMBIENT',
    });
    setBatchFormOpen(true);
  };

  const openEditBatchForm = (b: any) => {
    setEditingBatchId(b.id);
    setBatchForm({
      productId: b.productId,
      batchNumber: b.batchNumber || '',
      mfgDate: toDateInputValue(b.mfgDate),
      expiryDate: toDateInputValue(b.expiryDate),
      purchaseInvoiceNo: b.purchaseInvoiceNo || '',
      supplierName: b.supplierName || '',
      purchaseRate: String(b.purchaseRate ?? ''),
      mrp: String(b.mrp ?? ''),
      ptrRate: String(b.ptrRate ?? ''),
      taxRate: String(b.taxRate ?? b.product?.gstRate ?? 12),
      qtyAvailable: String(b.qtyAvailable ?? 0),
      qtyReserved: String(b.qtyReserved ?? 0),
      qtyDamaged: String(b.qtyDamaged ?? 0),
      rackLocation: b.rackLocation || 'A-01',
      coldChainStatus: b.coldChainStatus === 'COLD_2_8C' ? 'COLD_2_8C' : 'AMBIENT',
      status: b.status || 'SALEABLE',
      reason: '',
    });
    setBatchFormOpen(true);
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSavingBatch(true);
    try {
      if (editingBatchId) {
        await adminApiFetch(`/inventory/batches/${editingBatchId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            batchNumber: batchForm.batchNumber.trim(),
            mfgDate: batchForm.mfgDate || null,
            expiryDate: batchForm.expiryDate,
            purchaseInvoiceNo: batchForm.purchaseInvoiceNo.trim() || null,
            supplierName: batchForm.supplierName.trim() || null,
            purchaseRate: Number(batchForm.purchaseRate),
            mrp: Number(batchForm.mrp),
            ptrRate: Number(batchForm.ptrRate),
            taxRate: Number(batchForm.taxRate),
            qtyAvailable: Number(batchForm.qtyAvailable),
            qtyReserved: Number(batchForm.qtyReserved),
            qtyDamaged: Number(batchForm.qtyDamaged),
            rackLocation: batchForm.rackLocation.trim(),
            coldChainStatus: batchForm.coldChainStatus,
            status: batchForm.status,
            reason: batchForm.reason.trim() || undefined,
          }),
        });
        setMessage(`Batch ${batchForm.batchNumber} updated`);
      } else {
        await adminApiFetch('/inventory/batches', {
          method: 'POST',
          body: JSON.stringify({
            productId: batchForm.productId,
            batchNumber: batchForm.batchNumber.trim(),
            mfgDate: batchForm.mfgDate || undefined,
            expiryDate: batchForm.expiryDate,
            purchaseInvoiceNo: batchForm.purchaseInvoiceNo.trim() || undefined,
            supplierName: batchForm.supplierName.trim() || undefined,
            purchaseRate: Number(batchForm.purchaseRate),
            mrp: Number(batchForm.mrp),
            ptrRate: Number(batchForm.ptrRate),
            taxRate: Number(batchForm.taxRate),
            qtyReceived: Number(batchForm.qtyAvailable),
            rackLocation: batchForm.rackLocation.trim(),
            coldChainStatus: batchForm.coldChainStatus,
            status: batchForm.status,
          }),
        });
        setMessage(`Batch ${batchForm.batchNumber} added to FEFO inventory`);
      }
      setBatchFormOpen(false);
      setEditingBatchId(null);
      setBatchForm(EMPTY_BATCH_FORM);
      loadTab('inventory');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingBatch(false);
    }
  };

  const quickAdjustStock = async (batch: any, qtyDelta: number) => {
    setError('');
    try {
      await adminApiFetch(`/inventory/batches/${batch.id}/adjust`, {
        method: 'PATCH',
        body: JSON.stringify({
          qtyDelta,
          reason: qtyDelta > 0 ? 'Quick +1 adjustment from FEFO table' : 'Quick -1 adjustment from FEFO table',
        }),
      });
      setMessage(`Updated stock for batch ${batch.batchNumber}`);
      loadTab('inventory');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const quickChangeBatchStatus = async (batch: any, status: string) => {
    setError('');
    try {
      await adminApiFetch(`/inventory/batches/${batch.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          reason: `Status changed to ${status} in FEFO table`,
        }),
      });
      setMessage(`Batch ${batch.batchNumber} status updated to ${status}`);
      loadTab('inventory');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deleteBatch = async (batch: any) => {
    setError('');
    try {
      await adminApiFetch(`/inventory/batches/${batch.id}`, { method: 'DELETE' });
      setMessage(`Batch ${batch.batchNumber} deleted`);
      if (editingBatchId === batch.id) {
        setBatchFormOpen(false);
        setEditingBatchId(null);
        setBatchForm(EMPTY_BATCH_FORM);
      }
      loadTab('inventory');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openNewStaffForm = (defaultRole: (typeof STAFF_ROLES)[number] = 'DELIVERY_STAFF') => {
    const isDelivery = defaultRole === 'DELIVERY_STAFF';
    setEditingStaffId(null);
    setStaffForm({
      ...EMPTY_STAFF_FORM,
      role: defaultRole,
      employmentType: isDelivery ? 'PARTNER' : 'FULL_TIME',
      department: isDelivery ? 'Last-Mile Delivery' : 'Operations',
      designation: isDelivery ? 'Delivery Partner' : 'Operations Executive',
      partnerAgency: isDelivery ? 'SubhOne Express Fleet' : '',
      vehicleType: isDelivery ? 'SCOOTER' : '',
      isAvailableForDispatch: isDelivery,
      dateOfJoining: new Date().toISOString().slice(0, 10),
    });
    setStaffFormOpen(true);
  };

  const openEditStaffForm = (m: any) => {
    const p = m.staffProfile || {};
    setEditingStaffId(m.id);
    setStaffForm({
      name: m.name || '',
      mobile: m.mobile || '',
      email: m.email || '',
      password: '',
      role: m.role || 'DELIVERY_STAFF',
      status: m.status || 'ACTIVE',
      kycStatus: m.kycStatus || 'APPROVED',
      employeeCode: p.employeeCode || '',
      department: p.department || '',
      designation: p.designation || '',
      employmentType: p.employmentType || (m.role === 'DELIVERY_STAFF' ? 'PARTNER' : 'FULL_TIME'),
      shiftTiming: p.shiftTiming || '',
      dateOfJoining: toDateInputValue(p.dateOfJoining),
      address: p.address || '',
      emergencyContactName: p.emergencyContactName || '',
      emergencyContactPhone: p.emergencyContactPhone || '',
      governmentIdType: p.governmentIdType || 'AADHAAR',
      governmentIdNumber: p.governmentIdNumber || '',
      pharmacistRegNo: p.pharmacistRegNo || '',
      bankAccountNumber: p.bankAccountNumber || '',
      bankIfsc: p.bankIfsc || '',
      upiId: p.upiId || '',
      partnerAgency: p.partnerAgency || '',
      vehicleType: p.vehicleType || '',
      vehicleNumber: p.vehicleNumber || '',
      drivingLicenceNo: p.drivingLicenceNo || '',
      drivingLicenceExpiry: toDateInputValue(p.drivingLicenceExpiry),
      assignedZones: p.assignedZones || '',
      isAvailableForDispatch: p.isAvailableForDispatch ?? m.role === 'DELIVERY_STAFF',
      baseSalaryOrPayout: String(p.baseSalaryOrPayout ?? 0),
      notes: p.notes || '',
    });
    setStaffFormOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSavingStaff(true);
    try {
      const payload: any = {
        name: staffForm.name.trim(),
        mobile: staffForm.mobile.trim(),
        email: staffForm.email.trim() || null,
        role: staffForm.role,
        status: staffForm.status,
        kycStatus: staffForm.kycStatus,
        ...(staffForm.password.trim() ? { password: staffForm.password } : {}),
        profile: {
          employeeCode: staffForm.employeeCode.trim() || null,
          department: staffForm.department.trim() || null,
          designation: staffForm.designation.trim() || null,
          employmentType: staffForm.employmentType,
          shiftTiming: staffForm.shiftTiming.trim() || null,
          dateOfJoining: staffForm.dateOfJoining || null,
          address: staffForm.address.trim() || null,
          emergencyContactName: staffForm.emergencyContactName.trim() || null,
          emergencyContactPhone: staffForm.emergencyContactPhone.trim() || null,
          governmentIdType: staffForm.governmentIdType || null,
          governmentIdNumber: staffForm.governmentIdNumber.trim() || null,
          pharmacistRegNo: staffForm.pharmacistRegNo.trim() || null,
          bankAccountNumber: staffForm.bankAccountNumber.trim() || null,
          bankIfsc: staffForm.bankIfsc.trim() || null,
          upiId: staffForm.upiId.trim() || null,
          partnerAgency: staffForm.partnerAgency.trim() || null,
          vehicleType: staffForm.vehicleType || null,
          vehicleNumber: staffForm.vehicleNumber.trim() || null,
          drivingLicenceNo: staffForm.drivingLicenceNo.trim() || null,
          drivingLicenceExpiry: staffForm.drivingLicenceExpiry || null,
          assignedZones: staffForm.assignedZones.trim() || null,
          isAvailableForDispatch: Boolean(staffForm.isAvailableForDispatch),
          baseSalaryOrPayout: Number(staffForm.baseSalaryOrPayout) || 0,
          notes: staffForm.notes.trim() || null,
        },
      };

      if (editingStaffId) {
        await adminApiFetch(`/admin/staff/${editingStaffId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setMessage(`Updated details for ${staffForm.name}`);
      } else {
        await adminApiFetch('/admin/staff', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMessage(`Added ${staffForm.name} to team directory`);
      }
      setStaffFormOpen(false);
      setEditingStaffId(null);
      setStaffForm(EMPTY_STAFF_FORM);
      loadTab('staff');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingStaff(false);
    }
  };

  const toggleStaffStatus = async (m: any) => {
    setError('');
    try {
      const nextStatus = m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
      await adminApiFetch(`/admin/staff/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setMessage(`${m.name} marked as ${nextStatus}`);
      loadTab('staff');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleStaffDispatch = async (m: any) => {
    setError('');
    try {
      const nextDispatch = !(m.staffProfile?.isAvailableForDispatch ?? true);
      await adminApiFetch(`/admin/staff/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          profile: { isAvailableForDispatch: nextDispatch },
        }),
      });
      setMessage(`${m.name} dispatch availability: ${nextDispatch ? 'Ready' : 'Unavailable'}`);
      loadTab('staff');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deleteStaffMember = async (m: any) => {
    setError('');
    try {
      await adminApiFetch(`/admin/staff/${m.id}`, { method: 'DELETE' });
      setMessage(`Removed ${m.name} from directory`);
      if (editingStaffId === m.id) {
        setStaffFormOpen(false);
        setEditingStaffId(null);
        setStaffForm(EMPTY_STAFF_FORM);
      }
      loadTab('staff');
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading || !adminUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300 text-xs">
        Verifying operations session...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Standalone Frosted Dark Admin Sidebar */}
      <aside className="w-full lg:w-64 bg-slate-950/92 backdrop-blur-xl text-slate-200 flex flex-col justify-between shrink-0 border-b lg:border-b-0 lg:border-r border-white/10">
        <div>
          <div className="flex items-center justify-between px-4 py-3 lg:px-5 lg:py-4 border-b border-white/10">
            <div className="flex items-center gap-2.5 lg:gap-3 min-w-0">
              <img
                src="/logo.jpg"
                alt="SubhOne Logo"
                className="h-8 w-8 lg:h-9 lg:w-9 shrink-0 rounded-xl bg-white object-contain p-0.5 shadow-sm"
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white leading-tight truncate">SubhOne Ops</div>
                <div className="text-[10px] lg:text-[11px] font-medium text-slate-400 truncate">Operations Console</div>
              </div>
            </div>
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              <a
                href={process.env.NEXT_PUBLIC_STORE_URL || "http://localhost:3000"}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-xl border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-white/10 transition"
                title="Open Storefront"
              >
                Store <ExternalLink className="h-3 w-3" />
              </a>
              <button
                onClick={handleSignOut}
                aria-label="Sign Out"
                className="flex items-center justify-center rounded-xl bg-white/10 p-2 text-slate-200 hover:bg-red-500/80 hover:text-white transition"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <nav className="no-scrollbar p-2.5 lg:p-3 flex lg:flex-col gap-1.5 overflow-x-auto">
            {visibleTabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition ${
                    active
                      ? 'bg-white text-slate-950 font-semibold shadow-sm'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block border-t border-white/10 p-4 space-y-3">
          <div>
            <div className="text-xs font-semibold text-white truncate">{adminUser.name}</div>
            <div className="text-[11px] text-slate-400 truncate">{adminUser.email}</div>
            <span className="mt-1.5 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200">
              {adminUser.role.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSignOut}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-red-500/80 hover:text-white transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
            <a
              href={process.env.NEXT_PUBLIC_STORE_URL || "http://localhost:3000"}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1 rounded-xl border border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 transition"
              title="Open Storefront"
            >
              Store <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 p-3 sm:p-6 lg:p-8 overflow-y-auto min-w-0">
        <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
                {ALL_TABS.find((t) => t.id === tab)?.label || 'Operations Console'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Signed in as {adminUser.name}
              </p>
            </div>
          </div>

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

          {tab === 'products' && (
            <div className="space-y-6">
              <div className="glass-panel rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0 w-full sm:w-auto sm:min-w-[240px]">
                  <div className="relative flex-1 min-w-[160px]">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') loadTab('products');
                      }}
                      placeholder="Search product, SKU, salt, brand..."
                      className="w-full rounded-xl border border-slate-200 bg-white/90 pl-9 pr-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <select
                    value={productCategoryFilter}
                    onChange={(e) => {
                      setProductCategoryFilter(e.target.value);
                    }}
                    className="rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs text-slate-700"
                  >
                    <option value="ALL">All Categories</option>
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => loadTab('products')}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Filter
                  </button>
                </div>

                {['SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'].includes(role) && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProductId(null);
                      setProductForm({
                        ...EMPTY_PRODUCT_FORM,
                        sku: `SUBH-${Date.now().toString().slice(-5)}`,
                        initialExpiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
                      });
                      setProductFormOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {productFormOpen ? 'Close Form' : 'List New Product'}
                  </button>
                )}
              </div>

              {productFormOpen && (
                <form onSubmit={handleSaveProduct} className="glass-panel rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {editingProductId ? 'Edit Product Details' : 'List New Product on Store Web & Mobile'}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Published items sync automatically to customer mobile &amp; web apps with no app update needed.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProductFormOpen(false);
                        setEditingProductId(null);
                        setProductForm(EMPTY_PRODUCT_FORM);
                      }}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">SKU *</label>
                      <input
                        required
                        value={productForm.sku}
                        onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Product Name *</label>
                      <input
                        required
                        value={productForm.name}
                        onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                        placeholder="e.g. Dolo 650mg Strip"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Brand Name *</label>
                      <input
                        required
                        value={productForm.brandName}
                        onChange={(e) => setProductForm({ ...productForm, brandName: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Category *</label>
                      <select
                        value={productForm.category}
                        onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        {PRODUCT_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Generic / Salt *</label>
                      <input
                        required
                        value={productForm.genericName}
                        onChange={(e) => setProductForm({ ...productForm, genericName: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Composition *</label>
                      <input
                        required
                        value={productForm.composition}
                        onChange={(e) => setProductForm({ ...productForm, composition: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Manufacturer *</label>
                      <input
                        required
                        value={productForm.manufacturer}
                        onChange={(e) => setProductForm({ ...productForm, manufacturer: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Dosage Form *</label>
                        <input
                          required
                          value={productForm.dosageForm}
                          onChange={(e) => setProductForm({ ...productForm, dosageForm: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Pack Size *</label>
                        <input
                          required
                          value={productForm.packSize}
                          onChange={(e) => setProductForm({ ...productForm, packSize: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Unit *</label>
                        <input
                          required
                          value={productForm.unitOfSale}
                          onChange={(e) => setProductForm({ ...productForm, unitOfSale: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">HSN *</label>
                        <input
                          required
                          value={productForm.hsnCode}
                          onChange={(e) => setProductForm({ ...productForm, hsnCode: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">GST % *</label>
                        <input
                          required
                          type="number"
                          value={productForm.gstRate}
                          onChange={(e) => setProductForm({ ...productForm, gstRate: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">MRP (₹) *</label>
                      <input
                        required
                        type="number"
                        step="0.01"
                        value={productForm.mrp}
                        onChange={(e) => setProductForm({ ...productForm, mrp: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Retail Price (₹) *</label>
                      <input
                        required
                        type="number"
                        step="0.01"
                        value={productForm.retailPrice}
                        onChange={(e) => setProductForm({ ...productForm, retailPrice: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Wholesale Price (₹) *</label>
                      <input
                        required
                        type="number"
                        step="0.01"
                        value={productForm.wholesalePrice}
                        onChange={(e) => setProductForm({ ...productForm, wholesalePrice: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">PTR Rate (₹) *</label>
                      <input
                        required
                        type="number"
                        step="0.01"
                        value={productForm.ptrRate}
                        onChange={(e) => setProductForm({ ...productForm, ptrRate: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Purchase Rate (₹) *</label>
                      <input
                        required
                        type="number"
                        step="0.01"
                        value={productForm.purchaseRate}
                        onChange={(e) => setProductForm({ ...productForm, purchaseRate: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    {!editingProductId && (
                      <>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Initial Stock Qty</label>
                          <input
                            type="number"
                            min={0}
                            value={productForm.initialStockQty}
                            onChange={(e) => setProductForm({ ...productForm, initialStockQty: e.target.value })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Initial Expiry Date</label>
                          <input
                            type="date"
                            value={productForm.initialExpiryDate}
                            onChange={(e) => setProductForm({ ...productForm, initialExpiryDate: e.target.value })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Product Image URL</label>
                      <input
                        value={productForm.imageUrl}
                        onChange={(e) => setProductForm({ ...productForm, imageUrl: e.target.value })}
                        placeholder="/api/uploads/products/... or https://..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingProductImg ? 'Uploading...' : 'Upload Product Photo'}
                        <input type="file" accept="image/*" onChange={handleProductImageUpload} className="hidden" />
                      </label>
                      {productForm.imageUrl && (
                        <img
                          src={resolveMediaUrl(productForm.imageUrl)}
                          alt="Preview"
                          className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-contain p-1"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Description</label>
                    <input
                      value={productForm.description}
                      onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                      placeholder="Short therapeutic / usage description"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={productForm.prescriptionRequired}
                        onChange={(e) => setProductForm({ ...productForm, prescriptionRequired: e.target.checked })}
                      />
                      Prescription Required (Rx)
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={productForm.coldChain}
                        onChange={(e) => setProductForm({ ...productForm, coldChain: e.target.checked })}
                      />
                      Cold Chain (2°C–8°C)
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={productForm.isFeatured}
                        onChange={(e) => setProductForm({ ...productForm, isFeatured: e.target.checked })}
                      />
                      Featured on Home
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={productForm.isActive}
                        onChange={(e) => setProductForm({ ...productForm, isActive: e.target.checked })}
                      />
                      Visible on Storefront
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProduct || uploadingProductImg}
                    className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
                  >
                    {savingProduct
                      ? 'Saving...'
                      : editingProductId
                        ? 'Save Product Changes'
                        : 'Publish Product Live'}
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {catalogProducts.map((p) => (
                  <div key={p.id} className="glass-panel rounded-3xl p-4 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <img
                        src={resolveMediaUrl(p.imageUrl) || '/logo.jpg'}
                        alt={p.name}
                        className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200/80 bg-white object-contain p-1.5"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm text-slate-900 truncate">{p.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {p.isActive ? 'LIVE' : 'HIDDEN'}
                          </span>
                          {p.isFeatured && (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                              FEATURED
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {p.sku} • {p.category} • {p.packSize}
                        </p>
                        <p className="text-xs font-medium text-slate-800 mt-1">
                          Retail ₹{p.retailPrice} • MRP ₹{p.mrp} • Wholesale ₹{p.wholesalePrice} • Stock: {p.availableStock ?? 0}
                        </p>
                      </div>
                    </div>

                    {['SUPER_ADMIN', 'MANAGER', 'INVENTORY_STAFF'].includes(role) && (
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProductId(p.id);
                            setProductForm({
                              ...EMPTY_PRODUCT_FORM,
                              sku: p.sku,
                              name: p.name,
                              brandName: p.brandName,
                              genericName: p.genericName,
                              composition: p.composition,
                              manufacturer: p.manufacturer,
                              category: p.category,
                              dosageForm: p.dosageForm,
                              packSize: p.packSize,
                              unitOfSale: p.unitOfSale,
                              hsnCode: p.hsnCode,
                              gstRate: String(p.gstRate ?? 12),
                              mrp: String(p.mrp),
                              purchaseRate: String(p.purchaseRate),
                              ptrRate: String(p.ptrRate),
                              retailPrice: String(p.retailPrice),
                              wholesalePrice: String(p.wholesalePrice),
                              imageUrl: p.imageUrl || '',
                              description: p.description || '',
                              storageConditions: p.storageConditions || '',
                              prescriptionRequired: Boolean(p.prescriptionRequired),
                              scheduleCategory: p.scheduleCategory || 'OTC',
                              coldChain: Boolean(p.coldChain),
                              isFeatured: Boolean(p.isFeatured),
                              isActive: Boolean(p.isActive),
                            });
                            setProductFormOpen(true);
                          }}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleProductActive(p)}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {p.isActive ? 'Hide' : 'Show'}
                        </button>
                        {['SUPER_ADMIN', 'MANAGER'].includes(role) && (
                          <button
                            type="button"
                            onClick={() => deleteCatalogProduct(p)}
                            className="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'banners' && (
            <div className="space-y-6">
              <div className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Mobile Store Notification Bar Color</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Updates the Android Customer App status &amp; notification bar live without updating the app.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="color"
                    value={mobileStatusBarColor}
                    onChange={(e) => setMobileStatusBarColor(e.target.value.toUpperCase())}
                    className="h-9 w-12 cursor-pointer rounded-xl border border-slate-200 bg-white p-0.5"
                    aria-label="Notification bar color picker"
                  />
                  <input
                    type="text"
                    value={mobileStatusBarColor}
                    onChange={(e) => setMobileStatusBarColor(e.target.value)}
                    className="w-28 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono"
                    placeholder="#EBDEFA"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={mobileLightIcons}
                      onChange={(e) => setMobileLightIcons(e.target.checked)}
                    />
                    Dark Status Icons
                  </label>
                  <button
                    type="button"
                    disabled={savingTheme}
                    onClick={async () => {
                      setError('');
                      setSavingTheme(true);
                      try {
                        const res = await adminApiFetch('/admin/theme', {
                          method: 'PATCH',
                          body: JSON.stringify({
                            statusBarColor: mobileStatusBarColor,
                            lightStatusBarIcons: mobileLightIcons,
                          }),
                        });
                        setMobileStatusBarColor(res.statusBarColor);
                        setMobileLightIcons(res.lightStatusBarIcons);
                        setMessage(`Mobile notification bar updated live to ${res.statusBarColor}`);
                      } catch (err: any) {
                        setError(err.message);
                      } finally {
                        setSavingTheme(false);
                      }
                    }}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {savingTheme ? 'Applying...' : 'Apply Live'}
                  </button>
                </div>
              </div>

              <div className="glass-panel rounded-3xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                      <Bell className="h-4 w-4 text-emerald-600" />
                      Send Mobile Offer &amp; Deal Notification
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pushes an instant alert directly to customers&apos; Android phones and the in-app Deals tray.
                    </p>
                  </div>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError('');
                    setMessage('');
                    setSendingOfferNotif(true);
                    try {
                      const res = await adminApiFetch('/admin/offer-notifications', {
                        method: 'POST',
                        body: JSON.stringify({
                          title: offerNotifForm.title,
                          body: offerNotifForm.body,
                          badge: offerNotifForm.badge || 'OFFER ALERT',
                          promoCode: offerNotifForm.promoCode || null,
                          targetStorefront: offerNotifForm.targetStorefront,
                          category: offerNotifForm.category || null,
                        }),
                      });
                      setOfferNotifForm({
                        title: '',
                        body: '',
                        badge: 'OFFER ALERT',
                        promoCode: '',
                        targetStorefront: 'ALL',
                        category: '',
                      });
                      setMessage(
                        `Offer notification pushed to mobile apps (${res.recipientsCount ?? 0} registered customer accounts + active app devices)!`
                      );
                      loadTab('banners');
                    } catch (err: any) {
                      setError(err.message);
                    } finally {
                      setSendingOfferNotif(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Notification Title *</label>
                      <input
                        type="text"
                        required
                        value={offerNotifForm.title}
                        onChange={(e) => setOfferNotifForm({ ...offerNotifForm, title: e.target.value })}
                        placeholder="e.g. Weekend Baby Care Flash Sale!"
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Promo Code (Optional)</label>
                      <input
                        type="text"
                        value={offerNotifForm.promoCode}
                        onChange={(e) => setOfferNotifForm({ ...offerNotifForm, promoCode: e.target.value.toUpperCase() })}
                        placeholder="e.g. SUBH10"
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs font-mono focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Target Store</label>
                        <select
                          value={offerNotifForm.targetStorefront}
                          onChange={(e) =>
                            setOfferNotifForm({ ...offerNotifForm, targetStorefront: e.target.value as any })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-2.5 py-2 text-xs focus:outline-none"
                        >
                          <option value="ALL">All Customers</option>
                          <option value="RETAIL">Retail Only</option>
                          <option value="WHOLESALE">Wholesale Only</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Category Link</label>
                        <select
                          value={offerNotifForm.category}
                          onChange={(e) => setOfferNotifForm({ ...offerNotifForm, category: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-2.5 py-2 text-xs focus:outline-none"
                        >
                          <option value="">All Categories</option>
                          {PRODUCT_CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Offer Details Message *</label>
                    <input
                      type="text"
                      required
                      value={offerNotifForm.body}
                      onChange={(e) => setOfferNotifForm({ ...offerNotifForm, body: e.target.value })}
                      placeholder="e.g. Flat 15% off Pampers, Cerelac & Sebamed + Free Delivery above ₹149"
                      className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="submit"
                      disabled={sendingOfferNotif}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {sendingOfferNotif ? 'Sending...' : 'Send Notification to Mobile Apps'}
                    </button>
                  </div>
                </form>

                {offerNotifications.length > 0 && (
                  <div className="pt-3 border-t border-slate-200/70 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Recent Mobile Offer Alerts ({offerNotifications.length})
                    </div>
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {offerNotifications.map((n) => (
                        <div
                          key={n.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/70 bg-white/80 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900">{n.title}</span>
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                {n.targetStorefront}
                              </span>
                              {n.promoCode && (
                                <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-mono font-semibold text-white">
                                  {n.promoCode}
                                </span>
                              )}
                              {n.category && (
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                                  {n.category}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 mt-0.5">{n.body}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminApiFetch(`/admin/offer-notifications/${n.id}`, { method: 'DELETE' });
                                loadTab('banners');
                              } catch (err: any) {
                                setError(err.message);
                              }
                            }}
                            className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                          >
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleSaveBanner} className="glass-panel rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {editingBannerId ? 'Edit Promotional Banner' : 'Add Promotional Banner'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Changes publish immediately to the Storefront hero slider.
                    </p>
                  </div>
                  {editingBannerId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBannerId(null);
                        setBannerForm(EMPTY_BANNER_FORM);
                      }}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Offer Headline (Optional)</label>
                    <input
                      type="text"
                      value={bannerForm.title}
                      onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
                      placeholder="Leave empty for image-only banner"
                      className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Eyebrow Badge (Optional)</label>
                    <input
                      type="text"
                      value={bannerForm.badge}
                      onChange={(e) => setBannerForm({ ...bannerForm, badge: e.target.value })}
                      placeholder="e.g. LIMITED OFFER • CODE SUBH10"
                      className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Subtitle / Offer Details</label>
                    <input
                      type="text"
                      value={bannerForm.subtitle}
                      onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })}
                      placeholder="Concise description displayed under the headline"
                      className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Banner Image URL or Upload</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={bannerForm.imageUrl}
                        onChange={(e) => setBannerForm({ ...bannerForm, imageUrl: e.target.value })}
                        placeholder="/banners/promo-retail-savings.jpg or https://..."
                        className="flex-1 rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingBanner ? 'Uploading...' : 'Upload'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleBannerFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">CTA Label</label>
                      <input
                        type="text"
                        value={bannerForm.ctaLabel}
                        onChange={(e) => setBannerForm({ ...bannerForm, ctaLabel: e.target.value })}
                        placeholder="Shop Now"
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Slide Order</label>
                      <input
                        type="number"
                        min={0}
                        value={bannerForm.sortOrder}
                        onChange={(e) => setBannerForm({ ...bannerForm, sortOrder: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bannerForm.isActive}
                          onChange={(e) => setBannerForm({ ...bannerForm, isActive: e.target.checked })}
                          className="rounded border-slate-300"
                        />
                        Active
                      </label>
                    </div>
                  </div>
                </div>

                {bannerForm.imageUrl && (
                  <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-2">
                    <img src={bannerForm.imageUrl} alt="Preview" className="max-h-48 w-full object-contain mx-auto" />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="submit"
                    disabled={uploadingBanner}
                    className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
                  >
                    {editingBannerId ? 'Save Banner Changes' : 'Publish Promotional Banner'}
                  </button>
                  {!editingBannerId && (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notifyMobileOnBanner}
                        onChange={(e) => setNotifyMobileOnBanner(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Also send notification alert to Customer Mobile App
                    </label>
                  )}
                </div>
              </form>

              <div className="space-y-3">
                {banners.length === 0 ? (
                  <div className="glass-panel rounded-3xl p-8 text-center text-sm text-slate-500">
                    No promotional banners configured yet.
                  </div>
                ) : (
                  banners.map((b) => (
                    <div key={b.id} className="glass-panel rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <img
                          src={b.imageUrl}
                          alt={b.title || 'Banner'}
                          className="h-16 w-28 shrink-0 rounded-xl border border-slate-200/70 object-contain bg-white p-1"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-slate-900 truncate">{b.title || 'Image-Only Banner'}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                b.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {b.isActive ? 'ACTIVE' : 'HIDDEN'}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              Order #{b.sortOrder}
                            </span>
                          </div>
                          {b.subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{b.subtitle}</p>}
                          {b.badge && <p className="text-[11px] font-medium text-indigo-700 mt-0.5">{b.badge}</p>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBannerId(b.id);
                            setBannerForm({
                              title: b.title,
                              subtitle: b.subtitle || '',
                              badge: b.badge || '',
                              imageUrl: b.imageUrl,
                              ctaLabel: b.ctaLabel || '',
                              ctaLink: b.ctaLink || '#catalogue',
                              sortOrder: b.sortOrder ?? 0,
                              isActive: b.isActive,
                            });
                          }}
                          className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white transition"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBannerActive(b)}
                          className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white transition"
                        >
                          {b.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {b.isActive ? 'Hide' : 'Show'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteBanner(b)}
                          className="flex items-center gap-1 rounded-xl border border-red-200 bg-red-50/80 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'dashboard' && kpis && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <KpiCard label="Today's Orders" value={kpis.todayOrdersCount} />
              <KpiCard label="Today's Revenue" value={`₹${kpis.todaySalesValue}`} />
              <KpiCard label="Retail / Wholesale" value={`₹${kpis.retailSales} / ₹${kpis.wholesaleSales}`} />
              <KpiCard label="Pending Prescriptions" value={kpis.pendingPrescriptions} accent="amber" />
              <KpiCard label="Awaiting Packing" value={kpis.awaitingPacking} />
              <KpiCard label="Out for Delivery" value={kpis.outForDelivery} />
              <KpiCard label="Near-Expiry Batches" value={kpis.nearExpiryBatches} accent="amber" />
              <KpiCard label="B2B Receivables" value={`₹${kpis.outstandingReceivables}`} />
            </div>
          )}

          {tab === 'prescriptions' && (
            <div className="space-y-3">
              {prescriptions.length === 0 ? (
                <div className="glass-panel rounded-3xl p-8 text-center text-sm text-slate-500">
                  No prescriptions in the verification queue.
                </div>
              ) : (
                prescriptions.map((rx) => (
                  <div key={rx.id} className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900">
                          {rx.user?.name} ({rx.user?.mobile})
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          {rx.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Doctor: {rx.doctorName || 'N/A'} • Order: {rx.order?.orderNumber || 'Standalone'} • File: {rx.fileUrl}
                      </p>
                      {rx.order?.items && (
                        <p className="text-xs text-slate-700 mt-1">
                          Items: {rx.order.items.map((i: any) => `${i.product.name} (${i.product.scheduleCategory})`).join(', ')}
                        </p>
                      )}
                    </div>
                    {['UPLOADED', 'UNDER_REVIEW'].includes(rx.status) && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => verifyRx(rx.id, 'APPROVED')}
                          className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => verifyRx(rx.id, 'REJECTED')}
                          className="rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'inventory' && (
            <div className="space-y-4">
              {/* Filter & Add Toolbar */}
              <div className="glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadTab('inventory');
                  }}
                  className="flex flex-1 flex-wrap items-center gap-2.5 min-w-0 w-full sm:w-auto sm:min-w-[240px]"
                >
                  <div className="relative flex-1 min-w-[160px]">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      placeholder="Search product, SKU, batch #, rack, supplier..."
                      className="w-full rounded-xl border border-slate-200 bg-white/85 pl-8 pr-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <select
                    value={batchStatusFilter}
                    onChange={(e) => setBatchStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs text-slate-700 focus:outline-none"
                  >
                    <option value="">All Statuses</option>
                    {BATCH_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    Filter
                  </button>
                </form>

                {canEditInventory && (
                  <button
                    type="button"
                    onClick={() => (batchFormOpen ? setBatchFormOpen(false) : openNewBatchForm())}
                    className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
                  >
                    {batchFormOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {batchFormOpen ? 'Close Editor' : 'Add New Batch'}
                  </button>
                )}
              </div>

              {/* Add / Edit Batch Form */}
              {batchFormOpen && canEditInventory && (
                <form onSubmit={handleSaveBatch} className="glass-panel rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {editingBatchId ? `Edit Batch ${batchForm.batchNumber}` : 'Add FEFO Inventory Batch'}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Edit stock counts, expiry dates, rack placement, pricing, and status with full audit logging.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBatchFormOpen(false);
                        setEditingBatchId(null);
                        setBatchForm(EMPTY_BATCH_FORM);
                      }}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Product</label>
                      {editingBatchId ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2 text-xs font-semibold text-slate-800">
                          {inventoryProducts.find((p) => p.id === batchForm.productId)?.name ||
                            batches.find((b) => b.id === editingBatchId)?.product?.name ||
                            'Selected Product'}
                        </div>
                      ) : (
                        <select
                          required
                          value={batchForm.productId}
                          onChange={(e) => applyProductDefaultsToBatch(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        >
                          <option value="" disabled>
                            Select product...
                          </option>
                          {inventoryProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.sku})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Batch Number</label>
                      <input
                        type="text"
                        required
                        value={batchForm.batchNumber}
                        onChange={(e) => setBatchForm({ ...batchForm, batchNumber: e.target.value })}
                        placeholder="e.g. B2026-01"
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs font-mono focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Status</label>
                      <select
                        value={batchForm.status}
                        onChange={(e) =>
                          setBatchForm({
                            ...batchForm,
                            status: e.target.value as (typeof BATCH_STATUS_OPTIONS)[number],
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      >
                        {BATCH_STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Mfg Date</label>
                      <input
                        type="date"
                        value={batchForm.mfgDate}
                        onChange={(e) => setBatchForm({ ...batchForm, mfgDate: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Expiry Date (FEFO)</label>
                      <input
                        type="date"
                        required
                        value={batchForm.expiryDate}
                        onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Rack Location</label>
                      <input
                        type="text"
                        required
                        value={batchForm.rackLocation}
                        onChange={(e) => setBatchForm({ ...batchForm, rackLocation: e.target.value })}
                        placeholder="e.g. R1-S2"
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Cold Chain</label>
                      <select
                        value={batchForm.coldChainStatus}
                        onChange={(e) =>
                          setBatchForm({
                            ...batchForm,
                            coldChainStatus: e.target.value as 'AMBIENT' | 'COLD_2_8C',
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      >
                        <option value="AMBIENT">AMBIENT</option>
                        <option value="COLD_2_8C">COLD_2_8C (2°C - 8°C)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        {editingBatchId ? 'Available Qty' : 'Qty Received'}
                      </label>
                      <input
                        type="number"
                        min={editingBatchId ? 0 : 1}
                        required
                        value={batchForm.qtyAvailable}
                        onChange={(e) => setBatchForm({ ...batchForm, qtyAvailable: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    {editingBatchId && (
                      <>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Reserved Qty</label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={batchForm.qtyReserved}
                            onChange={(e) => setBatchForm({ ...batchForm, qtyReserved: e.target.value })}
                            className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Damaged Qty</label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={batchForm.qtyDamaged}
                            onChange={(e) => setBatchForm({ ...batchForm, qtyDamaged: e.target.value })}
                            className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                          />
                        </div>
                      </>
                    )}

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">MRP (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={batchForm.mrp}
                        onChange={(e) => setBatchForm({ ...batchForm, mrp: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Purchase Rate (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={batchForm.purchaseRate}
                        onChange={(e) => setBatchForm({ ...batchForm, purchaseRate: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">PTR Rate (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={batchForm.ptrRate}
                        onChange={(e) => setBatchForm({ ...batchForm, ptrRate: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">GST Rate (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="28"
                        required
                        value={batchForm.taxRate}
                        onChange={(e) => setBatchForm({ ...batchForm, taxRate: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Supplier Name</label>
                      <input
                        type="text"
                        value={batchForm.supplierName}
                        onChange={(e) => setBatchForm({ ...batchForm, supplierName: e.target.value })}
                        placeholder="Optional supplier"
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Purchase Invoice #</label>
                      <input
                        type="text"
                        value={batchForm.purchaseInvoiceNo}
                        onChange={(e) => setBatchForm({ ...batchForm, purchaseInvoiceNo: e.target.value })}
                        placeholder="Optional invoice #"
                        className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>

                    {editingBatchId && (
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Audit Note / Reason</label>
                        <input
                          type="text"
                          value={batchForm.reason}
                          onChange={(e) => setBatchForm({ ...batchForm, reason: e.target.value })}
                          placeholder="Reason for inventory adjustment (optional)"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={savingBatch}
                      className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
                    >
                      {savingBatch ? 'Saving...' : editingBatchId ? 'Save Batch Changes' : 'Create Batch'}
                    </button>
                  </div>
                </form>
              )}

              {/* FEFO Batch Table */}
              <div className="glass-panel rounded-3xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/40 border-b border-slate-200/60 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Product</th>
                      <th className="px-3 py-3 font-medium">Batch</th>
                      <th className="px-3 py-3 font-medium">Expiry (FEFO)</th>
                      <th className="px-3 py-3 font-medium">Rack</th>
                      <th className="px-3 py-3 font-medium">Available</th>
                      <th className="px-3 py-3 font-medium">Reserved</th>
                      <th className="px-3 py-3 font-medium">Rates &amp; GST</th>
                      <th className="px-3 py-3 font-medium">Status</th>
                      {canEditInventory && <th className="px-4 py-3 font-medium text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50">
                    {batches.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canEditInventory ? 9 : 8}
                          className="px-4 py-8 text-center text-slate-500"
                        >
                          No inventory batches match your filter.
                        </td>
                      </tr>
                    ) : (
                      batches.map((b) => (
                        <tr key={b.id} className="hover:bg-white/50 transition">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{b.product?.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {b.product?.sku} • {b.product?.packSize}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-mono text-slate-700">{b.batchNumber}</div>
                            <div className="text-[10px] text-slate-500">
                              {b.coldChainStatus === 'COLD_2_8C' ? 'Cold 2–8°C' : 'Ambient'}
                              {b.supplierName ? ` • ${b.supplierName}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                            <div>{new Date(b.expiryDate).toLocaleDateString()}</div>
                            {b.mfgDate && (
                              <div className="text-[10px] text-slate-400">
                                Mfg {new Date(b.mfgDate).toLocaleDateString()}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 font-medium text-slate-700">{b.rackLocation}</td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              {canEditInventory && (
                                <button
                                  type="button"
                                  onClick={() => quickAdjustStock(b, -1)}
                                  disabled={b.qtyAvailable <= 0}
                                  title="Decrease available stock by 1"
                                  className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                              )}
                              <span className="min-w-[2rem] text-center font-semibold text-emerald-700">
                                {b.qtyAvailable}
                              </span>
                              {canEditInventory && (
                                <button
                                  type="button"
                                  onClick={() => quickAdjustStock(b, 1)}
                                  title="Increase available stock by 1"
                                  className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-amber-700">
                            {b.qtyReserved}
                            {b.qtyDamaged > 0 && (
                              <div className="text-[10px] text-red-600">Dmg: {b.qtyDamaged}</div>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                            <div>MRP ₹{b.mrp}</div>
                            <div className="text-[10px] text-slate-400">
                              PTR ₹{b.ptrRate} • GST {b.taxRate ?? b.product?.gstRate ?? 12}%
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            {canEditInventory ? (
                              <select
                                value={b.status}
                                onChange={(e) => quickChangeBatchStatus(b, e.target.value)}
                                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold focus:outline-none ${
                                  b.status === 'SALEABLE'
                                    ? 'border-emerald-200 bg-emerald-100/90 text-emerald-800'
                                    : b.status === 'NEAR_EXPIRY'
                                      ? 'border-amber-200 bg-amber-100/90 text-amber-800'
                                      : 'border-red-200 bg-red-100/90 text-red-800'
                                }`}
                              >
                                {BATCH_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  b.status === 'NEAR_EXPIRY'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {b.status}
                              </span>
                            )}
                          </td>
                          {canEditInventory && (
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditBatchForm(b)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-white transition"
                                >
                                  <Pencil className="h-3 w-3" /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteBatch(b)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50/80 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100 transition"
                                >
                                  <Trash2 className="h-3 w-3" /> Delete
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'wholesale' && (
            <div className="space-y-3">
              {buyers.length === 0 ? (
                <div className="glass-panel rounded-3xl p-8 text-center text-sm text-slate-500">
                  No wholesale buyer applications pending or registered.
                </div>
              ) : (
                buyers.map((b) => (
                  <div key={b.id} className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900">{b.businessName}</span>
                        <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                          {b.kycStatus}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        GSTIN: {b.gstin} • DL: {b.drugLicenceNumber} • {b.deliveryArea} ({b.pinCode})
                      </p>
                      <p className="text-xs text-slate-700 mt-0.5">
                        Credit Limit: ₹{b.creditLimit} • Outstanding: ₹{b.outstandingBalance}
                      </p>
                    </div>
                    {b.kycStatus === 'PENDING' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => reviewWholesale(b.id, 'APPROVED')}
                          className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                        >
                          Approve KYC &amp; ₹1.5L Credit
                        </button>
                        <button
                          onClick={() => reviewWholesale(b.id, 'REJECTED')}
                          className="rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-3">
              {orders.length === 0 ? (
                <div className="glass-panel rounded-3xl p-8 text-center text-sm text-slate-500">
                  No active orders awaiting fulfillment.
                </div>
              ) : (
                orders.map((o) => (
                  <div key={o.id} className="glass-panel rounded-3xl p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900">{o.orderNumber}</span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {o.storefront}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          {o.status}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900">₹{o.grandTotal}</div>
                    </div>
                    <p className="text-xs text-slate-500">
                      Customer: {o.user?.name} • Rx: {o.prescriptionStatus} • Delivery: {o.deliveryStatus}
                      {o.rider ? ` • Partner: ${o.rider.name} (${o.rider.mobile})` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {['CONFIRMED', 'PRESCRIPTION_PENDING', 'PRESCRIPTION_APPROVED'].includes(o.status) && (
                        <button
                          onClick={() => packOrder(o.id)}
                          className="rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 transition"
                        >
                          Pack Order (FEFO)
                        </button>
                      )}
                      {o.status === 'PACKED' && riders.length > 0 && (
                        <select
                          onChange={(e) => assignRider(o.id, e.target.value)}
                          defaultValue=""
                          className="rounded-xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs focus:outline-none"
                        >
                          <option value="">Assign Courier...</option>
                          {riders.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                              {r.staffProfile?.vehicleType ? ` • ${r.staffProfile.vehicleType}` : ''}
                              {r.staffProfile?.isAvailableForDispatch === false ? ' (Unavailable)' : ''}
                            </option>
                          ))}
                        </select>
                      )}
                      {!o.invoice && ['PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(o.status) && (
                        <button
                          onClick={() => generateInvoice(o.id)}
                          className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
                        >
                          Generate GST Invoice
                        </button>
                      )}
                      {o.status === 'DISPATCHED' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenTrackMaps((prev) => ({ ...prev, [o.id]: !prev[o.id] }))
                            }
                            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition"
                          >
                            {openTrackMaps[o.id] ? 'Hide Rider Map' : 'Track Rider Map'}
                          </button>
                          <button
                            onClick={() => updateDelivery(o.id, 'OUT_FOR_DELIVERY')}
                            className="rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 transition"
                          >
                            Mark Out for Delivery
                          </button>
                        </>
                      )}
                      {o.status === 'OUT_FOR_DELIVERY' && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenTrackMaps((prev) => ({ ...prev, [o.id]: !prev[o.id] }))
                            }
                            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                          >
                            {openTrackMaps[o.id] ? 'Hide Live Map' : 'View Live Map'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void pingRiderGps(o.id)}
                            className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 transition"
                          >
                            Share Live GPS
                          </button>
                          <input
                            type="text"
                            placeholder="Delivery OTP"
                            value={otpInputs[o.id] || ''}
                            onChange={(e) => setOtpInputs({ ...otpInputs, [o.id]: e.target.value })}
                            className="w-28 rounded-xl border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs focus:outline-none"
                          />
                          <button
                            onClick={() => updateDelivery(o.id, 'DELIVERED')}
                            className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                          >
                            Confirm Delivered
                          </button>
                        </div>
                      )}
                    </div>
                    {openTrackMaps[o.id] && <AdminLiveTrackingPanel orderId={o.id} />}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'staff' && (
            <div className="space-y-5">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <KpiCard label="Total Team Members" value={staffMembers.length} />
                <KpiCard
                  label="Delivery Partners"
                  value={staffMembers.filter((m) => m.role === 'DELIVERY_STAFF').length}
                />
                <KpiCard
                  label="Dispatch Ready"
                  value={
                    staffMembers.filter(
                      (m) =>
                        m.role === 'DELIVERY_STAFF' &&
                        m.status === 'ACTIVE' &&
                        (m.staffProfile?.isAvailableForDispatch ?? true)
                    ).length
                  }
                />
                <KpiCard
                  label="Pharmacists & Ops Staff"
                  value={staffMembers.filter((m) => m.role !== 'DELIVERY_STAFF').length}
                />
              </div>

              {/* Filters & Actions Toolbar */}
              <div className="glass-panel rounded-3xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'ALL', label: 'All Team' },
                        { id: 'DELIVERY', label: 'Delivery Partners' },
                        { id: 'STAFF', label: 'Internal Staff' },
                      ] as const
                    ).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setStaffGroupFilter(g.id);
                          setTimeout(() => {
                            void adminApiFetch(
                              `/admin/staff?${new URLSearchParams({
                                ...(g.id !== 'ALL' ? { group: g.id } : {}),
                                ...(staffSearch.trim() ? { q: staffSearch.trim() } : {}),
                                ...(staffStatusFilter ? { status: staffStatusFilter } : {}),
                              }).toString()}`
                            ).then((res) => setStaffMembers(res.members || []));
                          }, 0);
                        }}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          staffGroupFilter === g.id
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'border border-slate-200 bg-white/80 text-slate-600 hover:bg-white'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openNewStaffForm('DELIVERY_STAFF')}
                      className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                    >
                      <Bike className="h-3.5 w-3.5" /> Add Delivery Partner
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewStaffForm('PHARMACIST')}
                      className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Staff Member
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadTab('staff');
                  }}
                  className="flex flex-wrap items-center gap-2.5"
                >
                  <div className="relative flex-1 min-w-[160px] w-full sm:w-auto">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={staffSearch}
                      onChange={(e) => setStaffSearch(e.target.value)}
                      placeholder="Search name, mobile, email, emp code, vehicle #, agency, PIN zone..."
                      className="w-full rounded-xl border border-slate-200 bg-white/85 pl-8 pr-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <select
                    value={staffStatusFilter}
                    onChange={(e) => setStaffStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs text-slate-700 focus:outline-none"
                  >
                    <option value="">All Statuses</option>
                    {STAFF_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    Search
                  </button>
                </form>
              </div>

              {/* Create / Edit Full Details Form */}
              {staffFormOpen && (
                <form onSubmit={handleSaveStaff} className="glass-panel rounded-3xl p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {editingStaffId
                          ? `Edit Team Member — ${staffForm.name}`
                          : staffForm.role === 'DELIVERY_STAFF'
                            ? 'Add Delivery Partner'
                            : 'Add Staff Member'}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Manage role access, shift details, regulatory IDs, payout details, and delivery fleet configuration.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStaffFormOpen(false);
                        setEditingStaffId(null);
                        setStaffForm(EMPTY_STAFF_FORM);
                      }}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>

                  {/* Section 1: Account & Access */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      1. Account &amp; Role Access
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Full Name *</label>
                        <input
                          type="text"
                          required
                          value={staffForm.name}
                          onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                          placeholder="Full name"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Mobile Number *</label>
                        <input
                          type="text"
                          required
                          value={staffForm.mobile}
                          onChange={(e) => setStaffForm({ ...staffForm, mobile: e.target.value })}
                          placeholder="10-digit mobile"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Portal Email</label>
                        <input
                          type="email"
                          value={staffForm.email}
                          onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                          placeholder="staff@subhone.in"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          {editingStaffId ? 'Reset Password (optional)' : 'Portal Password (optional)'}
                        </label>
                        <input
                          type="password"
                          value={staffForm.password}
                          onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                          placeholder={editingStaffId ? 'Leave blank to keep existing' : 'Min 6 characters'}
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Role *</label>
                        <select
                          value={staffForm.role}
                          onChange={(e) =>
                            setStaffForm({
                              ...staffForm,
                              role: e.target.value as (typeof STAFF_ROLES)[number],
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        >
                          {STAFF_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Account Status</label>
                        <select
                          value={staffForm.status}
                          onChange={(e) =>
                            setStaffForm({
                              ...staffForm,
                              status: e.target.value as (typeof STAFF_STATUS_OPTIONS)[number],
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        >
                          {STAFF_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Verification / KYC Status</label>
                        <select
                          value={staffForm.kycStatus}
                          onChange={(e) =>
                            setStaffForm({
                              ...staffForm,
                              kycStatus: e.target.value as (typeof STAFF_KYC_OPTIONS)[number],
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        >
                          {STAFF_KYC_OPTIONS.map((kyc) => (
                            <option key={kyc} value={kyc}>
                              {kyc}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Employee / Partner Code</label>
                        <input
                          type="text"
                          value={staffForm.employeeCode}
                          onChange={(e) => setStaffForm({ ...staffForm, employeeCode: e.target.value })}
                          placeholder="e.g. SUBH-DLV-005"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs font-mono focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Employment & Shift */}
                  <div className="space-y-3 border-t border-slate-200/60 pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      2. Employment, Shift &amp; Emergency Contact
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Department</label>
                        <input
                          type="text"
                          value={staffForm.department}
                          onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })}
                          placeholder="e.g. Last-Mile Delivery"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Designation</label>
                        <input
                          type="text"
                          value={staffForm.designation}
                          onChange={(e) => setStaffForm({ ...staffForm, designation: e.target.value })}
                          placeholder="e.g. Senior Rider / Pharmacist"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Employment Type</label>
                        <select
                          value={staffForm.employmentType}
                          onChange={(e) =>
                            setStaffForm({
                              ...staffForm,
                              employmentType: e.target.value as (typeof EMPLOYMENT_TYPE_OPTIONS)[number],
                            })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        >
                          {EMPLOYMENT_TYPE_OPTIONS.map((et) => (
                            <option key={et} value={et}>
                              {et.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Shift Timing</label>
                        <input
                          type="text"
                          value={staffForm.shiftTiming}
                          onChange={(e) => setStaffForm({ ...staffForm, shiftTiming: e.target.value })}
                          placeholder="09:00 AM - 06:00 PM"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Joining Date</label>
                        <input
                          type="date"
                          value={staffForm.dateOfJoining}
                          onChange={(e) => setStaffForm({ ...staffForm, dateOfJoining: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Emergency Contact Name</label>
                        <input
                          type="text"
                          value={staffForm.emergencyContactName}
                          onChange={(e) => setStaffForm({ ...staffForm, emergencyContactName: e.target.value })}
                          placeholder="Contact person"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Emergency Contact Phone</label>
                        <input
                          type="text"
                          value={staffForm.emergencyContactPhone}
                          onChange={(e) => setStaffForm({ ...staffForm, emergencyContactPhone: e.target.value })}
                          placeholder="Emergency mobile"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Residential Address</label>
                        <input
                          type="text"
                          value={staffForm.address}
                          onChange={(e) => setStaffForm({ ...staffForm, address: e.target.value })}
                          placeholder="Area, City, Hooghly"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Identity, Regulatory & Payout */}
                  <div className="space-y-3 border-t border-slate-200/60 pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      3. Compliance, Government ID &amp; Payouts
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Government ID Type</label>
                        <select
                          value={staffForm.governmentIdType}
                          onChange={(e) => setStaffForm({ ...staffForm, governmentIdType: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        >
                          {GOV_ID_TYPE_OPTIONS.map((idType) => (
                            <option key={idType} value={idType}>
                              {idType}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Government ID Number</label>
                        <input
                          type="text"
                          value={staffForm.governmentIdNumber}
                          onChange={(e) => setStaffForm({ ...staffForm, governmentIdNumber: e.target.value })}
                          placeholder="ID / PAN / Aadhaar number"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Pharmacist Reg No (if Pharmacist)</label>
                        <input
                          type="text"
                          value={staffForm.pharmacistRegNo}
                          onChange={(e) => setStaffForm({ ...staffForm, pharmacistRegNo: e.target.value })}
                          placeholder="e.g. WBPC-45891"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Monthly Salary / Base Payout (₹)</label>
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={staffForm.baseSalaryOrPayout}
                          onChange={(e) => setStaffForm({ ...staffForm, baseSalaryOrPayout: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Bank Account Number</label>
                        <input
                          type="text"
                          value={staffForm.bankAccountNumber}
                          onChange={(e) => setStaffForm({ ...staffForm, bankAccountNumber: e.target.value })}
                          placeholder="Account number"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Bank IFSC Code</label>
                        <input
                          type="text"
                          value={staffForm.bankIfsc}
                          onChange={(e) => setStaffForm({ ...staffForm, bankIfsc: e.target.value })}
                          placeholder="e.g. SBIN0001234"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs uppercase focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">UPI ID (for instant payout)</label>
                        <input
                          type="text"
                          value={staffForm.upiId}
                          onChange={(e) => setStaffForm({ ...staffForm, upiId: e.target.value })}
                          placeholder="partner@upi"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 4: Delivery Partner & Fleet */}
                  <div className="space-y-3 border-t border-slate-200/60 pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      4. Delivery Partner Fleet &amp; Zone Assignment
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Partner Agency / Fleet</label>
                        <input
                          type="text"
                          value={staffForm.partnerAgency}
                          onChange={(e) => setStaffForm({ ...staffForm, partnerAgency: e.target.value })}
                          placeholder="e.g. SubhOne Express Fleet"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Vehicle Type</label>
                        <select
                          value={staffForm.vehicleType}
                          onChange={(e) => setStaffForm({ ...staffForm, vehicleType: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        >
                          <option value="">None / Not Applicable</option>
                          {VEHICLE_TYPE_OPTIONS.map((vt) => (
                            <option key={vt} value={vt}>
                              {vt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Vehicle Registration #</label>
                        <input
                          type="text"
                          value={staffForm.vehicleNumber}
                          onChange={(e) => setStaffForm({ ...staffForm, vehicleNumber: e.target.value })}
                          placeholder="e.g. WB-16-AG-4421"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs uppercase focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Driving Licence Number</label>
                        <input
                          type="text"
                          value={staffForm.drivingLicenceNo}
                          onChange={(e) => setStaffForm({ ...staffForm, drivingLicenceNo: e.target.value })}
                          placeholder="DL number"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Licence Expiry Date</label>
                        <input
                          type="date"
                          value={staffForm.drivingLicenceExpiry}
                          onChange={(e) => setStaffForm({ ...staffForm, drivingLicenceExpiry: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Assigned PIN Codes / Delivery Zones</label>
                        <input
                          type="text"
                          value={staffForm.assignedZones}
                          onChange={(e) => setStaffForm({ ...staffForm, assignedZones: e.target.value })}
                          placeholder="e.g. 712201, 712202, 712203, 712248"
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                      <div className="flex items-end pb-2">
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={staffForm.isAvailableForDispatch}
                            onChange={(e) =>
                              setStaffForm({ ...staffForm, isAvailableForDispatch: e.target.checked })
                            }
                            className="rounded border-slate-300"
                          />
                          Available for Dispatch
                        </label>
                      </div>
                      <div className="sm:col-span-2 lg:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Internal Notes / Remarks</label>
                        <input
                          type="text"
                          value={staffForm.notes}
                          onChange={(e) => setStaffForm({ ...staffForm, notes: e.target.value })}
                          placeholder="Cold-chain trained, evening coverage, etc."
                          className="w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={savingStaff}
                      className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
                    >
                      {savingStaff
                        ? 'Saving...'
                        : editingStaffId
                          ? 'Save All Changes'
                          : 'Create Team Member'}
                    </button>
                  </div>
                </form>
              )}

              {/* Directory Cards */}
              <div className="space-y-3">
                {staffMembers.length === 0 ? (
                  <div className="glass-panel rounded-3xl p-8 text-center text-sm text-slate-500">
                    No staff or delivery partners match your filter.
                  </div>
                ) : (
                  staffMembers.map((m) => {
                    const p = m.staffProfile || {};
                    const isDelivery = m.role === 'DELIVERY_STAFF';
                    return (
                      <div key={m.id} className="glass-panel rounded-3xl p-5 space-y-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-slate-900">{m.name}</span>
                              {p.employeeCode && (
                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                                  {p.employeeCode}
                                </span>
                              )}
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  isDelivery
                                    ? 'bg-sky-100 text-sky-800'
                                    : 'bg-indigo-100 text-indigo-800'
                                }`}
                              >
                                {m.role.replace(/_/g, ' ')}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  m.status === 'ACTIVE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {m.status}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
                                KYC: {m.kycStatus}
                              </span>
                              {isDelivery && (
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                    p.isAvailableForDispatch ?? true
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {p.isAvailableForDispatch ?? true ? 'Dispatch Ready' : 'Off-Duty'}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-3 w-3" /> {m.mobile}
                              </span>
                              {m.email && (
                                <span className="inline-flex items-center gap-1">
                                  <Mail className="h-3 w-3" /> {m.email}
                                </span>
                              )}
                              {(p.department || p.designation) && (
                                <span>
                                  {[p.designation, p.department].filter(Boolean).join(' • ')}
                                </span>
                              )}
                              {p.shiftTiming && <span>Shift: {p.shiftTiming}</span>}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditStaffForm(m)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white/85 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white transition"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit Details
                            </button>
                            {isDelivery && (
                              <button
                                type="button"
                                onClick={() => toggleStaffDispatch(m)}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white/85 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white transition"
                              >
                                <Bike className="h-3.5 w-3.5" />
                                {p.isAvailableForDispatch ?? true ? 'Set Off-Duty' : 'Set Ready'}
                              </button>
                            )}
                            {m.id !== adminUser.id && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => toggleStaffStatus(m)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white/85 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white transition"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  {m.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteStaffMember(m)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50/80 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 transition"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Delete
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-slate-200/60 pt-3 text-xs text-slate-600">
                          <div className="space-y-0.5">
                            <p className="text-[11px] font-semibold text-slate-800">Employment &amp; Contact</p>
                            <p>Type: {(p.employmentType || 'FULL_TIME').replace(/_/g, ' ')}</p>
                            <p>Address: {p.address || 'Not added'}</p>
                            <p>
                              Emergency:{' '}
                              {p.emergencyContactName || p.emergencyContactPhone
                                ? `${p.emergencyContactName || ''} ${p.emergencyContactPhone || ''}`.trim()
                                : 'Not added'}
                            </p>
                          </div>

                          <div className="space-y-0.5">
                            <p className="text-[11px] font-semibold text-slate-800">
                              {isDelivery ? 'Fleet & Delivery Zones' : 'Compliance & IDs'}
                            </p>
                            {isDelivery ? (
                              <>
                                <p>
                                  Agency / Vehicle: {p.partnerAgency || 'Direct'} •{' '}
                                  {[p.vehicleType, p.vehicleNumber].filter(Boolean).join(' ') || 'No vehicle'}
                                </p>
                                <p>
                                  Licence: {p.drivingLicenceNo || 'N/A'}
                                  {p.drivingLicenceExpiry
                                    ? ` (Exp ${new Date(p.drivingLicenceExpiry).toLocaleDateString()})`
                                    : ''}
                                </p>
                                <p>Zones: {p.assignedZones || 'All Hooghly PINs'}</p>
                              </>
                            ) : (
                              <>
                                <p>
                                  Govt ID:{' '}
                                  {p.governmentIdNumber
                                    ? `${p.governmentIdType || 'ID'}: ${p.governmentIdNumber}`
                                    : 'Not added'}
                                </p>
                                <p>Pharmacist Reg: {p.pharmacistRegNo || 'N/A'}</p>
                                <p>
                                  Joined:{' '}
                                  {p.dateOfJoining
                                    ? new Date(p.dateOfJoining).toLocaleDateString()
                                    : new Date(m.createdAt).toLocaleDateString()}
                                </p>
                              </>
                            )}
                          </div>

                          <div className="space-y-0.5">
                            <p className="text-[11px] font-semibold text-slate-800">Workload &amp; Payout</p>
                            <p>
                              {isDelivery
                                ? `Active Deliveries: ${m.assignedDeliveries?.length ?? 0} • Total Assigned: ${m._count?.assignedDeliveries ?? 0}`
                                : `Rx Verified: ${m._count?.verifiedPrescriptions ?? 0} • Deliveries: ${m._count?.assignedDeliveries ?? 0}`}
                            </p>
                            <p>
                              Payout: ₹{Number(p.baseSalaryOrPayout ?? 0).toFixed(0)}/mo
                              {p.upiId ? ` • UPI: ${p.upiId}` : ''}
                            </p>
                            <p>
                              Bank: {p.bankAccountNumber ? `${p.bankAccountNumber} (${p.bankIfsc || ''})` : 'Not added'}
                            </p>
                          </div>
                        </div>

                        {p.notes && (
                          <p className="text-[11px] text-slate-500 border-t border-slate-200/50 pt-2">
                            Note: {p.notes}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="glass-panel rounded-3xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/40 border-b border-slate-200/60 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                    <th className="px-3 py-3 font-medium">Actor</th>
                    <th className="px-3 py-3 font-medium">Action</th>
                    <th className="px-3 py-3 font-medium">Entity</th>
                    <th className="px-3 py-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {auditLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-white/50 transition">
                      <td className="px-4 py-2.5 text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{l.user?.name || 'System'}</td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-indigo-700">{l.action}</td>
                      <td className="px-3 py-2.5 text-slate-700">{l.entity}</td>
                      <td className="px-3 py-2.5 text-slate-500 truncate max-w-xs">{l.newValue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function KpiCard({ label, value, accent }: { label: string; value: string | number; accent?: 'amber' }) {
  return (
    <div
      className={`rounded-3xl p-5 backdrop-blur-xl border shadow-sm ${
        accent === 'amber'
          ? 'border-amber-200/80 bg-amber-50/70'
          : 'border-white/80 bg-white/70'
      }`}
    >
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1.5 text-xl font-semibold tracking-tight ${accent === 'amber' ? 'text-amber-900' : 'text-slate-900'}`}>
        {value}
      </div>
    </div>
  );
}
