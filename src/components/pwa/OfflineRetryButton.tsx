'use client';

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { LiquidButton } from '@/components/ui/LiquidButton';

export function OfflineRetryButton() {
  return (
    <LiquidButton
      type="button"
      variant="primary"
      size="md"
      onClick={() => window.location.reload()}
      className="rounded-full"
    >
      <RefreshCw className="h-4 w-4" aria-hidden="true" />
      <span>Try Again</span>
    </LiquidButton>
  );
}
