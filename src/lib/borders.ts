/**
 * Finds scan borders: plain white, black or grey bands around a page (including a
 * black surround outside a white margin). Coloured edges are left alone, so a
 * blue sky or a painted background is never cut off.
 */
import { canvasToBlob, closeSource, loadBitmap, makeCanvas, releaseCanvas, sourceSize } from './image';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Never take more than this off one side: a wider "border" is probably artwork. */
const MAX_SIDE = 0.3;
/** Except solid black, which can fill half a scan (an empty scanner bed beside the page). */
const MAX_BLACK_SIDE = 0.65;
const WORK = 400;

type Side = 'top' | 'bottom' | 'left' | 'right';
const SIDES: Side[] = ['top', 'bottom', 'left', 'right'];

/** The page inside the borders, in 0..1 image space, or null when there is nothing to trim. */
export function findContentRect(data: Uint8ClampedArray, w: number, h: number): Rect | null {
  const cut: Record<Side, number> = { top: 0, bottom: 0, left: 0, right: 0 };
  const done: Record<Side, boolean> = { top: false, bottom: false, left: false, right: false };

  /** Where the current band of one kind began, e.g. the white margin inside a black surround. */
  const band: Record<Side, { kind: string; at: number }> = { top: { kind: '', at: 0 }, bottom: { kind: '', at: 0 }, left: { kind: '', at: 0 }, right: { kind: '', at: 0 } };

  /** What kind of border the n-th line in from `side` is, if any. */
  const classify = (side: Side, n: number): 'black' | 'dark' | 'light' | 'grey' | null => {
    const across = side === 'top' || side === 'bottom';
    const from = across ? cut.left : cut.top;
    const to = across ? w - cut.right : h - cut.bottom;
    const len = to - from;
    if (len < 8) return null;
    const lums: number[] = [];
    let dark = 0;
    let black = 0;
    const idx: number[] = [];
    for (let i = from; i < to; i++) {
      const x = across ? i : side === 'left' ? n : w - 1 - n;
      const y = across ? (side === 'top' ? n : h - 1 - n) : i;
      const p = (y * w + x) * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum < 55 && chroma < 35) dark++;
      if (lum < 28 && chroma < 25) black++;
      lums.push(lum);
      idx.push(p);
    }
    if (black / len >= 0.97) return 'black';
    // Black surrounds are noisy and often slanted, so "mostly black" is enough.
    if (dark / len >= 0.8) return 'dark';
    const median = [...lums].sort((a, b) => a - b)[len >> 1];
    let same = 0;
    for (let k = 0; k < len; k++) {
      const p = idx[k];
      const chroma = Math.max(data[p], data[p + 1], data[p + 2]) - Math.min(data[p], data[p + 1], data[p + 2]);
      if (Math.abs(lums[k] - median) < 22 && chroma < 40) same++;
    }
    // White and grey borders must be nearly spotless, so text is never cut.
    if (same / len < 0.992) return null;
    return median > 185 ? 'light' : median < 70 ? 'dark' : 'grey';
  };

  // Several passes: peeling one side cleans up the ends of the others.
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const side of SIDES) {
      if (done[side]) continue;
      const size = side === 'top' || side === 'bottom' ? h : w;
      const max = Math.floor(size * MAX_SIDE);
      const maxBlack = Math.floor(size * MAX_BLACK_SIDE);
      let tooDeep = false;
      for (;;) {
        const kind = classify(side, cut[side]);
        if (cut[side] > (kind === 'black' ? maxBlack : max)) {
          // Deeper than any border, and still looking like one.
          tooDeep = !!kind;
          break;
        }
        if (kind) {
          if (kind !== band[side].kind) band[side] = { kind, at: cut[side] };
          cut[side]++;
          moved = true;
          continue;
        }
        // Step over a thin scanner streak, but only if border carries on behind it.
        const skip = [1, 2, 3].find((k) => classify(side, cut[side] + k) && classify(side, cut[side] + k + 1));
        if (!skip || cut[side] > size * 0.03) break;
        cut[side] += skip;
        moved = true;
      }
      if (tooDeep) {
        // The last band runs too deep to be a border; keep only what lay outside it.
        cut[side] = band[side].at;
        done[side] = true;
      }
    }
    if (!moved) break;
  }

  // The sliver a scanner leaves along an edge is too patchy for the rules above: a thin,
  // dull, darker line right at the edge that stops abruptly where the paper starts.
  for (const side of SIDES) {
    const across = side === 'top' || side === 'bottom';
    const size = across ? h : w;
    const from = across ? cut.left : cut.top;
    const to = across ? w - cut.right : h - cut.bottom;
    if (to - from < 8) continue;
    const line = (n: number) => {
      const lums: number[] = [];
      let chroma = 0;
      for (let i = from; i < to; i++) {
        const x = across ? i : side === 'left' ? n : w - 1 - n;
        const y = across ? (side === 'top' ? n : h - 1 - n) : i;
        const p = (y * w + x) * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        lums.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
        chroma += Math.max(r, g, b) - Math.min(r, g, b);
      }
      const median = [...lums].sort((a, b) => a - b)[lums.length >> 1];
      const even = lums.filter((l) => Math.abs(l - median) < 30).length / lums.length;
      return { median, dull: even >= 0.85 && chroma / lums.length < 45 && median < 170 };
    };
    const most = Math.ceil(size * 0.02);
    let n = cut[side];
    let darkest = 255;
    for (let s = line(n); n - cut[side] <= most && s.dull; s = line(++n)) darkest = Math.min(darkest, s.median);
    const width = n - cut[side];
    // Art that merely starts dark fades or runs on; a scanner edge jumps to bright paper.
    if (width && width <= most && [0, 1, 2, 3].some((k) => line(n + k).median > darkest + 60)) cut[side] = n;
  }

  // Hardly any page left means this was a dark or blank picture, not borders.
  if (w - cut.left - cut.right < w * 0.25 || h - cut.top - cut.bottom < h * 0.25) return null;
  if (cut.top / h < 0.008 && cut.bottom / h < 0.008 && cut.left / w < 0.008 && cut.right / w < 0.008) return null;
  // One extra pixel removes the soft fringe where border meets page.
  const inset = (s: Side) => (cut[s] ? cut[s] + 1 : 0);
  const x = inset('left'), y = inset('top');
  return { x: x / w, y: y / h, w: (w - x - inset('right')) / w, h: (h - y - inset('bottom')) / h };
}

