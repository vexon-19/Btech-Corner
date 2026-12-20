import type { AccentColor, ThemeMode } from '@/types';

export const DEFAULT_THEME_MODE: ThemeMode = 'light';
export const DEFAULT_ACCENT_COLOR: AccentColor = 'blue';
export const DEFAULT_DARK_WAVE_BG = true;

export const THEME_STORAGE_KEY = 'btech-corner-theme-mode';
export const ACCENT_STORAGE_KEY = 'btech-corner-accent-color';
export const DARK_WAVE_STORAGE_KEY = 'btech-corner-dark-wave-bg';

export interface AccentOption {
  id: AccentColor;
  label: string;
  swatchHex: string;
  lightPrimary: string;
  lightHover: string;
  lightSoft: string;
  darkPrimary: string;
  darkHover: string;
  darkSoft: string;
}

export const ACCENT_OPTIONS: AccentOption[] = [
  {
    id: 'blue',
    label: 'Royal Blue',
    swatchHex: '#2459C5',
    lightPrimary: '#2459C5',
    lightHover: '#1C47A0',
    lightSoft: 'rgba(36, 89, 197, 0.10)',
    darkPrimary: '#5B8EF4',
    darkHover: '#7AA4F7',
    darkSoft: 'rgba(91, 142, 244, 0.16)',
  },
  {
    id: 'violet',
    label: 'Editorial Violet',
    swatchHex: '#6344DF',
    lightPrimary: '#6344DF',
    lightHover: '#4F33C0',
    lightSoft: 'rgba(99, 68, 223, 0.10)',
    darkPrimary: '#947DF8',
    darkHover: '#AA96FA',
    darkSoft: 'rgba(148, 125, 248, 0.16)',
  },
  {
    id: 'emerald',
    label: 'Academic Emerald',
    swatchHex: '#0F8B6D',
    lightPrimary: '#0F8B6D',
    lightHover: '#0B6E56',
    lightSoft: 'rgba(15, 139, 109, 0.10)',
    darkPrimary: '#34C7A3',
    darkHover: '#5AD4B6',
    darkSoft: 'rgba(52, 199, 163, 0.16)',
  },
  {
    id: 'orange',
    label: 'Studio Copper',
    swatchHex: '#D95D24',
    lightPrimary: '#D95D24',
    lightHover: '#B84B1A',
    lightSoft: 'rgba(217, 93, 36, 0.10)',
    darkPrimary: '#F18857',
    darkHover: '#F59F76',
    darkSoft: 'rgba(241, 136, 87, 0.16)',
  },
];

export const THEME_MODES: { id: ThemeMode; label: string; description: string }[] = [
  { id: 'light', label: 'Light', description: 'Crisp studio canvas (Default)' },
  { id: 'dark', label: 'Dark', description: 'Deep midnight workspace' },
  { id: 'system', label: 'System Default', description: 'Follows device preference' },
];
