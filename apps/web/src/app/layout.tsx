import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'SubhOne – Health & Medicine | Retail & Wholesale Pharmacy',
  description: 'Unified online medicine-commerce platform for retail pharmacy & B2B wholesale distribution in Hooghly, Howrah & Kolkata.',
  icons: {
    icon: '/logo.jpg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">{children}</body>
    </html>
  );
}
