'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';

const ShreeFloatingWidget = dynamic(
  () => import('@/components/shree/ShreeFloatingWidget').then((m) => m.ShreeFloatingWidget),
  { ssr: false, loading: () => null },
);

export function ShreeGlobalMount() {
  const pathname = usePathname();

  // Studio view already embeds SHREE full-page; keep admin sign-in clean
  if (pathname === '/ai-assistant' || pathname.startsWith('/admin/login')) {
    return null;
  }

  return <ShreeFloatingWidget />;
}
