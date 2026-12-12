'use client';

import { useEffect } from 'react';

const ADMIN_APP_URL = process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3001';

export default function AdminLoginRedirectPage() {
  useEffect(() => {
    window.location.replace(`${ADMIN_APP_URL}/login`);
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-slate-200 px-4 text-center space-y-3">
      <p className="text-sm font-medium">
        Redirecting to the standalone SubhOne Ops login portal...
      </p>
      <a
        href={`${ADMIN_APP_URL}/login`}
        className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-slate-100 transition"
      >
        Open SubhOne Ops Sign In
      </a>
    </div>
  );
}
