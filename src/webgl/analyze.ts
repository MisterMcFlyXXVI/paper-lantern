/**
 * Estimates the paper colour of a page photo: the average of bright, low-saturation
 * pixels (paper margins / background), ignoring the very top highlights (glare).
 */
export function estimatePaperColor(src: CanvasImageSource, w: number, h: number): [number, number, number] {
  const s = Math.min(1, 160 / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * s));
  const ch = Math.max(1, Math.round(h * s));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, cw, ch);
  const d = ctx.getImageData(0, 0, cw, ch).data;
  c.width = c.height = 0;

  const samples: { l: number; r: number; g: number; b: number }[] = [];
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255;
    const g = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    if (sat < 0.35) samples.push({ l: 0.2126 * r + 0.7152 * g + 0.0722 * b, r, g, b });
  }
  if (samples.length < 20) return [0.93, 0.9, 0.84];
  samples.sort((a, b) => a.l - b.l);
  // Take the 70th–95th percentile band: bright paper, excluding specular glare.
  const lo = Math.floor(samples.length * 0.7);
  const hi = Math.max(lo + 1, Math.floor(samples.length * 0.95));
  let r = 0, g = 0, b = 0;
  for (let i = lo; i < hi; i++) {
    r += samples[i].r;
    g += samples[i].g;
    b += samples[i].b;
  }
  const n = hi - lo;
  return [r / n, g / n, b / n];
}

/**
 * Guess where the spine gutter is on a flattened single page by comparing the
 * brightness of thin strips along the left and right edges. Returns the gutter
 * x position (0 = left edge, 1 = right edge) or -1 if neither side is clearly darker.
 */
export function estimateGutterX(src: CanvasImageSource, w: number, h: number): number {
  const s = Math.min(1, 200 / Math.max(w, h));
  const cw = Math.max(8, Math.round(w * s));
  const ch = Math.max(8, Math.round(h * s));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, cw, ch);
  const d = ctx.getImageData(0, 0, cw, ch).data;
  c.width = c.height = 0;
  const strip = Math.max(2, Math.round(cw * 0.07));
  const y0 = Math.round(ch * 0.1);
  const y1 = Math.round(ch * 0.9);
  const mean = (x0: number) => {
    let sum = 0, n = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x0 + strip; x++) {
        const i = (y * cw + x) * 4;
        sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        n++;
      }
    return sum / n;
  };
  const l = mean(0);
  const r = mean(cw - strip);
  const hi = Math.max(l, r);
  if (hi <= 0 || Math.abs(l - r) / hi < 0.1) return -1;
  return l < r ? 0 : 1;
}

/**
 * Paper colour sampled only from the outer border ring of a flattened page
 * (margins are nearly always bare paper), using the same bright, low-saturation
 * percentile band as {@link estimatePaperColor}. Falls back to the whole page
 * when the ring is mostly artwork (full-bleed illustrations).
 */
export function estimateBorderPaper(src: CanvasImageSource, w: number, h: number): [number, number, number] {
  const s = Math.min(1, 200 / Math.max(w, h));
  const cw = Math.max(8, Math.round(w * s));
  const ch = Math.max(8, Math.round(h * s));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, cw, ch);
  const d = ctx.getImageData(0, 0, cw, ch).data;
  c.width = c.height = 0;
  const bx = Math.max(2, Math.round(cw * 0.1));
  const by = Math.max(2, Math.round(ch * 0.1));
  // Skip the outermost 1.5% (crop slop: table, fingers, shadow line).
  const ex = Math.max(1, Math.round(cw * 0.015));
  const ey = Math.max(1, Math.round(ch * 0.015));
  const samples: { l: number; r: number; g: number; b: number }[] = [];
  let ring = 0;
  for (let y = ey; y < ch - ey; y++)
    for (let x = ex; x < cw - ex; x++) {
      if (x >= bx && x < cw - bx && y >= by && y < ch - by) continue;
      ring++;
      const i = (y * cw + x) * 4;
      const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx > 0 && (mx - mn) / mx < 0.3) samples.push({ l: 0.2126 * r + 0.7152 * g + 0.0722 * b, r, g, b });
    }
  if (samples.length < ring * 0.25) return estimatePaperColor(src, w, h);
  samples.sort((a, b) => a.l - b.l);
  const lo = Math.floor(samples.length * 0.55);
  const hi = Math.max(lo + 1, Math.floor(samples.length * 0.95));
  let r = 0, g = 0, b = 0;
  for (let i = lo; i < hi; i++) {
    r += samples[i].r;
    g += samples[i].g;
    b += samples[i].b;
  }
  const n = hi - lo;
  return [r / n, g / n, b / n];
}

const lin = (v: number) => Math.pow(Math.max(v, 0.05), 2.2);
const lumaOf = (c: [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/**
 * Linear paper luminance the grader will produce (before exposure) for a page,
 * mirroring the white-balance stage of the shader.
 */
export function gradedPaperLuma(paper: [number, number, number], wb: number): number {
  const p: [number, number, number] = [lin(paper[0]), lin(paper[1]), lin(paper[2])];
  const pl = lumaOf(p);
  const cream = [1, 0.962, 0.885];
  let g = [0, 1, 2].map((k) => (pl / p[k]) * cream[k]);
  const m = Math.max(...g);
  g = g.map((v) => v / m);
  const after = lumaOf([p[0] * g[0], p[1] * g[1], p[2] * g[2]]);
  const lift = Math.min(1.6, Math.max(1, 0.88 / Math.max(after, 0.05)));
  const wbGain = g.map((v) => 1 + (v * lift - 1) * wb);
  return lumaOf([p[0] * wbGain[0], p[1] * wbGain[1], p[2] * wbGain[2]]);
}

/**
 * Exposure (in stops) per page so every page's paper lands on the same
 * brightness: the 75th-percentile page is the target, so dim shots are lifted
 * to match the well-lit ones rather than everything being pulled down.
 */
export function matchExposures(papers: { paper: [number, number, number]; wb: number }[]): number[] {
  const f = papers.map((p) => gradedPaperLuma(p.paper, p.wb));
  const sorted = [...f].sort((a, b) => a - b);
  const T = sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * 0.75 + 0.5))];
  return f.map((fi) => Math.max(-1, Math.min(1, Math.log2(T / Math.max(fi, 1e-3)))));
}
