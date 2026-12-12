import type { Metadata } from 'next';
import { AdminAuthProvider } from '@/context/AdminAuthContext';

export const metadata: Metadata = {
  title: 'SubhOne Operations Portal',
  description: 'Internal operations, pharmacy compliance, inventory, and fulfillment console for SubhOne.',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <div
        className="min-h-screen flex flex-col bg-slate-100"
        style={{
          backgroundImage:
            'radial-gradient(at 10% 0%, rgba(99, 102, 241, 0.08) 0px, transparent 50%), radial-gradient(at 90% 100%, rgba(15, 23, 42, 0.06) 0px, transparent 50%)',
        }}
      >
        {children}
      </div>
    </AdminAuthProvider>
  );
}