/** The borders of a stored page picture (null when it has none). */
export async function detectBorders(blob: Blob): Promise<Rect | null> {
  const img = await loadBitmap(blob);
  try {
    const { w: iw, h: ih } = sourceSize(img);
    const s = Math.min(1, WORK / Math.max(iw, ih));
    const w = Math.max(16, Math.round(iw * s));
    const h = Math.max(16, Math.round(ih * s));
    const small = makeCanvas(w, h);
    const ctx = small.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    ctx.drawImage(img, 0, 0, w, h);
    const rect = findContentRect(ctx.getImageData(0, 0, w, h).data, w, h);
    releaseCanvas(small);
    return rect;
  } finally {
    closeSource(img);
  }
}

/** A copy of just the given part of a picture. */
export async function cropTo(blob: Blob, rect: Rect): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadBitmap(blob);
  try {
    const { w: iw, h: ih } = sourceSize(img);
    const sw = Math.max(1, Math.round(rect.w * iw)), sh = Math.max(1, Math.round(rect.h * ih));
    const out = makeCanvas(sw, sh);
    (out.getContext('2d') as CanvasRenderingContext2D).drawImage(img, Math.round(rect.x * iw), Math.round(rect.y * ih), sw, sh, 0, 0, sw, sh);
    const cropped = await canvasToBlob(out, 'image/jpeg', 0.92);
    releaseCanvas(out);
    return { blob: cropped, width: sw, height: sh };
  } finally {
    closeSource(img);
  }
}
