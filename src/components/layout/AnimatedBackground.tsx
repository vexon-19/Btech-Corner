'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useThemePreferences } from '@/components/theme/ThemeProvider';
import type { BackgroundVideoSources } from '@/lib/background-assets';
import { cn } from '@/lib/utils';

interface AnimatedBackgroundProps {
  videoSources: BackgroundVideoSources;
}

interface NavigatorEnvironment extends Navigator {
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
  };
  deviceMemory?: number;
}

interface RibbonLayer {
  baseOffset: number;
  ampA: number;
  ampB: number;
  phaseShift: number;
  width: number;
  blurWidth: number;
  coreColor: string;
  midColor: string;
  outerColor: string;
}

const DARK_RIBBONS: RibbonLayer[] = [
  {
    baseOffset: 0.16,
    ampA: 0.14,
    ampB: 0.1,
    phaseShift: 0,
    width: 118,
    blurWidth: 270,
    coreColor: 'rgba(96, 165, 250, 0.30)',
    midColor: 'rgba(36, 89, 197, 0.22)',
    outerColor: 'rgba(30, 58, 138, 0.0)',
  },
  {
    baseOffset: 0.02,
    ampA: 0.18,
    ampB: 0.13,
    phaseShift: Math.PI * 0.65,
    width: 96,
    blurWidth: 230,
    coreColor: 'rgba(59, 130, 246, 0.36)',
    midColor: 'rgba(67, 56, 202, 0.24)',
    outerColor: 'rgba(49, 46, 129, 0.0)',
  },
  {
    baseOffset: -0.15,
    ampA: 0.12,
    ampB: 0.16,
    phaseShift: Math.PI * 1.25,
    width: 78,
    blurWidth: 200,
    coreColor: 'rgba(129, 140, 248, 0.24)',
    midColor: 'rgba(37, 99, 235, 0.20)',
    outerColor: 'rgba(15, 23, 42, 0.0)',
  },
];

const LIGHT_RIBBONS: RibbonLayer[] = [
  {
    baseOffset: 0.16,
    ampA: 0.14,
    ampB: 0.1,
    phaseShift: 0,
    width: 126,
    blurWidth: 290,
    coreColor: 'rgba(56, 189, 248, 0.34)', // Pastel sky / azure
    midColor: 'rgba(125, 211, 252, 0.28)',
    outerColor: 'rgba(224, 242, 254, 0.0)',
  },
  {
    baseOffset: 0.01,
    ampA: 0.18,
    ampB: 0.13,
    phaseShift: Math.PI * 0.65,
    width: 102,
    blurWidth: 250,
    coreColor: 'rgba(96, 165, 250, 0.30)', // Luminous azure
    midColor: 'rgba(165, 180, 252, 0.26)', // Periwinkle
    outerColor: 'rgba(224, 231, 255, 0.0)',
  },
  {
    baseOffset: -0.15,
    ampA: 0.12,
    ampB: 0.16,
    phaseShift: Math.PI * 1.25,
    width: 82,
    blurWidth: 220,
    coreColor: 'rgba(129, 140, 248, 0.26)', // Soft periwinkle
    midColor: 'rgba(147, 197, 253, 0.24)',
    outerColor: 'rgba(241, 245, 249, 0.0)',
  },
];

function detectDeviceCapabilities() {
  if (typeof window === 'undefined') {
    return { isMobile: false, lowPower: false, prefersReducedMotion: false };
  }

  const prefersReducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  const isMobile = window.matchMedia?.('(max-width: 1023px)')?.matches ?? false;
  const nav = navigator as NavigatorEnvironment;
  const saveData = Boolean(nav.connection?.saveData);
  const slowNet =
    nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g';
  const lowCores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 2;
  const lowMemory = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2;

  return {
    isMobile,
    lowPower: saveData || slowNet || lowCores || lowMemory,
    prefersReducedMotion,
  };
}

