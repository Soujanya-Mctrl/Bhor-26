'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { loadOpeningAssets, OPENING_ASSETS } from '@/lib/opening-assets';
import { TextEffect } from './core/text-effect';
import DawnAbout from './DawnAbout';
import BhorPreloader from './ui/BhorPreloader';
import ButterflyStage from './ui/ButterflyStage';
import DitheredPixelReveal from './ui/DitheredPixelReveal';

const NAV_LINKS = [
  { label: 'Read Bhor ’26', href: '/read' },
  { label: 'Current Issue', href: '#issue' },
  { label: 'Earlier Editions', href: '/archive' },
  { label: 'Colophon', href: '#colophon' },
] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

let hasPlayedPreloaderInDocument = false;

export function OpeningStage() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const stageWrapperRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const quoteRef = useRef<HTMLDivElement>(null);
  const dawnRef = useRef<HTMLDivElement>(null);

  const targetScrollRef = useRef(0);
  const currentScrollRef = useRef(0);
  const revealProgressRef = useRef(0);
  const butterflyColorRef = useRef(0);
  const raysOpacityRef = useRef(0.95);
  const revealWakeRef = useRef<(() => void) | null>(null);

  const [isPreloading, setIsPreloading] = useState<boolean>(() => !hasPlayedPreloaderInDocument);
  const [introActive, setIntroActive] = useState(() => hasPlayedPreloaderInDocument);
  const [assets, setAssets] = useState(() => hasPlayedPreloaderInDocument ? OPENING_ASSETS : null);
  const [assetProgress, setAssetProgress] = useState(0);
  const [showDawn, setShowDawn] = useState(false);
  const [showDawnAbout, setShowDawnAbout] = useState(false);
  const [stageVisible, setStageVisible] = useState(true);
  const [isLightHeader, setIsLightHeader] = useState(false);
  const reducedMotion = useReducedMotion();
  const [navOpen, setNavOpen] = useState(false);

  const showDawnRef = useRef(false);
  const showDawnAboutRef = useRef(false);
  const stageVisibleRef = useRef(true);
  const quoteProgressMV = useMotionValue(0);
  const isLightHeaderRef = useRef(false);

  const handleReveal = useCallback(() => setIntroActive(true), []);
  const handlePreloadComplete = useCallback(() => {
    hasPlayedPreloaderInDocument = true;
    setIsPreloading(false);
  }, []);

  useEffect(() => {
    if (!hasPlayedPreloaderInDocument) return loadOpeningAssets(setAssetProgress, setAssets);
  }, []);

  const registerRevealWake = useCallback((fn: (() => void) | null) => {
    revealWakeRef.current = fn;
  }, []);

  useEffect(() => {
    if (!navOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [navOpen]);

  useEffect(() => {
    let rafId = 0;

    const applyProgress = (p: number) => {
      const revealProgress = smoothstep(0.025, 0.26, p);
      const butterflyColorProgress = smoothstep(0.223, 0.372, p);
      const introOpacity = 1 - smoothstep(0.012, 0.1, p);
      const quoteProgress = clamp01((p - 0.31) / (0.55 - 0.31));
      const quoteBackdropIn = smoothstep(0.3, 0.34, p);
      const whiteTransition = smoothstep(0.75, 0.99, p);
      const stageOpacity = 1 - smoothstep(0.84, 0.985, p);
      const raysOpacity = (0.95 - revealProgress * 0.38) * stageOpacity;

      revealProgressRef.current = revealProgress;
      butterflyColorRef.current = butterflyColorProgress;
      raysOpacityRef.current = raysOpacity;
      quoteProgressMV.set(quoteProgress);
      revealWakeRef.current?.();

      const nextShowDawn = whiteTransition > 0.002;
      if (nextShowDawn !== showDawnRef.current) {
        showDawnRef.current = nextShowDawn;
        setShowDawn(nextShowDawn);
      }

      const nextShowDawnAbout = whiteTransition >= 0.92;
      if (nextShowDawnAbout !== showDawnAboutRef.current) {
        showDawnAboutRef.current = nextShowDawnAbout;
        setShowDawnAbout(nextShowDawnAbout);
      }

      const nextStageVisible = stageOpacity > 0.01;
      if (nextStageVisible !== stageVisibleRef.current) {
        stageVisibleRef.current = nextStageVisible;
        setStageVisible(nextStageVisible);
      }

      const colophonTop = document.getElementById('colophon')?.getBoundingClientRect().top ?? Infinity;
      const stageRect = scrollContainerRef.current?.getBoundingClientRect();
      const pastOpeningStage = stageRect ? stageRect.bottom <= 72 : false;
      const nextIsLight = (whiteTransition >= 0.48 || pastOpeningStage) && colophonTop > 72;
      if (nextIsLight !== isLightHeaderRef.current) {
        isLightHeaderRef.current = nextIsLight;
        setIsLightHeader(nextIsLight);
      }

      if (stageWrapperRef.current) {
        stageWrapperRef.current.style.opacity = stageOpacity.toFixed(3);
        stageWrapperRef.current.style.transform = `translate3d(0, ${(-whiteTransition * 28).toFixed(1)}px, 0) scale(${(
          1 +
          whiteTransition * 0.04
        ).toFixed(4)})`;
      }

      if (titleRef.current) {
        titleRef.current.style.opacity = introOpacity.toFixed(3);
        titleRef.current.style.transform = `translate3d(0, ${(-p * 36).toFixed(1)}px, 0)`;
        titleRef.current.style.pointerEvents = introOpacity < 0.1 ? 'none' : 'auto';
      }

      if (quoteRef.current) {
        const quoteY = (1 - quoteBackdropIn) * 14 - whiteTransition * 24;
        quoteRef.current.style.opacity = (quoteBackdropIn * stageOpacity).toFixed(3);
        quoteRef.current.style.transform = `translate3d(0, ${quoteY.toFixed(1)}px, 0)`;
      }

      if (dawnRef.current) {
        dawnRef.current.style.transform = `translate3d(0, ${(48 - whiteTransition * 102).toFixed(2)}%, 0)`;
      }
    };

    const tick = () => {
      rafId = 0;
      const diff = targetScrollRef.current - currentScrollRef.current;
      if (Math.abs(diff) > 0.00025) {
        currentScrollRef.current += diff * 0.17;
        applyProgress(currentScrollRef.current);
        rafId = requestAnimationFrame(tick);
      } else if (currentScrollRef.current !== targetScrollRef.current) {
        currentScrollRef.current = targetScrollRef.current;
        applyProgress(currentScrollRef.current);
      }
    };

    const updateTarget = () => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const maxScroll = Math.max(1, el.scrollHeight - window.innerHeight);
      targetScrollRef.current = clamp01(-rect.top / maxScroll);
      const colophonTop = document.getElementById('colophon')?.getBoundingClientRect().top ?? Infinity;
      const pastOpeningStage = rect.bottom <= 72;
      const nextIsLight = (smoothstep(0.75, 0.99, currentScrollRef.current) >= 0.48 || pastOpeningStage) && colophonTop > 72;
      if (nextIsLight !== isLightHeaderRef.current) {
        isLightHeaderRef.current = nextIsLight;
        setIsLightHeader(nextIsLight);
      }
      if (!rafId && Math.abs(targetScrollRef.current - currentScrollRef.current) > 0.0001) {
        rafId = requestAnimationFrame(tick);
      }
    };

    updateTarget();
    applyProgress(currentScrollRef.current);
    window.addEventListener('scroll', updateTarget, { passive: true });
    window.addEventListener('resize', updateTarget, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updateTarget);
      window.removeEventListener('resize', updateTarget);
    };
  }, [assets, quoteProgressMV]);

  return (
    <section
      ref={scrollContainerRef}
      aria-label="Kalyani Government Engineering College opening stage"
      className="relative h-[520vh] w-full bg-[#080a10] text-white"
    >
      {isPreloading && (
        <BhorPreloader
          assetProgress={assetProgress}
          ready={assets !== null}
          onReveal={handleReveal}
          onComplete={handlePreloadComplete}
        />
      )}
      {introActive && (
        <header className="pointer-events-none fixed top-5 right-5 left-5 z-[60] flex items-center justify-between gap-4 sm:top-8 sm:right-8 sm:left-8">
          <div
            className={`flex items-center gap-2.5 transition-opacity duration-200 select-none sm:gap-3.5 ${
              navOpen ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'
            }`}
          >
            <Image
              src={OPENING_ASSETS.logo}
              alt="Kalyani Government Engineering College crest"
              width={96}
              height={96}
              priority
              className={`h-10 w-10 shrink-0 object-contain transition-[filter,opacity] duration-300 sm:h-12 sm:w-12 ${
                isLightHeader
                  ? 'brightness-0 opacity-85'
                  : 'drop-shadow-[0_0_16px_rgba(165,182,227,0.3)]'
              }`}
            />
            <div
              className={`font-sans text-[10px] leading-tight font-semibold tracking-[0.16em] uppercase transition-colors duration-300 sm:text-xs ${
                isLightHeader ? 'text-black' : 'text-white/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]'
              }`}
            >
              <TextEffect as="span" per="char" preset="fade" delay={0.08} className="block">
                KALYANI GOVERNMENT
              </TextEffect>
              <TextEffect
                as="span"
                per="char"
                preset="fade"
                delay={0.35}
                className={`mt-0.5 block transition-colors duration-300 ${
                  isLightHeader ? 'text-black/75' : 'text-white/75'
                }`}
              >
                ENGINEERING COLLEGE
              </TextEffect>
            </div>
          </div>

          <button
            type="button"
            aria-label={navOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={navOpen}
            onClick={() => setNavOpen((prev) => !prev)}
            className={`pointer-events-auto flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a5b6e3] ${
              isLightHeader && !navOpen
                ? 'text-[#243973] hover:text-black'
                : 'text-white/90 hover:text-white'
            }`}
          >
            <span className="flex w-5 flex-col items-end gap-[5px]" aria-hidden="true">
              <span
                className={`block h-[2px] rounded-full bg-current transition-all duration-200 ${
                  navOpen ? 'w-5 translate-y-[7px] rotate-45' : 'w-3.5 -translate-x-[2px]'
                }`}
              />
              <span
                className={`block h-[2px] w-5 rounded-full bg-current transition-opacity duration-200 ${
                  navOpen ? 'opacity-0' : 'opacity-100'
                }`}
              />
              <span
                className={`block h-[2px] rounded-full bg-current transition-all duration-200 ${
                  navOpen ? 'w-5 -translate-y-[7px] -rotate-45' : 'w-2.5'
                }`}
              />
            </span>
          </button>
        </header>
      )}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#080a10]">
        <div
          ref={stageWrapperRef}
          className="relative h-full w-full will-change-transform"
        >
          {assets && <ButterflyStage
          videoSources={assets.videos}
          count={8}
          flightSpeed={1}
          butterflyColorProgress={0}
          butterflyColorProgressRef={butterflyColorRef}
          mouseParallax
          dualRays
          active={introActive && stageVisible}
          backgroundLayer={
            <DitheredPixelReveal
              src={assets.meadow}
              revealProgress={0}
              revealProgressRef={revealProgressRef}
              registerWake={registerRevealWake}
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
            opacity: 0.95,
            opacityRef: raysOpacityRef,
          }}
        >
          <div className="relative flex h-screen items-center justify-center px-6 sm:px-12">
            {/* Centered Editorial Font-Paired Lockup: KGEC Students' Union presents */}
            <div
              ref={titleRef}
              className="relative z-10 mx-auto flex max-w-4xl flex-col items-center text-center select-none"
            >
              {introActive && (
                <>
                  <div className="mb-3 flex items-center gap-3 sm:mb-4 sm:gap-4">
                    <span
                      aria-hidden="true"
                      className="h-px w-8 bg-gradient-to-r from-transparent to-[#a5b6e3]/70 sm:w-12"
                    />
                    <TextEffect
                      as="span"
                      per="char"
                      preset="fade"
                      delay={0.05}
                      className="font-sans text-[11px] font-semibold tracking-[0.42em] text-[#b9c8ec] uppercase sm:text-xs"
                    >
                      KGEC
                    </TextEffect>
                    <span
                      aria-hidden="true"
                      className="h-px w-8 bg-gradient-to-l from-transparent to-[#a5b6e3]/70 sm:w-12"
                    />
                  </div>

                  <h1
                    className="text-5xl leading-[0.94] font-normal tracking-[-0.025em] text-white drop-shadow-[0_10px_36px_rgba(0,0,0,0.75)] sm:text-7xl md:text-8xl"
                    style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
                  >
                    <TextEffect as="span" per="char" preset="fade" delay={0.14}>
                      Students’ Association
                    </TextEffect>
                  </h1>

                  <p
                    className="mt-2 text-2xl leading-tight font-normal tracking-[0.04em] text-[#d5e0f7] italic drop-shadow-[0_6px_24px_rgba(0,0,0,0.75)] sm:mt-3 sm:text-3xl md:text-4xl"
                    style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
                  >
                    <TextEffect as="span" per="char" preset="fade" delay={0.42}>
                      presents
                    </TextEffect>
                  </p>

                  <div
                    aria-hidden="true"
                    className="mt-5 h-px w-24 bg-gradient-to-r from-transparent via-white/35 to-transparent sm:mt-6 sm:w-32"
                  />
                </>
              )}
            </div>

            {/* Quote revealed slowly once the full colorful meadow and butterflies are shown */}
            <div
              ref={quoteRef}
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-6 text-center select-none will-change-transform"
              style={{ opacity: 0 }}
            >
              <blockquote className="mx-auto max-w-3xl -translate-y-6 rounded-3xl bg-[radial-gradient(ellipse_at_center,rgba(6,9,18,0.58)_0%,rgba(6,9,18,0.22)_58%,transparent_80%)] px-4 py-6 sm:-translate-y-10 sm:px-8">
                <TextEffect
                  as="p"
                  per="word"
                  preset="fade-in-blur"
                  progress={quoteProgressMV}
                  progressRange={[0, 0.54]}
                  className="text-xl leading-[1.48] font-normal tracking-[0.01em] text-white drop-shadow-[0_3px_12px_rgba(0,0,0,0.95)] sm:text-3xl md:text-[2.15rem]"
                  style={{
                    fontFamily: 'var(--font-display), Georgia, serif',
                    textShadow:
                      '0 2px 6px rgba(0, 0, 0, 0.96), 0 6px 18px rgba(3, 6, 14, 0.92), 0 12px 34px rgba(2, 4, 10, 0.85)',
                  }}
                >
                  ভোর is not merely the end of darkness, but the rebirth of all that it once concealed.
                </TextEffect>
                <TextEffect
                  as="p"
                  per="word"
                  preset="fade-in-blur"
                  progress={quoteProgressMV}
                  progressRange={[0.46, 1]}
                  className="mt-4 text-lg leading-[1.5] font-normal tracking-[0.02em] text-[#e2ebff] italic drop-shadow-[0_3px_12px_rgba(0,0,0,0.95)] sm:mt-5 sm:text-2xl md:text-[1.7rem]"
                  style={{
                    fontFamily: 'var(--font-display), Georgia, serif',
                    textShadow:
                      '0 2px 6px rgba(0, 0, 0, 0.96), 0 6px 18px rgba(3, 6, 14, 0.92), 0 12px 34px rgba(2, 4, 10, 0.85)',
                  }}
                >
                  In the quiet art of becoming, every transformation is a ভোর.
                </TextEffect>
              </blockquote>
            </div>
          </div>
          </ButterflyStage>}
        </div>

        {/* Concave black-to-white dawn transition */}
        {showDawn && (
          <div
            ref={dawnRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-[-8vw] left-[-8vw] z-30 h-[230vh] will-change-transform"
            style={{
              contain: 'layout style paint',
              transform: 'translate3d(0, 48%, 0)',
            }}
          >
            {/* Outer soft twilight-mist aura curving down in the center (concave U-valley) */}
            <svg
              viewBox="0 0 1440 1600"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
              style={{ filter: 'blur(36px)' }}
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
              style={{ filter: 'blur(20px)' }}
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
        {showDawnAbout && <DawnAbout />}
      </div>

      {/* Full-Screen Transparent Navigation Pane Sliding in from Left */}
      <AnimatePresence>
        {navOpen && (
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            initial={reducedMotion ? { opacity: 0 } : { x: '-100%' }}
            animate={reducedMotion ? { opacity: 1 } : { x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { x: '-100%' }}
            transition={
              reducedMotion
                ? { duration: 0.15 }
                : { duration: 0.48, ease: [0.22, 1, 0.36, 1] }
            }
            onClick={() => setNavOpen(false)}
            className="fixed inset-0 z-50 flex cursor-pointer flex-col justify-between overflow-y-auto bg-[#070910]/72 px-6 py-6 text-white backdrop-blur-xl sm:px-12 sm:py-9"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 opacity-60"
              style={{
                background:
                  'radial-gradient(ellipse at 82% 18%, rgba(122, 167, 255, 0.14) 0%, transparent 55%)',
              }}
            />

            {/* Top bar inside pane */}
            <div className="relative z-10 flex items-center justify-between">
              <Link
                href="#top"
                onClick={(e) => {
                  e.stopPropagation();
                  setNavOpen(false);
                }}
                aria-label="Bhor 2026"
                className="inline-block"
              >
                <Image
                  src="/assets/bhor-logo-white.webp"
                  alt="ভোর ২০২৬ — Bhor 2026"
                  width={776}
                  height={428}
                  sizes="130px"
                  className="h-9 w-auto object-contain select-none sm:h-11"
                />
              </Link>
            </div>

            {/* Navigation links */}
            <nav aria-label="Primary navigation" className="relative z-10 my-auto py-8">
              <ul className="mx-auto flex max-w-3xl flex-col divide-y divide-white/10">
                {NAV_LINKS.map((item, idx) => (
                  <motion.li
                    key={item.href}
                    initial={reducedMotion ? false : { opacity: 0, x: -28 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.45, delay: 0.1 + idx * 0.045, ease: [0.22, 1, 0.36, 1] }
                    }
                  >
                    <Link
                      href={item.href}
                      onClick={() => setNavOpen(false)}
                      className="group flex items-baseline justify-between py-4 transition-colors sm:py-5"
                    >
                      <div className="flex items-baseline gap-4 sm:gap-7">
                        <span className="font-sans text-xs font-medium tracking-[0.22em] text-[#a5b6e3]/75">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className="text-3xl leading-none font-normal tracking-tight text-white/90 transition-transform duration-300 group-hover:translate-x-2 group-hover:text-white sm:text-5xl"
                          style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
                        >
                          {item.label}
                        </span>
                      </div>
                      <span
                        aria-hidden="true"
                        className="text-lg text-white/35 transition-all duration-300 group-hover:translate-x-1 group-hover:text-[#a5b6e3]"
                      >
                        →
                      </span>
                    </Link>
                  </motion.li>
                ))}
              </ul>
            </nav>

            {/* Footer note */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 text-xs tracking-[0.18em] text-white/45 uppercase">
              <span>Kalyani Government Engineering College</span>
              <span>Students’ Union · Bhor ’26</span>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </section>
  );
}

export default OpeningStage;
