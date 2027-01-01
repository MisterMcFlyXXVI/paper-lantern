export type SpreadMode = 'single' | 'spread' | 'auto';

export interface FilterSettings {
  enabled: boolean;
  /** -1..1 — negative cools, positive warms after paper white-balance. */
  warmth: number;
  /** 0..1 — strength of paper white-balance neutralization. */
  whiteBalance: number;
  /** 0..1 — lift for dark spine creases / shadows. */
  shadowLift: number;
  /** 0..1 — specular glare compression. */
  glare: number;
  /** -1..1 — vibrance (saturation that protects already-saturated pigment). */
  vibrance: number;
  /** -1..1 — gentle S-curve contrast. */
  contrast: number;
  /** -1..1 — exposure. */
  exposure: number;
  /** 0..1 — spine gutter midtone lift (optional for drafts saved before Phase 2). */
  gutterLift?: number;
  /** Spine position across the page, 0..1 (0 = left edge, 0.5 = centre of a spread); -1 = none. */
  gutterX?: number;
  /** Gutter falloff width as a fraction of page width. */
  gutterWidth?: number;
  /** Sampled paper colour used for white-balance, linear-ish 0..1 RGB. */
  paperColor?: [number, number, number];
}

export interface Book {
  id: string;
  title: string;
  author: string;
  coverBlob: Blob;
  /** Width ÷ height of the cover. */
  aspectRatio: number;
  /**
   * The cover was chosen by hand (an uploaded picture, or a page other than the
   * first), so page edits leave it alone instead of re-making it from page 1.
   */
  customCover?: boolean;
  pageCount: number;
  currentPage: number;
  spreadMode: SpreadMode;
  createdAt: number;
  isStarter: boolean;
  source?: 'pdf' | 'scan' | 'starter' | 'zip';
  /** In spread view, show page 0 alone (a cover). False when page 0 is the left half of a spread. */
  coverSolo?: boolean;
  updatedAt?: number;
  /** Phase 3: shelf organisation. */
  isFavorite?: boolean;
  /** Lower-case labels, e.g. 'bedtime'. */
  tags?: string[];
  /** Last time the book was opened or a page was turned (drives "Continue Reading"). */
  lastReadAt?: number;
  /** Ex Libris dedication page, kept so it can be re-edited. */
  bookplate?: Bookplate;
  /** Phase 5: crop this percentage off every edge of each page (hides scanner/PDF borders). */
  trimMargin?: TrimMargin;
}

/** 'auto' finds white, black or grey scan borders on each page; numbers are a fixed percentage. */
export type TrimMargin = 0 | 5 | 10 | 15 | 'auto';

/** Phase 5: one entry in the "Books Read" log — an app book finished, or a physical book read. */
export interface ReadingLog {
  id: string;
  title: string;
  author: string;
  source: 'app' | 'physical';
  /** The shelf book, for app entries (it may since have been deleted). */
  bookId?: string;
  /** Small cover picture (the app book's cover, or a photo of the physical book). */
  coverThumbBlob?: Blob;
  dateRead: number;
  note?: string;
}

export interface Bookplate {
  ownerName: string;
  dedication: string;
  /** Transparent PNG of the handwritten signature (null = none). */
  signature: Blob | null;
  /** The rendered page in this book that shows the bookplate. */
  pageId: string;
  updatedAt: number;
}

export interface Page {
  id: string;
  bookId: string;
  pageIndex: number;
  imageBlob: Blob;
  width: number;
  height: number;
  filterSettings: FilterSettings | null;
  /** Set when this page was cut from a two-page spread, so the halves always pair up again. */
  half?: 'left' | 'right';
  /**
   * A crop checked by hand, as fractions of the picture: it wins over the book's
   * margin trim. null = show the whole page; missing = follow the book.
   */
  crop?: { x: number; y: number; w: number; h: number } | null;
  /** Special pages that are generated rather than scanned. */
  kind?: 'bookplate';
}

export interface ScanDraftPage {
  id: string;
  /** Original captured photo (full resolution). */
  sourceBlob: Blob;
  /** Normalised corner quad (0..1) in source image space: TL, TR, BR, BL. */
  corners: [number, number][];
  /** Rendered (warped) page used for the final book, if any. */
  warpedBlob?: Blob;
  width?: number;
  height?: number;
  filter: FilterSettings;
  side?: 'left' | 'right';
}

export interface ScanDraft {
  id: string;
  title: string;
  mode: 'single' | 'spread';
  pages: ScanDraftPage[];
  updatedAt: number;
}

export interface KV {
  key: string;
  value: unknown;
}

/** A parent's recorded narration for one page (stored only on this device). */
export interface VoiceOver {
  id: string;
  bookId: string;
  pageIndex: number;
  audioBlob: Blob;
  durationMs: number;
  createdAt: number;
}
