export interface MagazinePage {
  pageNumber: number;
  title: string;
  section: string;
  caption: string;
  imageUrl: string;
  isCover?: boolean;
  isBackCover?: boolean;
  isDemo: boolean;
}

export type EditionKey = '2026' | '2025' | '2024' | '2023';

export interface EditionConfig {
  key: EditionKey;
  id: string;
  year: string;
  editionLabel: string;
  title: string;
  subtitle: string;
  totalPages: number;
  hasPdf: boolean;
}

export const EDITIONS: Record<EditionKey, EditionConfig> = {
  '2026': {
    key: '2026',
    id: 'bhor-magazine/bhor-2026',
    year: '2026',
    editionLabel: 'Edition V',
    title: 'Bhor ’26',
    subtitle: 'A magazine of writing and art',
    totalPages: 81,
    hasPdf: true,
  },
  '2025': {
    key: '2025',
    id: 'bhor-magazine/bhor-2025',
    year: '2025',
    editionLabel: 'Edition IV',
    title: 'Bhor 2025',
    subtitle: 'Annual magazine by KGEC Students’ Union',
    totalPages: 57,
    hasPdf: true,
  },
  '2024': {
    key: '2024',
    id: 'bhor-magazine/bhor-2024',
    year: '2024',
    editionLabel: 'Edition III',
    title: 'Bhor 2024',
    subtitle: 'Annual magazine by KGEC Students’ Union',
    totalPages: 43,
    hasPdf: true,
  },
  '2023': {
    key: '2023',
    id: 'bhor-magazine/bhor-2023',
    year: '2023',
    editionLabel: 'Edition II',
    title: 'Bhor 2023',
    subtitle: 'Annual magazine by KGEC Students’ Union',
    totalPages: 48,
    hasPdf: true,
  },
};

const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim() || 'jaboeclf';
const MAGAZINE_FOLDER =
  process.env.NEXT_PUBLIC_CLOUDINARY_MAGAZINE_FOLDER?.trim() || EDITIONS['2026'].id;
const PAGE_PREFIX = process.env.NEXT_PUBLIC_CLOUDINARY_PAGE_PREFIX?.trim() || 'page-';
const PAGE_FORMAT = process.env.NEXT_PUBLIC_CLOUDINARY_PAGE_FORMAT?.trim() || 'webp';

export const TOTAL_MAGAZINE_PAGES = Math.max(
  1,
  Number(process.env.NEXT_PUBLIC_MAGAZINE_TOTAL_PAGES) || EDITIONS['2026'].totalPages
);

const BASE_UPLOAD_URL = `https://res.cloudinary.com/${encodeURIComponent(CLOUD_NAME)}/image/upload`;

export function isCloudinaryConfigured(): boolean {
  return Boolean(CLOUD_NAME && CLOUD_NAME !== 'your_cloud_name');
}

export function resolveEditionKey(raw?: string | null): EditionKey {
  if (raw === '2023' || raw === '2024' || raw === '2025' || raw === '2026') {
    return raw;
  }
  return '2026';
}

const formatPageSlug = (page: number) => `${PAGE_PREFIX}${String(page).padStart(3, '0')}`;

/** URL for a single Cloudinary magazine page (1-based), optimised at width `w`. */
export function pageUrl(id: string, page: number, w = 1400): string {
  return `${BASE_UPLOAD_URL}/w_${w},q_auto,f_auto/${id}/${formatPageSlug(page)}.${PAGE_FORMAT}`;
}

const ESPEKTRO_FOLDER = 'bhor-magazine/espektro';
const ESPEKTRO_SLUGS = [
  'espektro1',
  'espektro2',
  'espektro3',
  'espektro4',
  'espektro5',
  'espektro6',
  'espektro7',
  'espektro8',
  'espektro9',
  'espektro10',
  'espektro11',
  'espektro12',
  'espektro13',
  'espektro14',
  'espektro15',
] as const;

