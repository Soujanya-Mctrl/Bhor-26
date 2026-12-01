'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import ParticleText from './ParticleText';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeToReducedMotion(onChange: () => void) {
  const preference = window.matchMedia(REDUCED_MOTION_QUERY);
  preference.addEventListener('change', onChange);
  return () => preference.removeEventListener('change', onChange);
}

const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION_QUERY).matches;
const deferParticlesUntilHydration = () => true;

export interface BhorPreloaderProps {
  assetProgress: number;
  ready: boolean;
  onReveal: () => void;
  onComplete: () => void;
}

export function BhorPreloader({
  assetProgress,
  ready,
  onReveal,
  onComplete,
}: BhorPreloaderProps) {
  const [rawProgress, setRawProgress] = useState(0);
  const [isExiting, setIsExiting] = useState(false);
  const currentProgress = useRef(0);
  const reducedMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    prefersReducedMotion,
    deferParticlesUntilHydration,
  );
  const target = ready ? 1 : assetProgress * 0.55;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!window.location.hash) window.scrollTo({ top: 0, behavior: 'instant' });

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const from = currentProgress.current;
    if (reducedMotion && ready) {
      onReveal();
      onComplete();
      return;
    }
    if (reducedMotion || from === target) return;

    let rafId = 0;
    let holdTimer: number | undefined;
    let exitTimer: number | undefined;
    const start = performance.now();
    const duration = ready ? 550 : 300;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      currentProgress.current = from + (target - from) * (1 - (1 - t) ** 2);
      setRawProgress(currentProgress.current);

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else if (ready) {
        holdTimer = window.setTimeout(() => {
          onReveal();
          setIsExiting(true);
          exitTimer = window.setTimeout(onComplete, 500);
        }, 150);
      }
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      if (holdTimer) clearTimeout(holdTimer);
      if (exitTimer) clearTimeout(exitTimer);
    };
  }, [target, ready, reducedMotion, onReveal, onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Bhor 26"
      className={`fixed inset-0 z-50 bg-[#05060a] transition-opacity duration-500 ease-in-out ${
        isExiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 hidden items-center justify-center text-4xl text-white motion-reduce:flex"
        lang="bn"
      >
        ভোর ২৬
      </span>
      {!reducedMotion && (
        <div className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
          <ParticleText
            text="ভোর ২৬"
            progress={rawProgress}
            centerYRatio={0.5}
            fontFamily='"Noto Serif Bengali", "Tiro Bangla", "Vrinda", serif'
            fontWeight={700}
            colors={['#ffffff', '#fafafa', '#e4e4e7', '#f4f4f5']}
            particleSize={1.85}
            particleGap={2}
            mouseControls={{ enabled: false }}
            friction={0.87}
            ease={0.034}
            autoFit
            scatterOut={isExiting}
          />
        </div>
      )}
    </div>
  );
}

export default BhorPreloader;
