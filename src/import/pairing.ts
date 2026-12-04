/**
 * Work out how a book's facing pages pair up, from the pictures themselves.
 *
 * In a picture book the illustration usually runs across the spine, so the right
 * edge of a left-hand page continues into the left edge of its partner. We try
 * both possible pairings — "cover alone, then 2+3, 4+5…" and "1+2, 3+4…" — and
 * keep the one whose seams match better. When the seams don't say clearly (white
 * margins, text-only pages) we fall back to the usual cover-alone layout.
 */
import type { Page } from '../db/types';
import { isWide } from '../reader/layout';

const SAMPLE_H = 128;
const STRIP = 2;
const MAX_PAGES = 13;

interface Edges { left: Float32Array; right: Float32Array }

async function edgesOf(blob: Blob): Promise<Edges | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const w = Math.max(8, Math.round((bmp.width / bmp.height) * SAMPLE_H));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = SAMPLE_H;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, w, SAMPLE_H);
    bmp.close();
    const strip = (x0: number) => {
      const d = ctx.getImageData(x0, 0, STRIP, SAMPLE_H).data;
      const out = new Float32Array(SAMPLE_H * 3);
      for (let y = 0; y < SAMPLE_H; y++)
        for (let x = 0; x < STRIP; x++)
          for (let ch = 0; ch < 3; ch++) out[y * 3 + ch] += d[(y * STRIP + x) * 4 + ch] / STRIP;
      return out;
    };
    const res = { left: strip(0), right: strip(w - STRIP) };
    c.width = c.height = 0;
    return res;
  } catch {
    return null;
  }
}

/** How badly page a's right edge fails to continue into page b's left edge (0 = seamless). */
function seam(a: Edges, b: Edges) {
  let sum = 0;
  for (let i = 0; i < a.right.length; i++) sum += Math.abs(a.right[i] - b.left[i]);
  return sum / a.right.length;
}

/** Is the page edge basically blank paper? Blank seams tell us nothing. */
function blank(e: Float32Array) {
  let min = 255, max = 0;
  for (const v of e) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  return max - min < 12;
}

/**
 * Returns the `coverSolo` setting for the book: true = first page alone (a cover),
 * false = the first two pages face each other.
 */
export async function detectCoverSolo(pages: Pick<Page, 'imageBlob' | 'width' | 'height' | 'half'>[]): Promise<boolean> {
  // Only the opening run of ordinary single pages is ambiguous; cut spread halves already know their partner.
  let n = 0;
  while (n < pages.length && n < MAX_PAGES && !pages[n].half && !isWide(pages[n])) n++;
  if (n < 3) return true;

  const edges = await Promise.all(pages.slice(0, n).map((p) => edgesOf(p.imageBlob)));
  const score = (start: number) => {
    let total = 0, count = 0;
    for (let i = start; i + 1 < n; i += 2) {
      const a = edges[i], b = edges[i + 1];
      if (!a || !b || (blank(a.right) && blank(b.left))) continue;
      total += seam(a, b);
      count++;
    }
    return count ? total / count : null;
  };
  const solo = score(1); // cover alone, then 2+3, 4+5…
  const paired = score(0); // 1+2, 3+4…
  if (solo === null || paired === null) return true;
  // Only switch away from the usual layout when the evidence is clear.
  if (paired < solo * 0.7 && solo - paired > 6) return false;
  return true;
}