/** Optimised Cloudinary delivery URL for an Espektro gallery image. */
export function espektroImageUrl(slug: string, w = 800): string {
  return `${BASE_UPLOAD_URL}/w_${w},q_auto,f_auto/${ESPEKTRO_FOLDER}/${slug}.webp`;
}

export const ESPEKTRO_TRAIL_IMAGES: readonly string[] = ESPEKTRO_SLUGS.map((slug) =>
  espektroImageUrl(slug)
);

/** Attachment download URL for a Cloudinary magazine PDF (`id.pdf`). */
export function pdfDownload(id: string, attachmentName?: string): string {
  const attachment = attachmentName
    ? `fl_attachment:${encodeURIComponent(attachmentName)}`
    : 'fl_attachment';
  return `${BASE_UPLOAD_URL}/${attachment}/${id}.pdf`;
}

export function getCloudinaryPageUrl(
  pageNumber: number,
  edition: EditionKey = '2026',
  width = 1400
): string {
  const folderId = edition === '2026' ? MAGAZINE_FOLDER : EDITIONS[edition].id;
  return pageUrl(folderId, pageNumber, width);
}

export function getMagazinePdfUrl(edition: EditionKey = '2026'): string {
  const envUrl = process.env.NEXT_PUBLIC_MAGAZINE_PDF_URL?.trim();
  if (edition === '2026' && envUrl) return envUrl;
  const config = EDITIONS[edition];
  if (!config.hasPdf) return '';
  return pdfDownload(config.id, `bhor${config.year}`);
}

export function buildEditionPages(
  edition: EditionKey = '2026',
  width = 1400
): MagazinePage[] {
  const config = EDITIONS[edition];
  const totalPages = edition === '2026' ? TOTAL_MAGAZINE_PAGES : config.totalPages;
  const folderId = edition === '2026' ? MAGAZINE_FOLDER : config.id;

  return Array.from({ length: totalPages }, (_, index) => {
    const pageNumber = index + 1;
    const isCover = pageNumber === 1;
    const isBackCover = pageNumber === totalPages;

    return {
      pageNumber,
      title: isCover
        ? `${config.title} — Front Cover`
        : isBackCover
          ? `${config.title} — Back Cover`
          : `${config.title} · Page ${pageNumber}`,
      section: isCover ? 'Cover' : isBackCover ? 'Back Cover' : config.editionLabel,
      caption: isCover
        ? `${config.title} Cover (Page 1)`
        : isBackCover
          ? `${config.title} Back Cover (Page ${pageNumber})`
          : `Page ${pageNumber} of ${totalPages}`,
      imageUrl: pageUrl(folderId, pageNumber, width),
      isCover,
      isBackCover,
      isDemo: false,
    };
  });
}

export function buildMagazinePages(totalPages = TOTAL_MAGAZINE_PAGES): MagazinePage[] {
  return buildEditionPages('2026').slice(0, totalPages);
}

export function normalizeMagazinePages(
  rawPages: readonly (string | MagazinePage)[],
  label = 'Bhor ’26'
): MagazinePage[] {
  const total = rawPages.length;
  return rawPages.map((entry, index) => {
    const pageNumber = index + 1;
    const isCover = pageNumber === 1;
    const isBackCover = pageNumber === total;

    if (typeof entry !== 'string') {
      return {
        ...entry,
        pageNumber,
        isCover: entry.isCover ?? isCover,
        isBackCover: entry.isBackCover ?? isBackCover,
      };
    }

    return {
      pageNumber,
      title: isCover
        ? `${label} — Front Cover`
        : isBackCover
          ? `${label} — Back Cover`
          : `Page ${pageNumber}`,
      section: isCover ? 'Cover' : isBackCover ? 'Back Cover' : label,
      caption: isCover ? 'Front Cover' : isBackCover ? 'Back Cover' : `Page ${pageNumber} of ${total}`,
      imageUrl: entry,
      isCover,
      isBackCover,
      isDemo: false,
    };
  });
}
