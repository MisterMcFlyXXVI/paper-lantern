/**
 * Offline PDF importer. pdf.js (legacy build for older iPad Safari) and its worker
 * are bundled locally by Vite; fonts/CMaps/wasm decoders are served from /pdfjs
 * and precached by the service worker — no CDN is ever contacted.
 */
import { saveBook, uid } from '../db/db';
import type { Book, Page } from '../db/types';
import { MAX_SOURCE_EDGE, canvasToBlob, makeCanvas, makeThumbnail, releaseCanvas } from '../lib/image';
import { detectCoverSolo } from './pairing';

type PdfJs = typeof import('pdfjs-dist');
type PDFDocumentProxy = import('pdfjs-dist').PDFDocumentProxy;

/** iOS Safari's hard canvas limit is 16,777,216 px; stay comfortably under it. */
const MAX_CANVAS_PIXELS = 16_000_000;
export const SPREAD_ASPECT = 1.35;

let pdfjsPromise: Promise<PdfJs> | null = null;

export function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs') as Promise<PdfJs>,
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ]).then(([lib, worker]) => {
      lib.GlobalWorkerOptions.workerSrc = worker.default;
      return lib;
    });
  }
  return pdfjsPromise;
}

export interface PdfProbe {
  doc: PDFDocumentProxy;
  numPages: number;
  title: string;
  author: string;
  /** Aspect ratios (w/h) of the first few pages. */
  sampleAspects: number[];
  looksLikeSpreads: boolean;
}

export async function probePdf(file: File): Promise<PdfProbe> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const base = new URL('/pdfjs/', location.href).href;
  const doc = await pdfjs.getDocument({
    data,
    cMapUrl: `${base}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${base}standard_fonts/`,
    wasmUrl: `${base}wasm/`,
    iccUrl: `${base}iccs/`,
    enableXfa: false,
  }).promise;
  const sampleAspects: number[] = [];
  const n = Math.min(doc.numPages, 6);
  for (let i = 1; i <= n; i++) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: 1 });
    sampleAspects.push(vp.width / vp.height);
    p.cleanup();
  }
  // Covers are often single pages; judge by interior pages when available.
  const interior = sampleAspects.length > 2 ? sampleAspects.slice(1) : sampleAspects;
  const wide = interior.filter((a) => a > SPREAD_ASPECT).length;
  let title = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
  let author = '';
  try {
    const meta = await doc.getMetadata();
    const info = meta.info as Record<string, unknown> | undefined;
    if (info && typeof info.Title === 'string' && info.Title.trim()) title = info.Title.trim();
    if (info && typeof info.Author === 'string') author = info.Author.trim();
  } catch {
    /* metadata optional */
  }
  return {
    doc,
    numPages: doc.numPages,
    title,
    author,
    sampleAspects,
    looksLikeSpreads: wide >= Math.ceil(interior.length / 2),
  };
}

export interface ImportOptions {
  title: string;
  author: string;
  splitSpreads: boolean;
  onProgress?: (done: number, total: number, label: string) => void;
  signal?: AbortSignal;
}

export async function importPdf(probe: PdfProbe, opts: ImportOptions): Promise<string> {
  const { doc } = probe;
  const bookId = uid();
  const pages: Page[] = [];
  let coverBlob: Blob | null = null;
  let firstAspect = 0.75;
  let firstSplit = false;
  const total = doc.numPages;

  try {
    for (let i = 1; i <= total; i++) {
      if (opts.signal?.aborted) throw new DOMException('Import cancelled', 'AbortError');
      opts.onProgress?.(i - 1, total, `Rendering page ${i} of ${total}`);
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const aspect = base.width / base.height;
      const split = opts.splitSpreads && aspect > SPREAD_ASPECT;

      // Target: each output page's longest edge ≤ 3072px, total canvas ≤ 16MP.
      const outW = split ? base.width / 2 : base.width;
      let scale = MAX_SOURCE_EDGE / Math.max(outW, base.height);
      const px = base.width * scale * base.height * scale;
      if (px > MAX_CANVAS_PIXELS) scale *= Math.sqrt(MAX_CANVAS_PIXELS / px);
      const vp = page.getViewport({ scale });

      const canvas = makeCanvas(vp.width, vp.height);
      const ctx = canvas.getContext('2d', { alpha: false })!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp, background: '#ffffff' }).promise;
      page.cleanup();

      if (i === 1) {
        coverBlob = await makeThumbnail(canvas, canvas.width, canvas.height);
        firstAspect = split ? aspect / 2 : aspect;
        firstSplit = split;
      }

      if (split) {
        const half = Math.floor(canvas.width / 2);
        for (const [sx, sw, side] of [
          [0, half, 'left'],
          [half, canvas.width - half, 'right'],
        ] as const) {
          const c = makeCanvas(sw, canvas.height);
          c.getContext('2d', { alpha: false })!.drawImage(canvas, sx, 0, sw, canvas.height, 0, 0, sw, canvas.height);
          pages.push({
            id: uid(),
            bookId,
            pageIndex: pages.length,
            imageBlob: await canvasToBlob(c, 'image/jpeg', 0.9),
            width: c.width,
            height: c.height,
            filterSettings: null,
            half: side,
          });
          releaseCanvas(c);
        }
      } else {
        pages.push({
          id: uid(),
          bookId,
          pageIndex: pages.length,
          imageBlob: await canvasToBlob(canvas, 'image/jpeg', 0.9),
          width: canvas.width,
          height: canvas.height,
          filterSettings: null,
        });
      }
      releaseCanvas(canvas);
    }
    opts.onProgress?.(total, total, 'Matching facing pages…');
    const coverSolo = firstSplit ? false : await detectCoverSolo(pages);
    opts.onProgress?.(total, total, 'Saving to your shelf…');

    const book: Book = {
      id: bookId,
      title: opts.title || probe.title || 'Untitled book',
      author: opts.author,
      coverBlob: coverBlob!,
      aspectRatio: firstAspect,
      pageCount: pages.length,
      currentPage: 0,
      spreadMode: 'auto',
      createdAt: Date.now(),
      isStarter: false,
      source: 'pdf',
      coverSolo,
    };
    await saveBook(book, pages);
    return bookId;
  } finally {
    await doc.loadingTask.destroy();
  }
}
