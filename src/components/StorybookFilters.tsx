import { useEffect } from 'react';

/**
 * Storybook look, shared by the whole interface:
 * - generates the cold-press paper tooth and the oak wood-grain textures once,
 *   offscreen, and exposes them as CSS variables: --paper-grain (for blend-mode
 *   overlays), --paper-tint (the same tooth pre-faded to 6%, to multiply into a
 *   surface) and --wood-grain (light streaks, multiplied into wood colors), plus
 *   --pigment and --pigment-light: transparent textures of dark or light specks
 *   that lie over any color without blend modes (safe on every browser);
 * - renders the hidden SVG filter definitions used by hand-inked frames
 *   (#ink-border), deckled paper edges (#deckle), watercolor spots
 *   (#wash-bleed), glowing fireflies (#firefly-glow) and the circus pen
 *   wobble (#pen-wobble).
 */
export function StorybookFilters() {
  useEffect(() => {
    installTextures();
  }, []);
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
      <defs>
        <filter id="ink-border" x="-4%" y="-4%" width="108%" height="108%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="11" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* Pen wobble for Circus McGurkus ink outlines (applied to border paths only, never to text). */}
        <filter id="pen-wobble" x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="5" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="deckle" x="-3%" y="-3%" width="106%" height="106%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="wash-bleed" x="-30%" y="-30%" width="160%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="4" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" result="bled" />
          <feGaussianBlur in="bled" stdDeviation="0.6" />
        </filter>
        {/* Flat gouache: faint pigment mottling inside a painted shape (no shine). */}
        <filter id="gouache" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.42 0 0 0 -0.16" result="specks" />
          <feComposite in="specks" in2="SourceGraphic" operator="in" result="pigment" />
          <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="21" result="wash" />
          <feColorMatrix in="wash" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.3 0 0 0 -0.12" result="bloom" />
          <feComposite in="bloom" in2="SourceGraphic" operator="in" result="lighter" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="lighter" />
            <feMergeNode in="pigment" />
          </feMerge>
        </filter>
        <filter id="firefly-glow" x="-300%" y="-300%" width="700%" height="700%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  );
}

let installed = false;

function installTextures() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const root = document.documentElement.style;
  const grain = paperGrain(256);
  void toURL(grain, 256, 256).then((u) => u && root.setProperty('--paper-grain', `url("${u}")`));
  void toURL(fade(grain, 0.06), 256, 256).then((u) => u && root.setProperty('--paper-tint', `url("${u}")`));
  void toURL(woodGrain(512, 64), 512, 64).then((u) => u && root.setProperty('--wood-grain', `url("${u}")`));
  void toURL(specks(grain, 'dark'), 256, 256).then((u) => u && root.setProperty('--pigment', `url("${u}")`));
  void toURL(specks(grain, 'light'), 256, 256).then((u) => u && root.setProperty('--pigment-light', `url("${u}")`));
}

/** Small seeded PRNG so the textures look the same on every launch. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise on a lattice that wraps, so the texture tiles seamlessly. */
function tileNoise(w: number, h: number, px: number, py: number, seed: number) {
  const r = rng(seed);
  const lat = new Float32Array(px * py).map(() => r());
  const out = new Float32Array(w * h);
  const fade = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++) {
    const gy = (y / h) * py;
    const y0 = Math.floor(gy);
    const ty = fade(gy - y0);
    const r0 = (y0 % py) * px;
    const r1 = ((y0 + 1) % py) * px;
    for (let x = 0; x < w; x++) {
      const gx = (x / w) * px;
      const x0 = Math.floor(gx);
      const tx = fade(gx - x0);
      const c0 = x0 % px;
      const c1 = (x0 + 1) % px;
      const a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * tx;
      const b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * tx;
      out[y * w + x] = a + (b - a) * ty;
    }
  }
  return out;
}

/** Cold-press watercolor paper: a bumpy "tooth" height field, lit from the top left. */
function paperGrain(n: number) {
  const octaves: [number, number][] = [
    [4, 0.12],
    [8, 0.18],
    [16, 0.24],
    [32, 0.2],
    [64, 0.14],
    [128, 0.08],
    [256, 0.06],
  ];
  const hgt = new Float32Array(n * n);
  octaves.forEach(([p, wgt], i) => {
    const o = tileNoise(n, n, p, p, 101 + i * 17);
    for (let k = 0; k < hgt.length; k++) hgt[k] += o[k] * wgt;
  });
  // Cold-press tooth: rounded bumps with soft pits between them.
  for (let k = 0; k < hgt.length; k++) hgt[k] = Math.pow(hgt[k], 1.35);
  const px = new Uint8ClampedArray(n * n * 4);
  const at = (x: number, y: number) => hgt[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = at(x + 1, y) - at(x - 1, y);
      const dy = at(x, y + 1) - at(x, y - 1);
      const lit = -(dx * 0.7 + dy * 0.7) * 900;
      const v = 128 + lit + (at(x, y) - 0.45) * 90;
      const i = (y * n + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = 255;
    }
  }
  return px;
}

/**
 * Oak grain as light streaks (white with darker growth lines), meant to be
 * multiplied into a wood color; tiles in both directions.
 */
function woodGrain(w: number, h: number) {
  const a = tileNoise(w, h, 5, 10, 7);
  const b = tileNoise(w, h, 11, 28, 19);
  const c = tileNoise(w, h, 40, 64, 23);
  const px = new Uint8ClampedArray(w * h * 4);
  for (let k = 0; k < w * h; k++) {
    const n = a[k] * 0.6 + b[k] * 0.3 + c[k] * 0.1;
    const line = Math.pow(Math.abs(Math.sin(n * 9 * Math.PI)), 6); // thin darker growth lines
    const t = Math.min(1, Math.max(0, 0.62 + (b[k] - 0.5) * 0.5 + (c[k] - 0.5) * 0.2 - line * 0.32));
    const v = 150 + t * 105;
    const i = k * 4;
    px[i] = v;
    px[i + 1] = v * 0.97;
    px[i + 2] = v * 0.93;
    px[i + 3] = 255;
  }
  return px;
}

/** The grain as it looks multiplied in at `amount` opacity: 1 - amount + amount * grain. */
function fade(src: Uint8ClampedArray, amount: number) {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const v = 255 * (1 - amount) + src[i] * amount;
    out[i] = out[i + 1] = out[i + 2] = v;
    out[i + 3] = 255;
  }
  return out;
}

/** The paper tooth as see-through specks: shadowed pits (dark) or lit bumps (light). */
function specks(src: Uint8ClampedArray, kind: 'dark' | 'light') {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const v = src[i];
    const a = kind === 'dark' ? Math.max(0, (138 - v) / 138) : Math.max(0, (v - 118) / 137);
    const c = kind === 'dark' ? 30 : 255;
    out[i] = out[i + 1] = out[i + 2] = c;
    out[i + 3] = Math.min(255, a * (kind === 'dark' ? 20 : 15));
  }
  return out;
}

async function toURL(data: Uint8ClampedArray, w: number, h: number): Promise<string | null> {
  try {
    const img = new ImageData(data as Uint8ClampedArray<ArrayBuffer>, w, h);
    let blob: Blob | null;
    if (typeof OffscreenCanvas !== 'undefined') {
      const c = new OffscreenCanvas(w, h);
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      ctx.putImageData(img, 0, 0);
      blob = await c.convertToBlob({ type: 'image/png' });
    } else {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')?.putImageData(img, 0, 0);
      blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
    }
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}
