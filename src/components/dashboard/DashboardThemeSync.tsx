'use client';

import { useEffect } from 'react';
import type { AccentColor, ThemeMode } from '@/types';
import { useThemePreferences } from '@/hooks/useThemePreferences';

export function DashboardThemeSync({
  preferences,
}: {
  preferences: { mode: ThemeMode; accent: AccentColor };
}) {
  const { applyAccountPreferences } = useThemePreferences();

  useEffect(() => {
    applyAccountPreferences(preferences);
  }, [preferences, applyAccountPreferences]);

  return null;
}