export function AnimatedBackground({ videoSources }: AnimatedBackgroundProps) {
  const { resolvedTheme, animatedDarkBg } = useThemePreferences();
  const isDark = resolvedTheme === 'dark';
  const wavesEnabled = !isDark || animatedDarkBg;

  const [readyForVideo, setReadyForVideo] = useState(false);
  const [loadedVideoKey, setLoadedVideoKey] = useState<string | null>(null);
  const [failedVideoKey, setFailedVideoKey] = useState<string | null>(null);
  const [env, setEnv] = useState(() => ({
    isMobile: false,
    lowPower: false,
    prefersReducedMotion: false,
  }));

  const themeRef = useRef<'light' | 'dark'>(resolvedTheme);
  useEffect(() => {
    themeRef.current = resolvedTheme;
  }, [resolvedTheme]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Track viewport size & reduced motion settings cleanly
  useEffect(() => {
    const syncEnv = () => setEnv(detectDeviceCapabilities());
    syncEnv();

    const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const viewportMq = window.matchMedia?.('(max-width: 1023px)');

    motionMq?.addEventListener('change', syncEnv);
    viewportMq?.addEventListener('change', syncEnv);

    return () => {
      motionMq?.removeEventListener('change', syncEnv);
      viewportMq?.removeEventListener('change', syncEnv);
    };
  }, []);

  // Defer video network load until browser is idle after initial render
  useEffect(() => {
    if (!wavesEnabled) return;

    let cancelled = false;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(
        () => {
          if (!cancelled) setReadyForVideo(true);
        },
        { timeout: 300 },
      );
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(() => {
      if (!cancelled) setReadyForVideo(true);
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [wavesEnabled]);

  const activeSet = isDark ? videoSources.dark : videoSources.light;
  const activeWebm = env.isMobile ? activeSet.mobileWebm : activeSet.desktopWebm;
  const activeMp4 = env.isMobile ? activeSet.mobileMp4 : activeSet.desktopMp4;
  const activeVideoKey = `${resolvedTheme}:${env.isMobile ? 'mobile' : 'desktop'}:${activeWebm ?? ''}:${activeMp4 ?? ''}`;
  const hasThemeVideo = Boolean(activeWebm || activeMp4);

  const canPlayVideo =
    wavesEnabled &&
    readyForVideo &&
    !env.prefersReducedMotion &&
    !env.lowPower &&
    hasThemeVideo &&
    failedVideoKey !== activeVideoKey;

  const isVideoReady = canPlayVideo && loadedVideoKey === activeVideoKey;

  // Pause/resume <video> cleanly when browser tab hides/returns
  useEffect(() => {
    if (!canPlayVideo) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    const handleVisibility = () => {
      if (document.hidden) {
        videoEl.pause();
      } else {
        void videoEl.play().catch(() => {
          // Ignore browser autoplay block; procedural/static layers remain visible
        });
      }
    };

    if (document.hidden) {
      videoEl.pause();
    } else {
      void videoEl.play().catch(() => {});
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      videoEl.pause();
    };
  }, [canPlayVideo, activeVideoKey]);

  // Procedural Liquid Wave Canvas Renderer for both Dark (royal blue/indigo on pitch black) & Light (pastel sky/azure/periwinkle on white)
  const shouldRunCanvas =
    wavesEnabled && !env.prefersReducedMotion && !env.lowPower && !isVideoReady;

  useEffect(() => {
    if (!shouldRunCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let rafId = 0;
    let isPaused = document.hidden;
    let width = 0;
    let height = 0;
    let lastDrawTime = -Infinity;
    const frameIntervalMs = env.isMobile ? 33 : 20;

    const renderScene = (timestamp: number) => {
      const darkMode = themeRef.current === 'dark';
      const theta = ((timestamp * 0.001) % 24) * ((Math.PI * 2) / 24);

      // Base surface fill
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = darkMode ? '#010207' : '#F8FAFF';
      ctx.fillRect(0, 0, width, height);

      // Ambient diagonal corner aura pools spanning full viewport height
      const glowA = ctx.createRadialGradient(
        width * (0.24 + Math.sin(theta) * 0.06),
        height * (0.74 + Math.cos(theta) * 0.05),
        0,
        width * 0.26,
        height * 0.74,
        Math.max(width, height) * 0.7,
      );
      if (darkMode) {
        glowA.addColorStop(0, 'rgba(30, 64, 175, 0.30)');
        glowA.addColorStop(0.48, 'rgba(55, 48, 163, 0.12)');
        glowA.addColorStop(1, 'rgba(1, 2, 7, 0)');
      } else {
        glowA.addColorStop(0, 'rgba(125, 211, 252, 0.42)');
        glowA.addColorStop(0.5, 'rgba(165, 180, 252, 0.20)');
        glowA.addColorStop(1, 'rgba(248, 250, 255, 0)');
      }
      ctx.fillStyle = glowA;
      ctx.fillRect(0, 0, width, height);

      const glowB = ctx.createRadialGradient(
        width * (0.78 + Math.cos(theta) * 0.05),
        height * (0.22 + Math.sin(theta) * 0.06),
        0,
        width * 0.76,
        height * 0.24,
        Math.max(width, height) * 0.66,
      );
      if (darkMode) {
        glowB.addColorStop(0, 'rgba(59, 130, 246, 0.24)');
        glowB.addColorStop(0.5, 'rgba(67, 56, 202, 0.10)');
        glowB.addColorStop(1, 'rgba(1, 2, 7, 0)');
      } else {
        glowB.addColorStop(0, 'rgba(147, 197, 253, 0.38)');
        glowB.addColorStop(0.5, 'rgba(196, 181, 253, 0.18)');
        glowB.addColorStop(1, 'rgba(248, 250, 255, 0)');
      }
      ctx.fillStyle = glowB;
      ctx.fillRect(0, 0, width, height);

      // Diagonal overlapping S-shaped liquid wave ribbons
      ctx.globalCompositeOperation = darkMode ? 'screen' : 'source-over';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const ribbons = darkMode ? DARK_RIBBONS : LIGHT_RIBBONS;
      const diagScale = Math.hypot(width, height);

      for (const ribbon of ribbons) {
        const phase = theta + ribbon.phaseShift;
        const driftX = Math.sin(phase) * width * 0.045;
        const driftY = Math.cos(phase) * height * 0.045;

        const startX = -width * 0.18;
        const startY = height * (0.95 + ribbon.baseOffset) + driftY;
        const endX = width * 1.18;
        const endY = height * (0.08 + ribbon.baseOffset) - driftY;

        const cp1x = width * (0.28 + Math.sin(phase) * ribbon.ampA) + driftX;
        const cp1y = height * (0.18 + Math.cos(phase) * ribbon.ampB);
        const cp2x = width * (0.72 + Math.cos(phase) * ribbon.ampB) - driftX;
        const cp2y = height * (0.86 + Math.sin(phase) * ribbon.ampA);

        const grad = ctx.createLinearGradient(startX, startY, endX, endY);
        grad.addColorStop(0, ribbon.outerColor);
        grad.addColorStop(0.22, ribbon.midColor);
        grad.addColorStop(0.5, ribbon.coreColor);
        grad.addColorStop(0.78, ribbon.midColor);
        grad.addColorStop(1, ribbon.outerColor);

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);

        const baseWidth = (ribbon.blurWidth / 1440) * diagScale;
        ctx.strokeStyle = grad;

        ctx.globalAlpha = darkMode ? 0.25 : 0.42;
        ctx.lineWidth = baseWidth * 1.45;
        ctx.stroke();

        ctx.globalAlpha = darkMode ? 0.38 : 0.56;
        ctx.lineWidth = baseWidth * 0.74;
        ctx.stroke();

        ctx.globalAlpha = darkMode ? 0.6 : 0.68;
        ctx.lineWidth = (ribbon.width / 1440) * diagScale * 0.48;
        ctx.stroke();

        ctx.globalAlpha = 1;
      }
    };

    const tick = (now: number) => {
      if (isPaused) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastDrawTime < frameIntervalMs) return;
      lastDrawTime = now;
      renderScene(now);
    };

    const resizeAndPaintNow = () => {
      const scale = env.isMobile ? 0.35 : 0.45;
      width = Math.max(320, Math.floor(window.innerWidth * scale));
      height = Math.max(180, Math.floor(window.innerHeight * scale));
      canvas.width = width;
      canvas.height = height;
      // Draw immediately so resize or initial mount never flashes a blank frame
      renderScene(performance.now());
    };

    const handleVisibility = () => {
      if (document.hidden) {
        isPaused = true;
        window.cancelAnimationFrame(rafId);
      } else {
        isPaused = false;
        lastDrawTime = -Infinity;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resizeAndPaintNow();
    window.addEventListener('resize', resizeAndPaintNow, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    if (!isPaused) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeAndPaintNow);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [shouldRunCanvas, env.isMobile]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-0 -z-10 h-full w-full overflow-hidden select-none',
        isDark ? (animatedDarkBg ? 'bg-[#010207]' : 'bg-[#091020]') : 'bg-[#F8FAFF]',
      )}
    >
      {/* Static Theme CSS Fallback (always present immediately with zero blocking) */}
      {wavesEnabled && (
        <div
          className="absolute inset-0 h-full w-full"
          style={
            isDark
              ? {
                  backgroundImage: [
                    'radial-gradient(64% 54% at 24% 76%, rgba(30, 64, 175, 0.28) 0%, rgba(49, 46, 129, 0.12) 44%, transparent 74%)',
                    'radial-gradient(62% 52% at 78% 24%, rgba(59, 130, 246, 0.24) 0%, rgba(67, 56, 202, 0.10) 48%, transparent 76%)',
                    'linear-gradient(132deg, transparent 18%, rgba(36, 89, 197, 0.14) 44%, rgba(79, 70, 229, 0.12) 56%, transparent 80%)',
                  ].join(', '),
                }
              : {
                  backgroundImage: [
                    'radial-gradient(64% 56% at 22% 78%, rgba(125, 211, 252, 0.36) 0%, rgba(165, 180, 252, 0.16) 46%, transparent 76%)',
                    'radial-gradient(62% 54% at 78% 22%, rgba(96, 165, 250, 0.30) 0%, rgba(196, 181, 253, 0.14) 48%, transparent 76%)',
                    'linear-gradient(132deg, transparent 18%, rgba(186, 230, 253, 0.34) 44%, rgba(165, 180, 252, 0.24) 56%, transparent 82%)',
                  ].join(', '),
                }
          }
        />
      )}

      {/* Continuous Procedural Wave Canvas Fallback when no 4K/mobile video asset is active */}
      {shouldRunCanvas && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      )}

      {/* Local 16:9 4K / Mobile Seamless Looping Video Layer */}
      {canPlayVideo && (
        <video
          key={activeVideoKey}
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="none"
          disablePictureInPicture
          onCanPlayThrough={() => setLoadedVideoKey(activeVideoKey)}
          onError={() => setFailedVideoKey(activeVideoKey)}
          className={cn(
            'absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700',
            isVideoReady ? 'opacity-100' : 'opacity-0',
          )}
        >
          {activeWebm && <source src={activeWebm} type="video/webm" />}
          {activeMp4 && <source src={activeMp4} type="video/mp4" />}
        </video>
      )}

      {/* Contrast Protection Scrim (Dark OLED vignette / Light soft readability veil) */}
      {wavesEnabled && (
        <div
          className="absolute inset-0"
          style={
            isDark
              ? {
                  background:
                    'radial-gradient(ellipse at 50% 42%, rgba(1, 2, 7, 0.20) 0%, rgba(1, 2, 7, 0.62) 100%), linear-gradient(180deg, rgba(1, 2, 7, 0.44) 0%, rgba(1, 2, 7, 0.24) 46%, rgba(1, 2, 7, 0.68) 100%)',
                }
              : {
                  background:
                    'radial-gradient(ellipse at 50% 42%, rgba(248, 250, 255, 0.16) 0%, rgba(248, 250, 255, 0.42) 100%)',
                }
          }
        />
      )}
    </div>
  );
}
