import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AdminAuthProvider } from '@/context/AdminAuthContext';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'SubhOne Ops – Admin & Staff Operations Portal',
  description: 'Dedicated Admin and Staff Operations application for SubhOne MediStore.',
  icons: {
    icon: '/logo.jpg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-100">
        <AdminAuthProvider>
          <div
            className="min-h-screen flex flex-col flex-1"
            style={{
              backgroundImage:
                'radial-gradient(at 10% 0%, rgba(99, 102, 241, 0.08) 0px, transparent 50%), radial-gradient(at 90% 100%, rgba(15, 23, 42, 0.06) 0px, transparent 50%)',
            }}
          >
            {children}
          </div>
        </AdminAuthProvider>
      </body>
    </html>
  );
}
