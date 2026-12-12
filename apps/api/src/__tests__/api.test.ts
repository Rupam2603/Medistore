import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../app';
import { prisma } from '../lib/prisma';
import { hashPassword } from '../lib/password';

const app = createApp();

describe('SubhOne MediStore API - PRD Compliance & Workflows', () => {
  let retailToken = '';
  let wholesaleApprovedToken = '';
  let wholesalePendingToken = '';
  let pharmacistToken = '';
  let adminToken = '';
  let pickerToken = '';

  beforeAll(async () => {
    // Seed ephemeral staff & customer fixtures inside isolated test.db (never dev.db)
    const staffFixtures = [
      {
        name: 'Dr. Ananya Sen (Pharmacist)',
        mobile: '9830000002',
        email: 'pharmacist@subhone.in',
        passwordHash: hashPassword('Staff@123'),
        role: 'PHARMACIST',
        kycStatus: 'APPROVED',
        preferredStorefront: 'RETAIL',
      },
      {
        name: 'Ramesh Das (Picker)',
        mobile: '9830000003',
        email: 'picker@subhone.in',
        passwordHash: hashPassword('Staff@123'),
        role: 'PICKER',
        kycStatus: 'APPROVED',
        preferredStorefront: 'RETAIL',
      },
      {
        name: 'Sujoy Mondal (Rider)',
        mobile: '9830000004',
        email: 'rider@subhone.in',
        passwordHash: hashPassword('Staff@123'),
        role: 'DELIVERY_STAFF',
        kycStatus: 'APPROVED',
        preferredStorefront: 'RETAIL',
      },
    ];
    for (const s of staffFixtures) {
      await prisma.user.upsert({
        where: { mobile: s.mobile },
        update: s,
        create: s,
      });
    }

    const arjun = await prisma.user.upsert({
      where: { mobile: '9830000010' },
      update: {
        name: 'Arjun Chatterjee (Retail Customer)',
        email: 'arjun@example.com',
        passwordHash: hashPassword('Customer@123'),
        role: 'RETAIL_CUSTOMER',
        kycStatus: 'APPROVED',
        preferredStorefront: 'RETAIL',
      },
      create: {
        name: 'Arjun Chatterjee (Retail Customer)',
        mobile: '9830000010',
        email: 'arjun@example.com',
        passwordHash: hashPassword('Customer@123'),
        role: 'RETAIL_CUSTOMER',
        kycStatus: 'APPROVED',
        preferredStorefront: 'RETAIL',
        customerProfile: { create: { loyaltyPoints: 180, walletBalance: 120, referralCode: 'TESTARJUN' } },
      },
    });
    await prisma.customerProfile.upsert({
      where: { userId: arjun.id },
      update: { loyaltyPoints: 180, walletBalance: 120 },
      create: { userId: arjun.id, loyaltyPoints: 180, walletBalance: 120, referralCode: 'TESTARJUN' },
    });
    const approvedB2BUser = await prisma.user.upsert({
      where: { mobile: '9830000020' },
      update: {
        name: 'Bengal Medico Hall (Approved B2B)',
        email: 'bengalmedico@example.com',
        passwordHash: hashPassword('Customer@123'),
        role: 'WHOLESALE_BUYER',
        kycStatus: 'APPROVED',
        preferredStorefront: 'WHOLESALE',
      },
      create: {
        name: 'Bengal Medico Hall (Approved B2B)',
        mobile: '9830000020',
        email: 'bengalmedico@example.com',
        passwordHash: hashPassword('Customer@123'),
        role: 'WHOLESALE_BUYER',
        kycStatus: 'APPROVED',
        preferredStorefront: 'WHOLESALE',
      },
    });
    await prisma.wholesaleBuyer.upsert({
      where: { userId: approvedB2BUser.id },
      update: {
        businessName: 'Bengal Medico Hall',
        ownerName: 'Suman Mukherjee',
        gstin: '19AABCB1234F1Z5',
        drugLicenceNumber: 'WB-HWH-20B-10492',
        businessAddress: '42 GT Road, Howrah Maidan',
        pinCode: '712201',
        deliveryArea: 'Hooghly',
        kycStatus: 'APPROVED',
        customerCategory: 'CHEMIST',
        creditLimit: 250000,
        creditDays: 30,
      },
      create: {
        userId: approvedB2BUser.id,
        businessName: 'Bengal Medico Hall',
        ownerName: 'Suman Mukherjee',
        gstin: '19AABCB1234F1Z5',
        drugLicenceNumber: 'WB-HWH-20B-10492',
        businessAddress: '42 GT Road, Howrah Maidan',
        pinCode: '712201',
        deliveryArea: 'Hooghly',
        kycStatus: 'APPROVED',
        customerCategory: 'CHEMIST',
        creditLimit: 250000,
        creditDays: 30,
      },
    });
    const pendingB2BUser = await prisma.user.upsert({
      where: { mobile: '9830000021' },
      update: {
        name: 'Hooghly Care Pharmacy (Pending KYC)',
        email: 'hooghlycare@example.com',
        passwordHash: hashPassword('Customer@123'),
        role: 'WHOLESALE_BUYER',
        kycStatus: 'PENDING',
        preferredStorefront: 'WHOLESALE',
      },
      create: {
        name: 'Hooghly Care Pharmacy (Pending KYC)',
        mobile: '9830000021',
        email: 'hooghlycare@example.com',
        passwordHash: hashPassword('Customer@123'),
        role: 'WHOLESALE_BUYER',
        kycStatus: 'PENDING',
        preferredStorefront: 'WHOLESALE',
      },
    });
    await prisma.wholesaleBuyer.upsert({
      where: { userId: pendingB2BUser.id },
      update: {
        businessName: 'Hooghly Care Pharmacy',
        ownerName: 'Tapas Roy',
        gstin: '19AADCH5678G1Z2',
        drugLicenceNumber: 'WB-HGL-21B-88321',
        businessAddress: '18 Station Road, Chinsurah',
        pinCode: '712232',
        deliveryArea: 'Hooghly',
        kycStatus: 'PENDING',
        customerCategory: 'PHARMACY',
      },
      create: {
        userId: pendingB2BUser.id,
        businessName: 'Hooghly Care Pharmacy',
        ownerName: 'Tapas Roy',
        gstin: '19AADCH5678G1Z2',
        drugLicenceNumber: 'WB-HGL-21B-88321',
        businessAddress: '18 Station Road, Chinsurah',
        pinCode: '712232',
        deliveryArea: 'Hooghly',
        kycStatus: 'PENDING',
        customerCategory: 'PHARMACY',
      },
    });
    expect(arjun.id).toBeTruthy();

    const loginCustomer = async (mobile: string) => {
      const res = await request(app).post('/api/auth/verify-otp').send({ mobile, otp: '123456' });
      expect(res.status).toBe(200);
      expect(res.body.portal).toBe('STORE');
      return res.body.accessToken as string;
    };

    const loginAdmin = async (email: string, password: string) => {
      const res = await request(app).post('/api/auth/admin/login').send({ email, password });
      expect(res.status).toBe(200);
      expect(res.body.portal).toBe('ADMIN');
      return res.body.accessToken as string;
    };

    adminToken = await loginAdmin('owner@subhone.in', 'Admin@123');
    pharmacistToken = await loginAdmin('pharmacist@subhone.in', 'Staff@123');
    pickerToken = await loginAdmin('picker@subhone.in', 'Staff@123');
    retailToken = await loginCustomer('9830000010');
    wholesaleApprovedToken = await loginCustomer('9830000020');
    wholesalePendingToken = await loginCustomer('9830000021');
  });

  afterAll(async () => {
    await prisma.$disconnect();
    const testDbPath = path.resolve(__dirname, '../../prisma/test.db');
    for (const suffix of ['', '-journal', '-wal', '-shm']) {
      if (fs.existsSync(testDbPath + suffix)) {
        fs.unlinkSync(testDbPath + suffix);
      }
    }
  });

  it('enforces separate login systems for Admin Portal vs Store customers', async () => {
    // Admin/staff cannot log in via store OTP endpoint
    const adminOtpBlock = await request(app)
      .post('/api/auth/verify-otp')
      .send({ mobile: '9830000001', otp: '123456' });
    expect(adminOtpBlock.status).toBe(403);

    const pharmacistSendOtpBlock = await request(app)
      .post('/api/auth/send-otp')
      .send({ mobile: '9830000002' });
    expect(pharmacistSendOtpBlock.status).toBe(403);

    // Customers cannot log in via Admin Portal endpoint
    const customerAdminLoginBlock = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: 'arjun@example.com', password: 'anypassword' });
    expect(customerAdminLoginBlock.status).toBe(403);

    // Wrong password rejected for admin
    const badPassword = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: 'owner@subhone.in', password: 'wrong-password' });
    expect(badPassword.status).toBe(401);

    // Session endpoints enforce portal scope
    const adminOnStoreMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOnStoreMe.status).toBe(403);

    const storeOnAdminMe = await request(app)
      .get('/api/auth/admin/me')
      .set('Authorization', `Bearer ${retailToken}`);
    expect(storeOnAdminMe.status).toBe(403);

    // Storefront email + password login works for customers and blocks admin/staff
    const storeEmailLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'arjun@example.com', password: 'Customer@123' });
    expect(storeEmailLogin.status).toBe(200);
    expect(storeEmailLogin.body.portal).toBe('STORE');
    expect(storeEmailLogin.body.user.email).toBe('arjun@example.com');

    const adminOnStoreLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@subhone.in', password: 'Admin@123' });
    expect(adminOnStoreLogin.status).toBe(403);

    const storeWrongPass = await request(app)
      .post('/api/auth/login')
      .send({ email: 'arjun@example.com', password: 'wrong-password' });
    expect(storeWrongPass.status).toBe(401);

    // Storefront registration with email + password
    const uniqueSuffix = String(Date.now()).slice(-8);
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test Customer',
        email: `testcustomer.${uniqueSuffix}@example.com`,
        mobile: `98${uniqueSuffix}`,
        password: 'Customer@123',
        accountType: 'RETAIL_CUSTOMER',
      });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body.portal).toBe('STORE');
    expect(registerRes.body.user.role).toBe('RETAIL_CUSTOMER');
  });

  it('enforces Section 5.4 catalogue visibility rules (retail vs approved wholesale)', async () => {
    const retailRes = await request(app)
      .get('/api/catalogue/products?storefront=RETAIL')
      .set('Authorization', `Bearer ${retailToken}`);
    expect(retailRes.status).toBe(200);
    const retailProduct = retailRes.body.products[0];
    expect(retailProduct.retailPrice).toBeDefined();
    expect(retailProduct.ptrRate).toBeUndefined();
    expect(retailProduct.purchaseRate).toBeUndefined();
    expect(retailProduct.wholesalePrice).toBeUndefined();

    const pendingRes = await request(app)
      .get('/api/catalogue/products?storefront=WHOLESALE')
      .set('Authorization', `Bearer ${wholesalePendingToken}`);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.products[0].ptrRate).toBeUndefined();

    const approvedRes = await request(app)
      .get('/api/catalogue/products?storefront=WHOLESALE')
      .set('Authorization', `Bearer ${wholesaleApprovedToken}`);
    expect(approvedRes.status).toBe(200);
    expect(approvedRes.body.products[0].ptrRate).toBeDefined();
    expect(approvedRes.body.products[0].wholesalePrice).toBeDefined();
    expect(approvedRes.body.products[0].availableStock).toBeGreaterThan(0);
  });

  it('enforces RBAC: pharmacist cannot access admin financial dashboard, retail cannot switch to wholesale', async () => {
    const dashFail = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${pharmacistToken}`);
    expect(dashFail.status).toBe(403);

    const switchFail = await request(app)
      .patch('/api/auth/storefront')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ storefront: 'WHOLESALE' });
    expect(switchFail.status).toBe(403);

    // Guest can browse retail catalogue, but cannot place orders without logging in
    const guestCatalogue = await request(app).get('/api/catalogue/products?storefront=RETAIL');
    expect(guestCatalogue.status).toBe(200);
    expect(guestCatalogue.body.products.length).toBeGreaterThan(0);

    const guestOrderFail = await request(app).post('/api/orders').send({
      storefront: 'RETAIL',
      paymentMethod: 'UPI',
      deliveryAddress: {
        line1: '12 Station Road',
        city: 'Serampore',
        district: 'Hooghly',
        state: 'West Bengal',
        pinCode: '712201',
      },
    });
    expect(guestOrderFail.status).toBe(401);

    // Retail customer cannot add to WHOLESALE cart; wholesale customer cannot add to RETAIL cart
    const sampleProductId = guestCatalogue.body.products[0].id;
    const retailWholesaleCartFail = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ productId: sampleProductId, quantity: 1, storefront: 'WHOLESALE' });
    expect(retailWholesaleCartFail.status).toBe(403);

    const wholesaleRetailCartFail = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${wholesaleApprovedToken}`)
      .send({ productId: sampleProductId, quantity: 1, storefront: 'RETAIL' });
    expect(wholesaleRetailCartFail.status).toBe(403);
  });

  it('enforces FEFO batch selection, Rx compliance gate, pharmacist approval, packing, and GST invoice', async () => {
    // Find Augmentin 625 (prescriptionRequired: true)
    const searchRes = await request(app).get('/api/catalogue/products?q=Augmentin');
    const aug = searchRes.body.products[0];
    expect(aug.prescriptionRequired).toBe(true);

    // Add to retail cart
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ productId: aug.id, quantity: 2, storefront: 'RETAIL' });

    // Upload prescription
    const rxRes = await request(app)
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({
        fileUrl: 'https://example.com/rx-sample.jpg',
        fileType: 'IMAGE',
        doctorName: 'Dr. S. Roy',
        doctorRegNo: 'WBMC-44210',
      });
    expect(rxRes.status).toBe(201);
    const rxId = rxRes.body.prescription.id;

    // Place order
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({
        storefront: 'RETAIL',
        paymentMethod: 'UPI',
        prescriptionId: rxId,
        deliveryAddress: {
          line1: '12 Station Road',
          city: 'Serampore',
          district: 'Hooghly',
          state: 'West Bengal',
          pinCode: '712201',
        },
      });
    expect(orderRes.status).toBe(201);
    const order = orderRes.body.order;
    expect(order.status).toBe('PRESCRIPTION_PENDING');
    // FEFO check: must pick B101 (45 days expiry) before B202 (365 days)
    expect(order.items[0].batch.batchNumber).toContain('B101');

    // Picker tries to pack BEFORE pharmacist approval -> MUST be blocked (403)
    const packBlocked = await request(app)
      .post(`/api/orders/${order.id}/pack`)
      .set('Authorization', `Bearer ${pickerToken}`);
    expect(packBlocked.status).toBe(403);

    // Pharmacist approves prescription
    const verifyRes = await request(app)
      .post(`/api/prescriptions/${rxId}/verify`)
      .set('Authorization', `Bearer ${pharmacistToken}`)
      .send({ status: 'APPROVED', remarks: 'Valid Rx verified' });
    expect(verifyRes.status).toBe(200);

    // Now picker can pack
    const packOk = await request(app)
      .post(`/api/orders/${order.id}/pack`)
      .set('Authorization', `Bearer ${pickerToken}`);
    expect(packOk.status).toBe(200);
    expect(packOk.body.order.status).toBe('PACKED');

    // Admin generates GST invoice
    const invRes = await request(app)
      .post(`/api/invoices/generate/${order.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invRes.status).toBe(201);
    expect(invRes.body.invoice.cgst).toBeGreaterThan(0);
    expect(invRes.body.invoice.sgst).toBeGreaterThan(0);
    expect(invRes.body.invoice.igst).toBe(0);
  });

  it('allows admin to create, toggle, update, and delete promotional banners shown on the storefront', async () => {
    const publicBefore = await request(app).get('/api/catalogue/banners');
    expect(publicBefore.status).toBe(200);
    expect(publicBefore.body.banners.length).toBeGreaterThanOrEqual(3);

    // Non-admin cannot create banners
    const customerBlocked = await request(app)
      .post('/api/admin/banners')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ title: 'Blocked', imageUrl: '/banners/promo-retail-savings.jpg' });
    expect(customerBlocked.status).toBe(403);

    // Admin creates a new banner
    const created = await request(app)
      .post('/api/admin/banners')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Monsoon Immunity Offer',
        subtitle: 'Up to 20% off wellness essentials',
        badge: 'SEASONAL',
        imageUrl: '/banners/promo-wellness-care.jpg',
        sortOrder: 5,
        isActive: true,
      });
    expect(created.status).toBe(201);
    const bannerId = created.body.banner.id as string;

    // Hide the banner and confirm it disappears from public storefront endpoint
    const hidden = await request(app)
      .patch(`/api/admin/banners/${bannerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(hidden.status).toBe(200);
    expect(hidden.body.banner.isActive).toBe(false);

    const publicAfterHide = await request(app).get('/api/catalogue/banners');
    expect(publicAfterHide.body.banners.some((b: any) => b.id === bannerId)).toBe(false);

    // Delete the banner
    const deleted = await request(app)
      .delete(`/api/admin/banners/${bannerId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleted.status).toBe(200);
  });

  it('enforces the updated 17 Hooghly deliverable PIN codes', async () => {
    const allowedPins = [
      '712201', '712202', '712203', '712204', '712221', '712222', '712223',
      '712232', '712233', '712234', '712235', '712245', '712246', '712248',
      '712249', '712250', '712258',
    ];
    const areasRes = await request(app).get('/api/catalogue/delivery-areas');
    expect(areasRes.status).toBe(200);
    const dbPins = areasRes.body.areas.map((a: any) => a.pinCode).sort();
    expect(dbPins).toEqual([...allowedPins].sort());

    const oldPinRes = await request(app).get('/api/catalogue/delivery-areas?pinCode=700001');
    expect(oldPinRes.status).toBe(200);
    expect(oldPinRes.body.serviceable).toBe(false);

    // Free delivery threshold is ₹149 across all deliverable PIN codes
    expect(areasRes.body.areas.every((a: any) => a.freeDeliveryThreshold === 149)).toBe(true);

    // Cart subtotal <= 149 charges delivery; subtotal > 149 is free
    const doloRes = await request(app).get('/api/catalogue/products?q=Dolo');
    const doloId = doloRes.body.products[0].id;
    const lowCart = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ productId: doloId, quantity: 1, storefront: 'RETAIL' });
    expect(lowCart.status).toBe(200);
    expect(lowCart.body.cart.summary.deliveryCharge).toBeGreaterThan(0);

    const freeCart = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ productId: doloId, quantity: 5, storefront: 'RETAIL' });
    expect(freeCart.status).toBe(200);
    expect(freeCart.body.cart.summary.subtotal).toBeGreaterThan(149);
    expect(freeCart.body.cart.summary.deliveryCharge).toBe(0);
  });

  it('allows logged-in customers to manage profile, password, and delivery addresses', async () => {
    const updateProfile = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ name: 'Arjun C.', consentMarketing: true });
    expect(updateProfile.status).toBe(200);
    expect(updateProfile.body.user.name).toBe('Arjun C.');
    expect(updateProfile.body.user.consentMarketing).toBe(true);
    expect(updateProfile.body.user.hasPassword).toBe(true);

    const addrCreate = await request(app)
      .post('/api/auth/addresses')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({
        label: 'Home',
        line1: '18 Station Road',
        city: 'Serampore',
        district: 'Hooghly',
        pinCode: '712201',
      });
    expect(addrCreate.status).toBe(201);
    const addrId = addrCreate.body.address.id as string;
    expect(addrCreate.body.address.isDefault).toBe(true);

    const addrDel = await request(app)
      .delete(`/api/auth/addresses/${addrId}`)
      .set('Authorization', `Bearer ${retailToken}`);
    expect(addrDel.status).toBe(200);

    const wrongPwd = await request(app)
      .patch('/api/auth/password')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ currentPassword: 'wrong', newPassword: 'NewPassword@123' });
    expect(wrongPwd.status).toBe(401);

    const okPwd = await request(app)
      .patch('/api/auth/password')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ currentPassword: 'Customer@123', newPassword: 'NewPassword@123' });
    expect(okPwd.status).toBe(200);
  });

  it('reverse-geocodes GPS coordinates and checks Hooghly delivery serviceability', async () => {
    const missing = await request(app).get('/api/catalogue/reverse-geocode');
    expect(missing.status).toBe(400);

    const outOfRange = await request(app).get('/api/catalogue/reverse-geocode?lat=120&lng=88.3');
    expect(outOfRange.status).toBe(400);

    const originalFetch = global.fetch;
    try {
      global.fetch = (async () =>
        new Response(
          JSON.stringify({
            display_name: '12 Station Road, Serampore, Hooghly, West Bengal 712201, India',
            address: {
              house_number: '12',
              road: 'Station Road',
              town: 'Serampore',
              state_district: 'Hooghly',
              postcode: '712201',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const serviceableRes = await request(app).get(
        '/api/catalogue/reverse-geocode?lat=22.752&lng=88.341'
      );
      expect(serviceableRes.status).toBe(200);
      expect(serviceableRes.body.pinCode).toBe('712201');
      expect(serviceableRes.body.addressLine).toBe('12, Station Road');
      expect(serviceableRes.body.serviceable).toBe(true);
      expect(serviceableRes.body.area.freeDeliveryThreshold).toBe(149);

      global.fetch = (async () =>
        new Response(
          JSON.stringify({
            display_name: 'Park Street, Kolkata, West Bengal 700016, India',
            address: {
              road: 'Park Street',
              city: 'Kolkata',
              state_district: 'Kolkata',
              postcode: '700016',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const unserviceableRes = await request(app).get(
        '/api/catalogue/reverse-geocode?lat=22.55&lng=88.35'
      );
      expect(unserviceableRes.status).toBe(200);
      expect(unserviceableRes.body.pinCode).toBe('700016');
      expect(unserviceableRes.body.serviceable).toBe(false);

      // Even when OSM omits postcode on an inner lane, locality matching resolves the Hooghly PIN
      global.fetch = (async () =>
        new Response(
          JSON.stringify({
            display_name: 'GT Road, Mallickpara, Serampore, Hooghly, West Bengal, India',
            address: {
              road: 'GT Road',
              neighbourhood: 'Mallickpara',
              town: 'Serampore',
              state_district: 'Hooghly',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const localityFallbackRes = await request(app).get(
        '/api/catalogue/reverse-geocode?lat=22.756&lng=88.338'
      );
      expect(localityFallbackRes.status).toBe(200);
      expect(localityFallbackRes.body.pinCode).toBe('712203');
      expect(localityFallbackRes.body.serviceable).toBe(true);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('returns per-item GST and gstBreakdown in cart according to original product GST rates', async () => {
    const initialCart = await request(app)
      .get('/api/cart?storefront=RETAIL')
      .set('Authorization', `Bearer ${retailToken}`);
    for (const existingItem of initialCart.body.cart?.items ?? []) {
      await request(app)
        .patch(`/api/cart/items/${existingItem.productId}`)
        .set('Authorization', `Bearer ${retailToken}`)
        .send({ quantity: 0 });
    }

    const prodRes = await request(app).get('/api/catalogue/products?storefront=RETAIL');
    expect(prodRes.status).toBe(200);
    const products = prodRes.body.products as Array<{
      id: string;
      sku: string;
      gstRate: number;
      retailPrice: number;
    }>;
    const insulin = products.find((p) => p.sku === 'MED-LANTUS-PEN'); // 5% GST
    const cetaphil = products.find((p) => p.sku === 'SKIN-CETAPHIL-125'); // 18% GST
    expect(insulin).toBeDefined();
    expect(cetaphil).toBeDefined();

    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ productId: insulin!.id, quantity: 1, storefront: 'RETAIL' });

    const cartRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ productId: cetaphil!.id, quantity: 1, storefront: 'RETAIL' });

    expect(cartRes.status).toBe(200);
    const { items, summary } = cartRes.body.cart;
    const insulinItem = items.find((i: any) => i.sku === 'MED-LANTUS-PEN');
    const cetaphilItem = items.find((i: any) => i.sku === 'SKIN-CETAPHIL-125');
    expect(insulinItem.gstRate).toBe(5);
    expect(cetaphilItem.gstRate).toBe(18);
    expect(summary.gstBreakdown).toEqual([
      {
        gstRate: 5,
        taxableAmount: insulin!.retailPrice,
        taxAmount: Number(((insulin!.retailPrice * 5) / 100).toFixed(2)),
      },
      {
        gstRate: 18,
        taxableAmount: cetaphil!.retailPrice,
        taxAmount: Number(((cetaphil!.retailPrice * 18) / 100).toFixed(2)),
      },
    ]);
  });

  it('allows admin to create, fully edit, and delete FEFO inventory batches', async () => {
    const prodsRes = await request(app)
      .get('/api/inventory/products')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(prodsRes.status).toBe(200);
    const product = prodsRes.body.products[0];
    expect(product).toBeDefined();

    // Customer cannot edit or create inventory batches
    const forbidden = await request(app)
      .post('/api/inventory/batches')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({
        productId: product.id,
        batchNumber: 'CUST-BLOCKED',
        expiryDate: '2027-12-31',
        purchaseRate: 20,
        mrp: 35,
        ptrRate: 25,
        qtyReceived: 10,
      });
    expect(forbidden.status).toBe(403);

    const createRes = await request(app)
      .post('/api/inventory/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: product.id,
        batchNumber: 'FEFO-TEST-01',
        mfgDate: '2026-01-15',
        expiryDate: '2027-11-30',
        purchaseRate: 22,
        mrp: 36,
        ptrRate: 26,
        taxRate: 12,
        qtyReceived: 40,
        rackLocation: 'R2-B1',
        coldChainStatus: 'AMBIENT',
      });
    expect(createRes.status).toBe(201);
    const batchId = createRes.body.batch.id as string;

    const patchRes = await request(app)
      .patch(`/api/inventory/batches/${batchId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        batchNumber: 'FEFO-TEST-01-REV',
        expiryDate: '2028-02-28',
        rackLocation: 'C-09',
        qtyAvailable: 65,
        qtyReserved: 5,
        qtyDamaged: 2,
        mrp: 39.5,
        taxRate: 5,
        supplierName: 'Hooghly Pharma Distributors',
        coldChainStatus: 'COLD_2_8C',
        status: 'QUARANTINE',
        reason: 'Rack move & cold-chain update',
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.batch.batchNumber).toBe('FEFO-TEST-01-REV');
    expect(patchRes.body.batch.rackLocation).toBe('C-09');
    expect(patchRes.body.batch.qtyAvailable).toBe(65);
    expect(patchRes.body.batch.qtyReserved).toBe(5);
    expect(patchRes.body.batch.qtyDamaged).toBe(2);
    expect(patchRes.body.batch.mrp).toBe(39.5);
    expect(patchRes.body.batch.taxRate).toBe(5);
    expect(patchRes.body.batch.coldChainStatus).toBe('COLD_2_8C');
    expect(patchRes.body.batch.status).toBe('QUARANTINE');

    const delRes = await request(app)
      .delete(`/api/inventory/batches/${batchId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);
  });

  it('allows admin to create, update, filter, and delete delivery partners and staff', async () => {
    const listRes = await request(app)
      .get('/api/admin/staff?group=DELIVERY')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.members.some((m: any) => m.role === 'DELIVERY_STAFF')).toBe(true);

    const customerForbidden = await request(app)
      .get('/api/admin/staff')
      .set('Authorization', `Bearer ${retailToken}`);
    expect(customerForbidden.status).toBe(403);

    const createRes = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bikram Roy (Partner)',
        mobile: '9830099111',
        email: 'bikram.rider@subhone.in',
        password: 'Rider@123',
        role: 'DELIVERY_STAFF',
        status: 'ACTIVE',
        kycStatus: 'APPROVED',
        profile: {
          employeeCode: 'SUBH-DLV-099',
          department: 'Last-Mile Delivery',
          designation: 'Cold-Chain Rider',
          employmentType: 'PARTNER',
          shiftTiming: '10:00 AM - 08:00 PM',
          partnerAgency: 'SubhOne Express Fleet',
          vehicleType: 'BIKE',
          vehicleNumber: 'WB-16-ZZ-9911',
          drivingLicenceNo: 'WB16-2023009911',
          assignedZones: '712201, 712203',
          isAvailableForDispatch: true,
          baseSalaryOrPayout: 18500,
          upiId: 'bikram@upi',
        },
      });
    expect(createRes.status).toBe(201);
    const memberId = createRes.body.member.id as string;
    expect(createRes.body.member.staffProfile.vehicleNumber).toBe('WB-16-ZZ-9911');
    expect(createRes.body.member.passwordHash).toBeUndefined();

    const patchRes = await request(app)
      .patch(`/api/admin/staff/${memberId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'SUSPENDED',
        profile: {
          vehicleType: 'VAN',
          assignedZones: '712201, 712202, 712248',
          isAvailableForDispatch: false,
          baseSalaryOrPayout: 21000,
          notes: 'Upgraded to cold-chain van',
        },
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.member.status).toBe('SUSPENDED');
    expect(patchRes.body.member.staffProfile.vehicleType).toBe('VAN');
    expect(patchRes.body.member.staffProfile.isAvailableForDispatch).toBe(false);
    expect(patchRes.body.member.staffProfile.baseSalaryOrPayout).toBe(21000);

    const delRes = await request(app)
      .delete(`/api/admin/staff/${memberId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);
  });

  it('publishes new admin products with stock immediately to catalogue and bumps live sync version', async () => {
    const vBefore = await request(app).get('/api/catalogue/version');
    expect(vBefore.status).toBe(200);
    expect(vBefore.body.version).toBeTruthy();

    const uniqueSku = `LIVE-SYNC-${Date.now().toString().slice(-6)}`;
    const createRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: uniqueSku,
        name: 'Zincovit Live Sync Drops 30ml',
        brandName: 'Zincovit',
        genericName: 'Multivitamin & Zinc Drops',
        composition: 'Vitamin A + Zinc + Lysine',
        manufacturer: 'Apex Laboratories',
        category: 'Wellness',
        dosageForm: 'Drops',
        packSize: '30 ml',
        unitOfSale: 'bottle',
        hsnCode: '30049099',
        gstRate: 12,
        mrp: 95,
        purchaseRate: 58,
        ptrRate: 68,
        retailPrice: 82,
        wholesalePrice: 70,
        imageUrl: '/api/uploads/products/sample.jpg',
        isFeatured: true,
        isActive: true,
        initialStockQty: 40,
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.product.id as string;

    const vAfter = await request(app).get('/api/catalogue/version');
    expect(vAfter.status).toBe(200);
    expect(vAfter.body.version).not.toBe(vBefore.body.version);

    const catRes = await request(app).get(`/api/catalogue/products?q=${uniqueSku}`);
    expect(catRes.status).toBe(200);
    expect(catRes.body.products.length).toBe(1);
    expect(catRes.body.products[0].inStock).toBe(true);
    expect(catRes.body.products[0].imageUrl).toBe('/api/uploads/products/sample.jpg');

    const cleanupRes = await request(app)
      .delete(`/api/admin/products/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(cleanupRes.status).toBe(200);
  });

  it('returns default #EBDEFA mobile theme and allows live admin update', async () => {
    const getRes = await request(app).get('/api/catalogue/theme');
    expect(getRes.status).toBe(200);
    expect(getRes.body.statusBarColor).toBe('#EBDEFA');

    const patchRes = await request(app)
      .patch('/api/admin/theme')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ statusBarColor: '#EBDEFA', lightStatusBarIcons: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.statusBarColor).toBe('#EBDEFA');
    expect(patchRes.body.lightStatusBarIcons).toBe(true);
  });

  it('tracks delivery partner live GPS location, name, and contact number for active orders', async () => {
    const existingCart = await request(app)
      .get('/api/cart?storefront=RETAIL')
      .set('Authorization', `Bearer ${retailToken}`);
    for (const existingItem of existingCart.body.cart?.items ?? []) {
      await request(app)
        .patch(`/api/cart/items/${existingItem.productId}`)
        .set('Authorization', `Bearer ${retailToken}`)
        .send({ quantity: 0 });
    }

    const prodRes = await request(app).get('/api/catalogue/products?q=Dolo');
    const doloId = prodRes.body.products[0].id as string;

    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({ productId: doloId, quantity: 1, storefront: 'RETAIL' });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${retailToken}`)
      .send({
        storefront: 'RETAIL',
        paymentMethod: 'COD',
        deliveryAddress: {
          line1: '18 Station Road',
          city: 'Serampore',
          district: 'Hooghly',
          pinCode: '712203',
        },
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id as string;

    const ridersRes = await request(app)
      .get('/api/admin/riders')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ridersRes.status).toBe(200);
    const riderId = ridersRes.body.riders[0].id as string;

    const assignRes = await request(app)
      .post('/api/delivery/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId, riderId });
    expect(assignRes.status).toBe(200);

    const outRes = await request(app)
      .post(`/api/delivery/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ deliveryStatus: 'OUT_FOR_DELIVERY', lat: 22.7501, lng: 88.3402 });
    expect(outRes.status).toBe(200);

    const pingRes = await request(app)
      .post(`/api/delivery/${orderId}/location`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ lat: 22.7492, lng: 88.3385, heading: 185 });
    expect(pingRes.status).toBe(200);
    expect(pingRes.body.riderLocation.lat).toBe(22.7492);

    const trackRes = await request(app)
      .get(`/api/delivery/${orderId}/track`)
      .set('Authorization', `Bearer ${retailToken}`);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.rider.name).toBeTruthy();
    expect(trackRes.body.rider.mobile).toBeTruthy();
    expect(trackRes.body.riderLocation.lat).toBe(22.7492);
    expect(trackRes.body.riderLocation.lng).toBe(88.3385);
    expect(trackRes.body.etaMinutes).toBeGreaterThanOrEqual(2);
  });

  it('publishes new offer/deal notifications from admin and exposes them live to mobile apps', async () => {
    const createRes = await request(app)
      .post('/api/admin/offer-notifications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Weekend Baby Care Deals',
        body: 'Flat 15% off Pampers, Cerelac & Sebamed Baby essentials.',
        badge: 'FLASH DEAL',
        promoCode: 'SUBH10',
        targetStorefront: 'ALL',
        category: 'Baby Care',
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.notification.id as string;

    const feedRes = await request(app).get('/api/catalogue/offer-notifications?storefront=RETAIL');
    expect(feedRes.status).toBe(200);
    const match = (feedRes.body.notifications as any[]).find((n) => n.id === createdId);
    expect(match).toBeTruthy();
    expect(match.promoCode).toBe('SUBH10');

    const delRes = await request(app)
      .delete(`/api/admin/offer-notifications/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
  });
});
