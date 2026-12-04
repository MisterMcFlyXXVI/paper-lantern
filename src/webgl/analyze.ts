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
