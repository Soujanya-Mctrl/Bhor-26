'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GlassButton } from '@/components/ui/glass-button';
import { pdf } from '@/content/content';
import { getMagazinePdfUrl } from '@/lib/cloudinary';

export default function IssueBookActions() {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);

  const handleDownloadPdf = () => {
    const resolvedPdfUrl = pdf?.pdf || getMagazinePdfUrl();
    if (resolvedPdfUrl) {
      const link = document.createElement('a');
      link.href = resolvedPdfUrl;
      link.download = 'bhor2026.pdf';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setNotice('Starting PDF download…');
      return;
    }

    setNotice('Full PDF URL not configured yet (set pdf in content/content.js).');
  };

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <GlassButton
          size="lg"
          tone="light"
          onClick={() => router.push('/read')}
          contentClassName="gap-2.5 whitespace-nowrap"
          aria-label="View Bhor 26 magazine"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-[#243973]"
            aria-hidden="true"
          >
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span>View</span>
        </GlassButton>

        <GlassButton
          size="lg"
          tone="light"
          onClick={handleDownloadPdf}
          contentClassName="gap-2.5 whitespace-nowrap"
          aria-label="Download Bhor 26 PDF"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-[#243973]"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" x2="12" y1="15" y2="3" />
          </svg>
          <span>Download PDF</span>
        </GlassButton>
      </div>

      {notice && (
        <p className="text-center text-xs text-[#243973]" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
