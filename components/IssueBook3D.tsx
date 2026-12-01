'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { PageData } from '@/components/Book3DViewer';

function BookCoverPlaceholder() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="cover w-[min(64vw,17.5rem)] opacity-75">
        <img
          src="/assets/bhor-orchid.webp"
          alt="Bhor 26 magazine cover"
          width={1200}
          height={675}
          loading="lazy"
        />
      </div>
    </div>
  );
}

const Book3DViewer = dynamic(() => import('@/components/Book3DViewer'), {
  ssr: false,
  loading: BookCoverPlaceholder,
});

const ISSUE_PREVIEW_PAGES: PageData[] = [
  { front: '/assets/bhor-orchid.webp', back: '/assets/bloom-bud.webp' },
  { front: '/assets/bloom-opening.webp', back: '/assets/bloom-open.webp' },
  { front: '/assets/bhor-bloom.webp', back: '/assets/bhor-gesture.webp' },
  { front: '/assets/bhor-fold.webp', back: '/assets/meadow-bg.jpg' },
  { front: '/assets/bloom-bud.webp', back: '/assets/bloom-open.webp' },
  { front: '/assets/bhor-gesture.webp', back: '/assets/bhor-orchid.webp' },
];

export default function IssueBook3D() {
  const router = useRouter();
  const stageRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const section = stageRef.current?.closest('section');
    if (!section || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    // The book slides in from outside the sticky section, so observe its vertical approach.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;

        observer.disconnect();
        setShouldLoad(true);
      },
      { rootMargin: '640px 0px' },
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={stageRef}
      className="issue-book-stage relative h-[min(45svh,21rem)] w-[min(86vw,24rem)] min-[721px]:h-[min(64svh,31rem)] min-[721px]:w-[min(40vw,28rem)]"
    >
      {shouldLoad ? (
        <Book3DViewer
          pages={ISSUE_PREVIEW_PAGES}
          autoAnimate={false}
          showBadge={false}
          glowColor="rgba(36, 57, 115, 0.14)"
          cameraDistance={4.35}
          scale={1.06}
          onNavigateToRead={() => router.push('/read')}
          title="Drag to inspect or click to read Bhor ’26"
        />
      ) : (
        <BookCoverPlaceholder />
      )}
    </div>
  );
}
