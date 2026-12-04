import { useEffect } from 'react';

/**
 * Storybook look, shared by the whole interface:
 * - generates the cold-press paper tooth and walnut wood-grain textures once,
 *   offscreen, and exposes them as CSS variables (--paper-grain, --wood-grain);
 * - renders the hidden SVG filter definitions used by hand-inked frames
 *   (#ink-border), watercolor spots (#wash-bleed) and glowing fireflies
 *   (#firefly-glow).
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
        <filter id="wash-bleed" x="-30%" y="-30%" width="160%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="4" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" result="bled" />
          <feGaussianBlur in="bled" stdDeviation="0.6" />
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
  void toURL(paperGrain(256), 256, 256).then((u) => u && root.setProperty('--paper-grain', `url("${u}")`));
  void toURL(woodGrain(512, 64), 512, 64).then((u) => u && root.setProperty('--wood-grain', `url("${u}")`));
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

/** Walnut plank: long streaky grain with darker growth lines; tiles in both directions. */
function woodGrain(w: number, h: number) {
  const a = tileNoise(w, h, 5, 10, 7);
  const b = tileNoise(w, h, 11, 28, 19);
  const c = tileNoise(w, h, 40, 64, 23);
  const px = new Uint8ClampedArray(w * h * 4);
  const dark = [46, 29, 17];
  const light = [122, 82, 50];
  for (let k = 0; k < w * h; k++) {
    const n = a[k] * 0.6 + b[k] * 0.3 + c[k] * 0.1;
    const rings = n * 9;
    const line = Math.pow(Math.abs(Math.sin(rings * Math.PI)), 6); // thin darker grain lines
    const t = Math.min(1, Math.max(0, 0.35 + (b[k] - 0.5) * 0.7 + (c[k] - 0.5) * 0.25 - line * 0.35));
    const i = k * 4;
    px[i] = dark[0] + (light[0] - dark[0]) * t;
    px[i + 1] = dark[1] + (light[1] - dark[1]) * t;
    px[i + 2] = dark[2] + (light[2] - dark[2]) * t;
    px[i + 3] = 255;
  }
  return px;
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
