'use client';

import Image from 'next/image';
import {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { HTMLFlipBook } from '@cdk0507/react-pageflip';
import GlyphSwell from '@/components/ui/glyph-swell';
import { GlassButton, glassDockClass } from '@/components/ui/glass-button';
import { normalizeMagazinePages, type MagazinePage } from '@/lib/cloudinary';
import styles from './Book.module.css';

export interface BookProps {
  pages: readonly (string | MagazinePage)[];
  initialPage?: number;
  showTOC?: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  pdfUrl?: string;
  pdfFileName?: string;
  initialTheme?: 'dark' | 'light';
}

interface PageFlipInstance {
  flipNext: (corner?: 'top' | 'bottom') => void;
  flipPrev: (corner?: 'top' | 'bottom') => void;
  flip: (page: number, corner?: 'top' | 'bottom') => void;
  turnToPage: (page: number) => void;
  getCurrentPageIndex: () => number;
  getOrientation: () => 'portrait' | 'landscape';
  getPageCount: () => number;
  getState: () => 'user_fold' | 'fold_corner' | 'flipping' | 'read';
}

interface HTMLFlipBookHandle {
  pageFlip: () => PageFlipInstance | undefined;
}

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.25;
const BASE_PAGE_WIDTH = 620;
const BASE_PAGE_HEIGHT = 877;
const PAGE_ASPECT = 1241 / 1755;

// Module-level tuples keep GlyphSwell canvas initialized across 60fps page turns
const GLYPH_COLORS_DARK: [string, string, string] = ['#090a0e', '#3a4a78', '#a5b6e3'];
const GLYPH_COLORS_LIGHT: [string, string, string] = ['#ffffff', '#94a0b8', '#243973'];

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function computeBookLayout(): {
  isSinglePage: boolean;
  pageSize: { width: number; height: number };
} {
  if (typeof window === 'undefined') {
    return { isSinglePage: false, pageSize: { width: 420, height: 594 } };
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const mobile = vw < 768;
  const availableWidth = vw - (mobile ? 28 : 112);
  const availableHeight = vh - (mobile ? 150 : 176);

  if (mobile) {
    let width = Math.min(availableWidth, availableHeight * PAGE_ASPECT, 420);
    let height = width / PAGE_ASPECT;
    if (height > availableHeight) {
      height = availableHeight;
      width = height * PAGE_ASPECT;
    }
    return {
      isSinglePage: true,
      pageSize: {
        width: Math.max(220, Math.floor(width)),
        height: Math.max(310, Math.floor(height)),
      },
    };
  }

  let singleWidth = Math.min(availableWidth / 2, availableHeight * PAGE_ASPECT);
  let height = singleWidth / PAGE_ASPECT;
  if (height > availableHeight) {
    height = availableHeight;
    singleWidth = height * PAGE_ASPECT;
  }
  return {
    isSinglePage: false,
    pageSize: {
      width: Math.max(260, Math.min(540, Math.floor(singleWidth))),
      height: Math.max(360, Math.min(760, Math.floor(height))),
    },
  };
}

const PageSheet = forwardRef<HTMLDivElement, { page: MagazinePage }>(
  function PageSheet({ page }, ref) {
    return (
      <div ref={ref} data-density="soft" className={styles.pageSheet}>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <img
            src={page.imageUrl}
            alt={page.title}
            draggable={false}
            className="h-full w-full object-cover"
            decoding="async"
          />
        </div>
        <div aria-hidden="true" className={styles.pageGloss} />
        <div aria-hidden="true" className={styles.pageSpineShadow} />
      </div>
    );
  }
);

export function Book({
  pages: rawPages,
  initialPage = 1,
  onClose,
  title = 'Bhor ’26',
  pdfUrl = '',
  pdfFileName = 'bhor2026.pdf',
  initialTheme = 'light',
}: BookProps) {
  const pages = useMemo(() => normalizeMagazinePages(rawPages), [rawPages]);
  const totalPages = pages.length;
  const flipBookRef = useRef<HTMLFlipBookHandle | null>(null);
  const panPointerRef = useRef<{ x: number; y: number } | null>(null);
  const clickTrackRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastLibraryFlipAtRef = useRef<number>(0);

  const [layout, setLayout] = useState(computeBookLayout);
  const { isSinglePage, pageSize } = layout;
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'portrait' : 'landscape'
  );
  const [currentPage, setCurrentPage] = useState(() => clamp(initialPage, 1, totalPages));
  const [pageInput, setPageInput] = useState(() => String(clamp(initialPage, 1, totalPages)));
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [theme, setTheme] = useState<'dark' | 'light'>(initialTheme);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const isDark = theme === 'dark';
  const initialStartPage = useMemo(
    () => clamp(initialPage, 1, Math.max(1, totalPages)) - 1,
    [initialPage, totalPages]
  );

  // Responsive mobile single-page vs desktop spread geometry
  useEffect(() => {
    const updateLayout = () => setLayout(computeBookLayout());
    updateLayout();
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, []);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Preload adjacent magazine pages from Cloudinary so flips render without delay
  useEffect(() => {
    for (let offset = -2; offset <= 5; offset++) {
      const target = pages[currentPage - 1 + offset];
      if (target?.imageUrl) {
        const preloadImg = new window.Image();
        preloadImg.decoding = 'async';
        preloadImg.src = target.imageUrl;
      }
    }
  }, [currentPage, pages]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((curr) => (curr === message ? null : curr));
    }, 2800);
  }, []);

  const getPage = useCallback(
    (num: number): MagazinePage | null => {
      if (num < 1 || num > totalPages) return null;
      return pages[num - 1] ?? null;
    },
    [pages, totalPages]
  );

  const isPortrait = isSinglePage || orientation === 'portrait';
  const canGoPrev = currentPage > 1;
  const canGoNext = isPortrait
    ? currentPage < totalPages
    : totalPages % 2 === 0
      ? currentPage < totalPages
      : currentPage < totalPages - 1;

  const flipNext = useCallback((corner: 'top' | 'bottom' = 'bottom') => {
    if (!canGoNext) return;
    flipBookRef.current?.pageFlip()?.flipNext(corner);
  }, [canGoNext]);

  const flipPrev = useCallback((corner: 'top' | 'bottom' = 'bottom') => {
    if (!canGoPrev) return;
    flipBookRef.current?.pageFlip()?.flipPrev(corner);
  }, [canGoPrev]);

  const flipTo = useCallback(
    (targetRaw: number) => {
      const targetIndex = clamp(Math.round(targetRaw), 1, Math.max(1, totalPages)) - 1;
      const pageFlip = flipBookRef.current?.pageFlip();
      if (!pageFlip) return;
      const currentIdx = pageFlip.getCurrentPageIndex();
      if (targetIndex === currentIdx) return;
      pageFlip.flip(targetIndex, 'bottom');
    },
    [totalPages]
  );

  const handleZoomIn = useCallback(() => {
    setZoom((z) => clamp(Number((z + ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => {
      const next = clamp(Number((z - ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const handleZoomReset = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showNotice('Fullscreen is unavailable in this browser view.');
    }
  }, [showNotice]);

  const handleDownload = useCallback(() => {
    if (pdfUrl) {
      const link = document.createElement('a');
      link.href = pdfUrl;
      link.download = pdfFileName;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
      showNotice('Starting magazine download…');
      return;
    }

    const activePage = getPage(currentPage);
    if (activePage) {
      const link = document.createElement('a');
      link.href = activePage.imageUrl;
      link.download = `bhor-26-page-${String(activePage.pageNumber).padStart(2, '0')}.webp`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showNotice('Saved current demo page (set NEXT_PUBLIC_MAGAZINE_PDF_URL for full PDF).');
    }
  }, [currentPage, getPage, pdfUrl, showNotice]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        flipNext('bottom');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        flipPrev('bottom');
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        handleZoomReset();
      } else if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flipNext, flipPrev, handleZoomIn, handleZoomOut, handleZoomReset, onClose]);

  const handlePageJumpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) {
      flipTo(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handlePanPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePanPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const prev = panPointerRef.current;
    if (!prev || zoom <= 1) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    panPointerRef.current = { x: e.clientX, y: e.clientY };
    setPan((curr) => ({
      x: clamp(curr.x + dx, -360, 360),
      y: clamp(curr.y + dy, -360, 360),
    }));
  };

  const handlePanPointerUp = () => {
    panPointerRef.current = null;
  };

  const handleStagePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (zoom > 1) return;
    if ((e.target as HTMLElement).closest('[data-reader-ui]')) {
      clickTrackRef.current = null;
      return;
    }
    clickTrackRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
  };

  const handleStageClick = (e: MouseEvent<HTMLDivElement>) => {
    if (zoom > 1) return;
    if ((e.target as HTMLElement).closest('[data-reader-ui]')) return;

    const down = clickTrackRef.current;
    clickTrackRef.current = null;
    if (down) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
      if (Date.now() - down.time > 450) return;
    }

    const pageFlip = flipBookRef.current?.pageFlip();
    if (!pageFlip) return;
    if (pageFlip.getState() === 'flipping' || Date.now() - lastLibraryFlipAtRef.current < 350) {
      return;
    }

    const corner: 'top' | 'bottom' = e.clientY < window.innerHeight / 2 ? 'top' : 'bottom';
    if (currentPage === 1) {
      flipNext(corner);
      return;
    }

    if (e.clientX < window.innerWidth / 2) {
      flipPrev(corner);
    } else {
      flipNext(corner);
    }
  };

  const stageW = isSinglePage ? pageSize.width : pageSize.width * 2;
  const stageH = pageSize.height;

  // Center cover (page 1) and back cover (last even page) in landscape spread mode
  const shiftX = useMemo(() => {
    if (isPortrait) return 0;
    if (currentPage === 1) return -pageSize.width * 0.5;
    if (currentPage === totalPages && totalPages % 2 === 0) return pageSize.width * 0.5;
    return 0;
  }, [currentPage, isPortrait, pageSize.width, totalPages]);

  return (
    <GlyphSwell
      colors={isDark ? GLYPH_COLORS_DARK : GLYPH_COLORS_LIGHT}
      className="h-screen w-full"
    >
      <div
        onPointerDown={handleStagePointerDown}
        onClick={handleStageClick}
        className={`relative flex h-full w-full flex-col justify-between overflow-hidden transition-colors duration-300 ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        } ${isDark ? 'text-[#f0f0ec]' : 'text-[#090a0e]'}`}
      >
        {/* Soft vignette over GlyphSwell to frame the magazine spread */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse at 50% 45%, rgba(41, 60, 112, 0.14) 0%, rgba(9, 10, 14, 0.12) 55%, rgba(9, 10, 14, 0.55) 100%)'
              : 'radial-gradient(ellipse at 50% 45%, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 58%, rgba(235, 239, 248, 0.42) 100%)',
          }}
        />

        {/* Minimal Header */}
        <header
          data-reader-ui
          className="relative z-20 flex items-center justify-between px-4 pt-4 sm:px-8 sm:pt-5"
        >
          <div className="flex items-center gap-3">
            <Image
              src={isDark ? '/assets/bhor-logo-white.webp' : '/assets/bhor-logo-navy.webp'}
              alt={title}
              width={776}
              height={428}
              sizes="120px"
              className="h-7 w-auto object-contain select-none sm:h-9"
            />
          </div>
        </header>

        {/* Subtle Left & Right Side Affordances (Desktop) */}
        <button
          type="button"
          data-reader-ui
          onClick={() => flipPrev('bottom')}
          disabled={!canGoPrev}
          aria-label="Previous spread"
          className={`fixed inset-y-0 left-0 z-10 hidden w-20 items-center justify-start bg-transparent pl-5 transition-opacity md:flex ${
            canGoPrev ? 'cursor-pointer opacity-55 hover:opacity-95' : 'pointer-events-none opacity-15'
          }`}
        >
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md ${
              isDark
                ? 'border-[#303443] bg-[#101421]/70 text-[#f0f0ec]'
                : 'border-[#c8c2b4] bg-[#f8f6f0]/80 text-[#090a0e]'
            }`}
          >
            ‹
          </span>
        </button>
        <button
          type="button"
          data-reader-ui
          onClick={() => flipNext('bottom')}
          disabled={!canGoNext}
          aria-label="Next spread"
          className={`fixed inset-y-0 right-0 z-10 hidden w-20 items-center justify-end bg-transparent pr-5 transition-opacity md:flex ${
            canGoNext ? 'cursor-pointer opacity-55 hover:opacity-95' : 'pointer-events-none opacity-15'
          }`}
        >
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md ${
              isDark
                ? 'border-[#303443] bg-[#101421]/70 text-[#f0f0ec]'
                : 'border-[#c8c2b4] bg-[#f8f6f0]/80 text-[#090a0e]'
            }`}
          >
            ›
          </span>
        </button>

        {/* Flipbook Stage */}
        <div className="relative z-10 flex flex-1 items-center justify-center px-3 pb-20 sm:px-10 sm:pb-24">
          <div
            data-theme={theme}
            className={`${styles.bookStage} relative`}
            style={{
              width: `${stageW}px`,
              height: `${stageH}px`,
              transform: `translate3d(${pan.x + shiftX * zoom}px, ${pan.y}px, 0) scale(${zoom})`,
              transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <HTMLFlipBook
              ref={flipBookRef}
              width={BASE_PAGE_WIDTH}
              height={BASE_PAGE_HEIGHT}
              size="stretch"
              minWidth={220}
              maxWidth={560}
              minHeight={310}
              maxHeight={790}
              drawShadow={true}
              flippingTime={700}
              usePortrait={true}
              startZIndex={0}
              autoSize={true}
              maxShadowOpacity={0.55}
              showCover={true}
              mobileScrollSupport={true}
              clickEventForward={true}
              useMouseEvents={true}
              swipeDistance={30}
              showPageCorners={true}
              disableFlipByClick={false}
              startPage={initialStartPage}
              className={styles.flipBook}
              style={{ width: '100%', height: '100%' }}
              onInit={(e: { data?: { page?: number; mode?: 'portrait' | 'landscape' } }) => {
                if (typeof e?.data?.page === 'number') {
                  setCurrentPage(clamp(e.data.page + 1, 1, totalPages));
                }
                if (e?.data?.mode) {
                  setOrientation(e.data.mode);
                }
              }}
              onFlip={(e: { data?: number }) => {
                if (typeof e?.data === 'number') {
                  setCurrentPage(clamp(e.data + 1, 1, totalPages));
                }
              }}
              onChangeOrientation={(e: { data?: 'portrait' | 'landscape' }) => {
                if (e?.data === 'portrait' || e?.data === 'landscape') {
                  setOrientation(e.data);
                }
              }}
              onChangeState={(e: { data?: string }) => {
                if (e?.data === 'flipping') {
                  lastLibraryFlipAtRef.current = Date.now();
                }
              }}
            >
              {pages.map((page) => (
                <PageSheet key={page.pageNumber} page={page} />
              ))}
            </HTMLFlipBook>
          </div>

          {zoom > 1 && (
            <div
              onPointerDown={handlePanPointerDown}
              onPointerMove={handlePanPointerMove}
              onPointerUp={handlePanPointerUp}
              onPointerCancel={handlePanPointerUp}
              className="absolute inset-0 z-30 touch-none"
            />
          )}
        </div>

        {/* Transient Status Toast */}
        {notice && (
          <div
            data-reader-ui
            role="status"
            className={`fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full border px-4 py-1.5 text-xs backdrop-blur-md ${
              isDark
                ? 'border-[#303443] bg-[#101421]/90 text-[#f0f0ec]'
                : 'border-[#c8c2b4] bg-[#f7f4ec]/95 text-[#090a0e]'
            }`}
          >
            {notice}
          </div>
        )}

        {/* Floating Apple Liquid Glass Pill Toolbar */}
        <div
          data-reader-ui
          className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-3 sm:bottom-6"
        >
          <div
            data-tone={isDark ? 'dark' : 'light'}
            className={`${glassDockClass} flex max-w-[calc(100vw-1rem)] items-center gap-1.5 overflow-x-auto px-2.5 py-2 sm:gap-2 sm:overflow-visible sm:px-3 sm:py-2 ${
              isDark ? 'text-[#f0f0ec]' : 'text-[#090a0e]'
            }`}
          >
            {/* Page Turn Cluster */}
            <div className="flex shrink-0 items-center gap-1.5">
              <GlassButton
                size="icon"
                tone={isDark ? 'dark' : 'light'}
                onClick={() => flipPrev('bottom')}
                data-site-sound="page"
                disabled={!canGoPrev}
                aria-label="Previous page"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </GlassButton>

              {/* Editable Page Counter Pill */}
              <form
                onSubmit={handlePageJumpSubmit}
                className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs backdrop-blur-md transition sm:h-9 sm:px-3 sm:text-sm ${
                  isDark
                    ? 'border-white/12 bg-white/[0.06] text-[#aeb3bf] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'border-black/[0.07] bg-white/75 text-[#555a66] shadow-[0_2px_6px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.95)]'
                }`}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Current page number"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={handlePageJumpSubmit}
                  className={`w-7 rounded-full px-1 py-0.5 text-center text-xs font-medium tabular-nums outline-none sm:w-8 sm:text-sm ${
                    isDark
                      ? 'bg-white/12 text-[#f0f0ec] focus:ring-1 focus:ring-[#a5b6e3]'
                      : 'bg-black/[0.06] text-[#090a0e] focus:ring-1 focus:ring-[#243973]'
                  }`}
                />
                <span className="tabular-nums">/ {totalPages}</span>
              </form>

              <GlassButton
                size="icon"
                tone={isDark ? 'dark' : 'light'}
                onClick={() => flipNext('bottom')}
                data-site-sound="page"
                disabled={!canGoNext}
                aria-label="Next page"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </GlassButton>
            </div>

            {/* Divider */}
            <span className={`mx-0.5 h-5 w-px shrink-0 ${isDark ? 'bg-white/15' : 'bg-black/10'}`} />

            {/* Zoom Cluster */}
            <div className="flex shrink-0 items-center gap-1.5">
              <GlassButton
                size="icon"
                tone={isDark ? 'dark' : 'light'}
                onClick={handleZoomOut}
                disabled={zoom <= MIN_ZOOM}
                aria-label="Zoom out"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.3-4.3" />
                  <path d="M8 11h6" />
                </svg>
              </GlassButton>

              <GlassButton
                size="sm"
                tone={isDark ? 'dark' : 'light'}
                onClick={handleZoomReset}
                title="Reset zoom to 100%"
                className="px-3 tabular-nums sm:px-3.5"
              >
                {Math.round(zoom * 100)}%
              </GlassButton>

              <GlassButton
                size="icon"
                tone={isDark ? 'dark' : 'light'}
                onClick={handleZoomIn}
                disabled={zoom >= MAX_ZOOM}
                aria-label="Zoom in"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.3-4.3" />
                  <path d="M11 8v6" />
                  <path d="M8 11h6" />
                </svg>
              </GlassButton>
            </div>

            {/* Theme & Fullscreen Cluster */}
            <div className="flex shrink-0 items-center gap-1.5">
              <GlassButton
                size="icon"
                tone={isDark ? 'accent-dark' : 'accent-light'}
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                aria-label={isDark ? 'Switch to white reading theme' : 'Switch to dark reading theme'}
                title={isDark ? 'White reading mode' : 'Dark reading mode'}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2" />
                  <path d="M12 20v2" />
                  <path d="m4.93 4.93 1.41 1.41" />
                  <path d="m17.66 17.66 1.41 1.41" />
                  <path d="M2 12h2" />
                  <path d="M20 12h2" />
                  <path d="m6.34 17.66-1.41 1.41" />
                  <path d="m19.07 4.93-1.41 1.41" />
                </svg>
              </GlassButton>

              <GlassButton
                size="icon"
                tone={isDark ? 'dark' : 'light'}
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                wrapClassName="hidden sm:inline-flex"
              >
                {isFullscreen ? (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                  </svg>
                ) : (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 8V5a2 2 0 0 1 2-2h3" />
                    <path d="M16 3h3a2 2 0 0 1 2 2v3" />
                    <path d="M21 16v3a2 2 0 0 1-2 2h-3" />
                    <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
                  </svg>
                )}
              </GlassButton>
            </div>

            {/* Divider */}
            <span className={`mx-0.5 h-5 w-px shrink-0 ${isDark ? 'bg-white/15' : 'bg-black/10'}`} />

            {/* Download & Close Cluster */}
            <div className="flex shrink-0 items-center gap-1.5">
              <GlassButton
                size="icon"
                tone={isDark ? 'dark' : 'light'}
                onClick={handleDownload}
                aria-label="Download magazine"
                title="Download"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" x2="12" y1="15" y2="3" />
                </svg>
              </GlassButton>

              <GlassButton
                size="icon"
                tone={isDark ? 'danger-dark' : 'danger-light'}
                onClick={onClose}
                aria-label="Close reader"
                title="Close"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </GlassButton>
            </div>
          </div>
        </div>
      </div>
    </GlyphSwell>
  );
}

export default Book;
