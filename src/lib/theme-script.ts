import {
  ACCENT_STORAGE_KEY,
  DARK_WAVE_STORAGE_KEY,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_DARK_WAVE_BG,
  DEFAULT_THEME_MODE,
  THEME_STORAGE_KEY,
} from '@/config/theme';

export const THEME_INIT_SCRIPT = `
(function() {
  try {
    var storedMode = localStorage.getItem('${THEME_STORAGE_KEY}') || '${DEFAULT_THEME_MODE}';
    var storedAccent = localStorage.getItem('${ACCENT_STORAGE_KEY}') || '${DEFAULT_ACCENT_COLOR}';
    var storedWave = localStorage.getItem('${DARK_WAVE_STORAGE_KEY}');
    var validModes = ['light', 'dark', 'system'];
    var validAccents = ['blue', 'violet', 'emerald', 'orange'];
    var mode = validModes.indexOf(storedMode) !== -1 ? storedMode : '${DEFAULT_THEME_MODE}';
    var accent = validAccents.indexOf(storedAccent) !== -1 ? storedAccent : '${DEFAULT_ACCENT_COLOR}';
    var darkWave = storedWave === null ? ${DEFAULT_DARK_WAVE_BG ? 'true' : 'false'} : storedWave === 'true';
    var resolved = mode;
    if (mode === 'system') {
      resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    var root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-theme-mode', mode);
    root.setAttribute('data-accent', accent);
    root.setAttribute('data-dark-wave', darkWave ? 'on' : 'off');
    if (resolved === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

