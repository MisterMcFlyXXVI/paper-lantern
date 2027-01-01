/**
 * Lightweight page-edge detection for the 4-corner cropper.
 *
 * 1. Downscale to ~320px and blur the luminance.
 * 2. Otsu-threshold to separate the bright page from a darker table/bedspread.
 * 3. Keep the largest bright connected blob (the page) and fill its holes.
 * 4. Rough corners = extremes of x±y over the blob.
 * 5. Edge snapping: for each side, sample along the rough edge and search along the
 *    normal for the strongest luminance gradient, then least-squares fit a line to
 *    those edge points (trimming outliers) and intersect neighbouring lines.
 * With a plain surround, step 2 instead keeps whatever differs from that colour.
 * Returns normalised corners (TL, TR, BR, BL) or null when no confident page is found.
 */
import type { Pt } from './homography';
import { loadBitmap, sourceSize, closeSource } from '../lib/image';
import { findContentRect } from '../lib/borders';

const WORK = 320;

export async function detectPageCorners(blob: Blob): Promise<Pt[] | null> {
  const img = await loadBitmap(blob);
  const { w: iw, h: ih } = sourceSize(img);
  const s = WORK / Math.max(iw, ih);
  const w = Math.max(16, Math.round(iw * s));
  const h = Math.max(16, Math.round(ih * s));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  closeSource(img);
  const data = ctx.getImageData(0, 0, w, h).data;
  c.width = c.height = 0;
  return detectFromRGBA(data, w, h);
}

export function detectFromRGBA(data: Uint8ClampedArray, w: number, h: number): Pt[] | null {
  // Around a black surround, "whatever isn't black" is the best clue. Otherwise look
  // for a bright page first, so a page's own paper margin isn't mistaken for surround.
  const surround = surroundColour(data, w, h);
  const dark = !!surround && Math.max(...surround) < 70;
  const bySurround = () => surround && partOfFrame(detectPage(data, w, h, surround));
  const byBrightness = () => partOfFrame(detectPage(data, w, h, null));
  return (dark ? bySurround() || byBrightness() : byBrightness() || bySurround()) || borderCorners(data, w, h);
}

/** A "page" that is the whole picture means nothing was found. */
function partOfFrame(q: Pt[] | null): Pt[] | null {
  return q && q.some(([x, y]) => Math.min(x, 1 - x) > 0.015 || Math.min(y, 1 - y) > 0.015) ? q : null;
}

function borderCorners(data: Uint8ClampedArray, w: number, h: number): Pt[] | null {
  const r = findContentRect(data, w, h);
  return r ? [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]] : null;
}

/** The colour around the edge of the picture, when most of that edge is one colour. */
function surroundColour(data: Uint8ClampedArray, w: number, h: number): number[] | null {
  const ring: number[] = [];
  for (let x = 0; x < w; x++) ring.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) ring.push(y * w, y * w + w - 1);
  const mid = [0, 1, 2].map((c) => ring.map((i) => data[i * 4 + c]).sort((a, b) => a - b)[ring.length >> 1]);
  const near = ring.filter((i) => [0, 1, 2].every((c) => Math.abs(data[i * 4 + c] - mid[c]) < 32)).length;
  return near / ring.length >= 0.7 ? mid : null;
}

function detectPage(data: Uint8ClampedArray, w: number, h: number, surround: number[] | null): Pt[] | null {
  const n = w * h;
  const lum = new Float32Array(n);
  // With a known surround, "brightness" means distance from its colour.
  for (let i = 0; i < n; i++)
    lum[i] = surround
      ? Math.min(255, Math.hypot(data[i * 4] - surround[0], data[i * 4 + 1] - surround[1], data[i * 4 + 2] - surround[2]))
      : 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
  const L = boxBlur(boxBlur(lum, w, h, 2), w, h, 2);

  // Otsu threshold
  const hist = new Float64Array(256);
  for (let i = 0; i < n; i++) hist[Math.min(255, L[i] | 0)]++;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sB += t * hist[t];
    const mB = sB / wB, mF = (sum - sB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      thr = t;
    }
  }

  // Pages can differ only slightly from a white surround.
  if (surround) thr = Math.max(14, Math.min(thr, 60));

  // Largest bright component (4-connected flood fill)
  const label = new Int32Array(n);
  let bestLabel = 0, bestSize = 0, next = 0;
  const stack = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (label[i] || L[i] <= thr) continue;
    next++;
    let sp = 0, size = 0;
    stack[sp++] = i;
    label[i] = next;
    while (sp) {
      const p = stack[--sp];
      size++;
      const x = p % w, y = (p / w) | 0;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) if (q >= 0 && !label[q] && L[q] > thr) { label[q] = next; stack[sp++] = q; }
    }
    if (size > bestSize) { bestSize = size; bestLabel = next; }
  }
  const frac = bestSize / n;
  if (frac < 0.08 || frac > 0.97) return null;

  // Rough corners from x±y extremes.
  let tl = Infinity, br = -Infinity, tr = -Infinity, bl = Infinity;
  let TL: Pt = [0, 0], BR: Pt = [0, 0], TR: Pt = [0, 0], BL: Pt = [0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (label[y * w + x] !== bestLabel) continue;
      const a = x + y, b = x - y;
      if (a < tl) { tl = a; TL = [x, y]; }
      if (a > br) { br = a; BR = [x, y]; }
      if (b > tr) { tr = b; TR = [x, y]; }
      if (b < bl) { bl = b; BL = [x, y]; }
    }
  const rough: Pt[] = [TL, TR, BR, BL];
  if (polyArea(rough) < n * 0.06) return null;

  // Gradient-based edge snapping + line fitting per side.
  const lines: Line[] = [];
  for (let k = 0; k < 4; k++) {
    const a = rough[k], b = rough[(k + 1) % 4];
    const pts = snapEdge(L, w, h, a, b);
    const line = pts.length >= 6 ? fitLine(pts) : lineFrom(a, b);
    lines.push(line);
  }
  const out: Pt[] = [];
  for (let k = 0; k < 4; k++) {
    const p = intersect(lines[(k + 3) % 4], lines[k]) ?? rough[k];
    // Reject wild intersections: stay near the rough corner.
    const q = Math.hypot(p[0] - rough[k][0], p[1] - rough[k][1]) < Math.max(w, h) * 0.12 ? p : rough[k];
    out.push([clamp01(q[0] / w), clamp01(q[1] / h)]);
  }
  if (!isConvex(out)) return rough.map(([x, y]) => [clamp01(x / w), clamp01(y / h)] as Pt);
  return out;
}

