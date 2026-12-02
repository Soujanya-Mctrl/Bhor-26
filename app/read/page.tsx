'use client';

import Image from 'next/image';
import { Suspense, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  EDITIONS,
  buildEditionPages,
  getMagazinePdfUrl,
  resolveEditionKey,
} from '@/lib/cloudinary';

const LoadingScreen = () => (
  <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white text-[#243973] select-none">
    <div className="mb-4 h-11 w-11 animate-spin rounded-full border-2 border-[#d8dfee] border-t-[#243973]" />
    <Image
      src="/assets/bhor-logo-navy.webp"
      alt="ভোর ২০২৬ — Bhor 2026"
      width={776}
      height={428}
      priority
      className="h-11 w-auto object-contain select-none"
    />
    <span className="mt-2 text-xs tracking-[0.2em] text-[#555a66] uppercase">
      Opening edition...
    </span>
  </div>
);

// Dynamic import with SSR disabled for browser-only flipbook engine
const Book = dynamic(() => import('@/components/Book'), {
  ssr: false,
  loading: () => <LoadingScreen />,
});

function ReaderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editionKey = resolveEditionKey(searchParams.get('edition'));
  const config = EDITIONS[editionKey];

  const editionPages = useMemo(() => buildEditionPages(editionKey, 1400), [editionKey]);
  const pageParam = searchParams.get('page');
  const initialPage = pageParam ? Math.max(1, parseInt(pageParam, 10) || 1) : 1;
  const resolvedPdfUrl = getMagazinePdfUrl(editionKey);

  return (
    <Book
      key={editionKey}
      pages={editionPages}
      initialPage={initialPage}
      showTOC={false}
      onClose={() => router.push(editionKey === '2026' ? '/#issue' : '/archive')}
      title={config.title}
      subtitle={config.subtitle}
      pdfUrl={resolvedPdfUrl}
      pdfFileName={`bhor${config.year}.pdf`}
      initialTheme="light"
    />
  );
}

export default function ReadPage() {
  return (
    <main className="h-screen w-full overflow-hidden bg-white">
      <Suspense fallback={<LoadingScreen />}>
        <ReaderContent />
      </Suspense>
    </main>
  );
}
