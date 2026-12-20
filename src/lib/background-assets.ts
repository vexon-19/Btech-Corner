import fs from 'node:fs';
import path from 'node:path';

export interface ThemeVideoSources {
  desktopWebm: string | null;
  desktopMp4: string | null;
  mobileWebm: string | null;
  mobileMp4: string | null;
}

export interface BackgroundVideoSources {
  dark: ThemeVideoSources;
  light: ThemeVideoSources;
}

function resolvePublicVideo(videosDir: string, fileName: string): string | null {
  try {
    const fullPath = path.join(videosDir, fileName);
    if (fs.existsSync(fullPath)) {
      const stats = fs.statSync(fullPath);
      if (stats.isFile() && stats.size > 0) {
        return `/videos/${fileName}`;
      }
    }
  } catch {
    // Fall back cleanly if public/videos is unavailable
  }
  return null;
}

export function getAvailableBackgroundVideos(): BackgroundVideoSources {
  const videosDir = path.join(process.cwd(), 'public', 'videos');

  return {
    dark: {
      desktopWebm: resolvePublicVideo(videosDir, 'liquid-wave-4k.webm'),
      desktopMp4: resolvePublicVideo(videosDir, 'liquid-wave-4k.mp4'),
      mobileWebm: resolvePublicVideo(videosDir, 'liquid-wave-mobile.webm'),
      mobileMp4: resolvePublicVideo(videosDir, 'liquid-wave-mobile.mp4'),
    },
    light: {
      desktopWebm: resolvePublicVideo(videosDir, 'liquid-wave-light-4k.webm'),
      desktopMp4: resolvePublicVideo(videosDir, 'liquid-wave-light-4k.mp4'),
      mobileWebm: resolvePublicVideo(videosDir, 'liquid-wave-light-mobile.webm'),
      mobileMp4: resolvePublicVideo(videosDir, 'liquid-wave-light-mobile.mp4'),
    },
  };
}