// --------------------------------------------------------------- helpers ---

type Line = { px: number; py: number; dx: number; dy: number };

function boxBlur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / (2 * r + 1);
      acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

function sample(L: Float32Array, w: number, h: number, x: number, y: number) {
  const xi = Math.min(w - 1, Math.max(0, Math.round(x)));
  const yi = Math.min(h - 1, Math.max(0, Math.round(y)));
  return L[yi * w + xi];
}

/** Walk along a rough edge, searching ±range px along the normal for the steepest step. */
function snapEdge(L: Float32Array, w: number, h: number, a: Pt, b: Pt): Pt[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 8) return [];
  const tx = (b[0] - a[0]) / len, ty = (b[1] - a[1]) / len;
  const nx = -ty, ny = tx;
  const range = Math.max(4, Math.round(Math.max(w, h) * 0.04));
  const pts: Pt[] = [];
  const steps = 40;
  for (let i = 3; i < steps - 3; i++) {
    const t = i / steps;
    const cx = a[0] + (b[0] - a[0]) * t, cy = a[1] + (b[1] - a[1]) * t;
    let bestG = 0, bestO = 0;
    for (let o = -range; o <= range; o++) {
      const g = Math.abs(
        sample(L, w, h, cx + nx * (o + 1), cy + ny * (o + 1)) - sample(L, w, h, cx + nx * (o - 1), cy + ny * (o - 1)),
      );
      if (g > bestG) { bestG = g; bestO = o; }
    }
    if (bestG > 12) pts.push([cx + nx * bestO, cy + ny * bestO]);
  }
  return pts;
}

function lineFrom(a: Pt, b: Pt): Line {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { px: a[0], py: a[1], dx: (b[0] - a[0]) / len, dy: (b[1] - a[1]) / len };
}

/** Total-least-squares line fit with one round of outlier trimming. */
function fitLine(pts: Pt[]): Line {
  const fit = (p: Pt[]): Line => {
    let mx = 0, my = 0;
    for (const [x, y] of p) { mx += x; my += y; }
    mx /= p.length; my /= p.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const [x, y] of p) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    return { px: mx, py: my, dx: Math.cos(ang), dy: Math.sin(ang) };
  };
  const first = fit(pts);
  const dist = (l: Line, [x, y]: Pt) => Math.abs((x - l.px) * -l.dy + (y - l.py) * l.dx);
  const ds = pts.map((p) => dist(first, p)).sort((a, b) => a - b);
  const cut = ds[Math.floor(ds.length * 0.7)] + 0.5;
  const kept = pts.filter((p) => dist(first, p) <= cut);
  return kept.length >= 4 ? fit(kept) : first;
}

function intersect(l1: Line, l2: Line): Pt | null {
  const den = l1.dx * l2.dy - l1.dy * l2.dx;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((l2.px - l1.px) * l2.dy - (l2.py - l1.py) * l2.dx) / den;
  return [l1.px + l1.dx * t, l1.py + l1.dy * t];
}

function polyArea(q: Pt[]) {
  let a = 0;
  for (let i = 0; i < q.length; i++) {
    const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

function isConvex(q: Pt[]) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = q[i], [bx, by] = q[(i + 1) % 4], [cx, cy] = q[(i + 2) % 4];
    const cr = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (Math.abs(cr) < 1e-9) return false;
    const s = Math.sign(cr);
    if (!sign) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
