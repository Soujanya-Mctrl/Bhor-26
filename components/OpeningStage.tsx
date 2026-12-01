'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { loadOpeningAssets, OPENING_ASSETS } from '@/lib/opening-assets';
import { TextEffect } from './core/text-effect';
import BhorPreloader from './ui/BhorPreloader';
import ButterflyStage from './ui/ButterflyStage';
import DitheredPixelReveal from './ui/DitheredPixelReveal';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

let hasPlayedPreloaderInDocument = false;

export function OpeningStage() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const targetScrollRef = useRef(0);
  const currentScrollRef = useRef(0);

  const [isPreloading, setIsPreloading] = useState<boolean>(() => !hasPlayedPreloaderInDocument);
  const [introActive, setIntroActive] = useState(() => hasPlayedPreloaderInDocument);
  const [assets, setAssets] = useState(() => hasPlayedPreloaderInDocument ? OPENING_ASSETS : null);
  const [assetProgress, setAssetProgress] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);

  const handleReveal = useCallback(() => setIntroActive(true), []);
  const handlePreloadComplete = useCallback(() => {
    hasPlayedPreloaderInDocument = true;
    setIsPreloading(false);
  }, []);

  useEffect(() => {
    if (!hasPlayedPreloaderInDocument) return loadOpeningAssets(setAssetProgress, setAssets);
  }, []);

  useEffect(() => {
    const updateTarget = () => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const maxScroll = Math.max(1, el.scrollHeight - window.innerHeight);
      targetScrollRef.current = clamp01(-rect.top / maxScroll);
    };

    updateTarget();
    window.addEventListener('scroll', updateTarget, { passive: true });
    window.addEventListener('resize', updateTarget, { passive: true });

    let rafId = 0;
    const tick = () => {
      const diff = targetScrollRef.current - currentScrollRef.current;
      if (Math.abs(diff) > 0.0004) {
        currentScrollRef.current += diff * 0.14;
        setScrollProgress(currentScrollRef.current);
      } else if (currentScrollRef.current !== targetScrollRef.current) {
        currentScrollRef.current = targetScrollRef.current;
        setScrollProgress(currentScrollRef.current);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updateTarget);
      window.removeEventListener('resize', updateTarget);
    };
  }, []);

  // Phase 1 (0.04 -> 0.42): Pixelated top-and-bottom opening reveals the dithered colorful meadow
  const revealProgress = smoothstep(0.04, 0.42, scrollProgress);
  // Phase 2 (0.36 -> 0.60): After the meadow appears, butterflies bloom into vivid color
  const butterflyColorProgress = smoothstep(0.36, 0.6, scrollProgress);

  // Fade centered crest & college title away smoothly on scroll
  const introOpacity = 1 - smoothstep(0.02, 0.16, scrollProgress);
  // Reveal "Student Union Presents" once the meadow opens, then hold cleanly from 0.60 -> 0.72
  const presentsIn = smoothstep(0.4, 0.6, scrollProgress);
  // Slight delay + hold (0.60 -> 0.72), then central-bulged white transition (0.72 -> 0.97)
  const whiteTransition = smoothstep(0.72, 0.97, scrollProgress);
  const stageOpacity = 1 - smoothstep(0.75, 0.93, scrollProgress);
  const presentsOpacity = presentsIn * stageOpacity;

  // Keep SideRays radiant on black intro, softer over meadow, fade smoothly into white transition
  const raysOpacity = (0.95 - revealProgress * 0.38) * stageOpacity;

  return (
    <section
      ref={scrollContainerRef}
      aria-label="Kalyani Government Engineering College opening stage"
      className="relative h-[360vh] w-full bg-[#080a10] text-white"
    >
      {isPreloading && (
        <BhorPreloader
          assetProgress={assetProgress}
          ready={assets !== null}
          onReveal={handleReveal}
          onComplete={handlePreloadComplete}
        />
      )}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#080a10]">
        <div
          className="relative h-full w-full will-change-transform"
          style={{
            opacity: stageOpacity,
            transform: `translate3d(0, ${(-whiteTransition * 28).toFixed(1)}px, 0) scale(${(
              1 +
              whiteTransition * 0.04
            ).toFixed(4)})`,
          }}
        >
          {assets && <ButterflyStage
          videoSources={assets.videos}
          count={8}
          flightSpeed={1}
          butterflyColorProgress={butterflyColorProgress}
          mouseParallax
          dualRays
          active={introActive}
          backgroundLayer={
            <DitheredPixelReveal
              src={assets.meadow}
              revealProgress={revealProgress}
              pixelSize={1}
              revealBlockSize={22}
              colorLevels={7}
            />
          }
          sideRaysProps={{
            origin: 'top-right',
            rayColor1: '#eef4ff',
            rayColor2: '#7aa7ff',
            speed: 1.8,
            intensity: 1.9,
            spread: 2.2,
            density: 5.5,
            sharpness: 0.48,
            falloff: 1.5,
            glow: 1.8,
            dust: 0.35,
            followMouse: true,
            mouseInfluence: 0.58,
            opacity: raysOpacity,
          }}
        >
          <div className="relative flex h-screen items-center justify-center px-6 sm:px-12">
            {/* Top-left KGEC crest with generous corner spacing */}
            <img
              src={assets.logo}
              alt="Kalyani Government Engineering College crest"
              width={96}
              height={96}
              style={{
                opacity: introOpacity,
                transform: `translateY(${(-scrollProgress * 24).toFixed(1)}px)`,
                pointerEvents: introOpacity < 0.1 ? 'none' : 'auto',
              }}
              className="absolute top-6 left-6 h-14 w-14 object-contain drop-shadow-[0_0_24px_rgba(165,182,227,0.35)] select-none sm:top-9 sm:left-10 sm:h-20 sm:w-20"
            />

            {/* Centered College Name with TextEffect per-char fade animation */}
            <div
              className="mx-auto flex max-w-4xl flex-col items-center text-center select-none"
              style={{
                opacity: introOpacity,
                transform: `translateY(${(-scrollProgress * 36).toFixed(1)}px)`,
                pointerEvents: introOpacity < 0.1 ? 'none' : 'auto',
              }}
            >
              {introActive && (
                <h2 className="font-sans text-2xl leading-tight font-semibold tracking-[0.12em] uppercase sm:text-4xl md:text-5xl">
                  <TextEffect
                    as="span"
                    per="char"
                    preset="fade"
                    delay={0.08}
                    className="block text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]"
                  >
                    KALYANI GOVERNMENT
                  </TextEffect>
                  <TextEffect
                    as="span"
                    per="char"
                    preset="fade"
                    delay={0.45}
                    className="mt-1 block font-medium text-white/90 drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]"
                  >
                    ENGINEERING COLLEGE
                  </TextEffect>
                </h2>
              )}
            </div>

            {presentsOpacity > 0.01 && (
              <div
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center select-none"
                style={{
                  opacity: presentsOpacity,
                  transform: `translate3d(0, ${((1 - presentsIn) * 28).toFixed(1)}px, 0) scale(${(
                    0.95 +
                    presentsIn * 0.05
                  ).toFixed(3)})`,
                  filter:
                    presentsIn < 0.99
                      ? `blur(${((1 - presentsIn) * 5).toFixed(2)}px)`
                      : 'none',
                }}
              >
                <div
                  className="mb-4 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
                  style={{ width: `${(presentsIn * 160).toFixed(0)}px` }}
                />
                <p className="font-sans text-3xl leading-none font-extrabold tracking-[0.06em] text-white uppercase drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)] sm:text-5xl md:text-6xl">
                  STUDENTS&apos; UNION
                </p>
                <p
                  className="mt-1 text-2xl leading-tight font-normal text-white/95 italic drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)] sm:text-4xl md:text-5xl"
                  style={{
                    fontFamily:
                      '"Snell Roundhand", "Segoe Script", "Apple Chancery", "Brush Script MT", var(--font-display), cursive',
                  }}
                >
                  presents
                </p>
                <div
                  className="mt-4 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
                  style={{ width: `${(presentsIn * 110).toFixed(0)}px` }}
                />
              </div>
            )}
          </div>
          </ButterflyStage>}
        </div>

        {/* Seamless concave U-curved black-to-white dawn transition with delay & hold */}
        {whiteTransition > 0.002 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-[-8vw] left-[-8vw] z-30 h-[230vh] will-change-transform"
            style={{
              transform: `translate3d(0, ${(48 - whiteTransition * 102).toFixed(2)}%, 0)`,
            }}
          >
            {/* Outer soft twilight-mist aura curving down in the center (concave U-valley) */}
            <svg
              viewBox="0 0 1440 1600"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
              style={{ filter: 'blur(68px)' }}
            >
              <defs>
                <linearGradient id="bhor-dawn-aura" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#93afe8" stopOpacity="0.88" />
                  <stop offset="22%" stopColor="#355094" stopOpacity="0.62" />
                  <stop offset="52%" stopColor="#ffffff" stopOpacity="0.96" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="1" />
                </linearGradient>
              </defs>
              <path
                d="M-80,1720 L-80,140 C260,140 450,560 720,560 C990,560 1180,140 1520,140 L1520,1720 Z"
                fill="url(#bhor-dawn-aura)"
              />
            </svg>

            {/* Primary feathered white curtain with seamless concave central dip */}
            <svg
              viewBox="0 0 1440 1600"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
              style={{ filter: 'blur(38px)' }}
            >
              <defs>
                <linearGradient id="bhor-dawn-white" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#d8e4fb" stopOpacity="0.95" />
                  <stop offset="18%" stopColor="#f4f7fe" stopOpacity="0.98" />
                  <stop offset="36%" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="1" />
                </linearGradient>
              </defs>
              <path
                d="M-80,1720 L-80,220 C260,220 450,640 720,640 C990,640 1180,220 1520,220 L1520,1720 Z"
                fill="url(#bhor-dawn-white)"
              />
            </svg>
          </div>
        )}
      </div>
    </section>
  );
}

export default OpeningStage;
