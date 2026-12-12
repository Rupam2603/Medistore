# SubhOne – Health & Medicine (MediStore)

Unified online medicine-commerce platform for **Retail Pharmacy** and **Wholesale / B2B Medicine Distribution** (serving Hooghly, Howrah & Kolkata, West Bengal), built from the 51-page Product Requirements Document (PRD v1.0).

## Architecture

- **`apps/api`**: Centralized Node.js + TypeScript + Express + Prisma API (`http://localhost:4000`)
  - Single source of truth database (`apps/api/prisma/schema.prisma`, SQLite for zero-config local dev, PostgreSQL-compatible)
  - OTP + JWT authentication with rate limiting and Role-Based Access Control (RBAC)
  - **Catalogue Visibility Rules (PRD §5.4)**: Retail/Guest users never see PTR, purchase rate, margin, or unapproved wholesale prices; Wholesale buyers see PTR, custom price lists, 10+1 schemes, and exact stock only after KYC approval
  - **FEFO Inventory & Batch Management (PRD §6.3)**: Earliest-expiring saleable/near-expiry batch allocated first, negative-stock prevention, stock reservation & release on cancellation
  - **Prescription Compliance Gate (PRD §6.6, §8.1)**: Schedule H/H1/X orders cannot be packed or dispatched without Pharmacist verification
  - **GST Invoicing (PRD §6.9, §8.3)**: Intra-state CGST/SGST and inter-state IGST calculation by HSN
  - **Audit Trail (PRD §7.5)**: Logs login, price changes, stock adjustments, Rx verification, order cancellation, wholesale KYC review, and invoice generation
- **`apps/web`**: Next.js (React + TypeScript + Tailwind CSS) unified web platform (`http://localhost:3000`)
  - `/` — **Retail Storefront** (search by name/salt/composition/barcode, category filters, Rx & Cold-chain badges, PIN serviceability check, coupon `SUBH10`, prescription upload, checkout)
  - `/wholesale` — **Wholesale / B2B Portal** (GSTIN + Drug Licence KYC registration, approved trade catalogue, 10+1 scheme, credit limit & outstanding balance, credit account ordering)
  - `/orders` — **Orders & GST Invoices** (live order status, delivery OTP, cancel order, printable GST tax invoice)
  - `/admin` — **Admin & Operations Center** (Dashboard KPIs, Pharmacist Rx Queue, FEFO Batch Inventory, Wholesale KYC Approval, Order Packing & Rider Delivery, Audit Logs)

## Quick Start

```bash
# 1. Generate Prisma client, push schema, and seed demo data
npm --workspace=apps/api run db:generate
npm --workspace=apps/api run db:push
npm --workspace=apps/api run db:seed

# 2. Run API tests
npm test

# 3. Start Backend API (port 4000) and Web App (port 3000) in separate terminals
npm run dev:api
npm run dev:web
```

## Demo Accounts (OTP: `123456`)

| Role | Name | Mobile |
| :--- | :--- | :--- |
| Super Admin / Owner | Subhasis Chakraborty | `9830000001` |
| Pharmacist | Dr. Ananya Sen | `9830000002` |
| Picker | Ramesh Das | `9830000003` |
| Delivery Rider | Sujoy Mondal | `9830000004` |
| Retail Customer | Arjun Chatterjee | `9830000010` |
| Approved Wholesale Buyer | Bengal Medico Hall | `9830000020` |
| Pending Wholesale Buyer | Hooghly Care Pharmacy | `9830000021` |
