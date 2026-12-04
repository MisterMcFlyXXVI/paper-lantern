/** Shared watercolour painting helpers for the procedurally painted starter books. */
import { makeCanvas, releaseCanvas } from '../../lib/image';

export type Ctx = CanvasRenderingContext2D;

/** Deterministic PRNG so starter books look identical on every device. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft watercolour wash: many jittered translucent polygons. */
export function wash(ctx: Ctx, r: () => number, cx: number, cy: number, rad: number, color: string, layers = 14, alpha = 0.06) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let l = 0; l < layers; l++) {
    ctx.beginPath();
    const n = 18;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = rad * (0.75 + r() * 0.45);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr * (0.8 + r() * 0.3);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function paperGrain(ctx: Ctx, w: number, h: number, r: () => number) {
  const tile = makeCanvas(256, 256);
  const t = tile.getContext('2d')!;
  const img = t.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (r() - 0.5) * 60;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 22;
  }
  t.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(tile, 'repeat')!;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  releaseCanvas(tile);
}

export function sky(ctx: Ctx, w: number, h: number, top: string, bottom: string) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function stars(ctx: Ctx, r: () => number, w: number, h: number, n: number) {
  ctx.save();
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    const s = 1 + r() * 3.2;
    ctx.globalAlpha = 0.4 + r() * 0.6;
    ctx.fillStyle = '#FFF2D0';
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function hills(ctx: Ctx, r: () => number, w: number, h: number, baseY: number, amp: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, baseY);
  const seg = 6;
  for (let i = 0; i <= seg; i++) {
    const x = (i / seg) * w;
    const y = baseY - Math.sin(i * 1.3 + r() * 2) * amp - r() * amp * 0.3;
    ctx.quadraticCurveTo(x - w / seg / 2, y - amp * 0.4, x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function moon(ctx: Ctx, x: number, y: number, rad: number, glow: number) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, rad * 0.2, x, y, rad * (2 + glow * 2));
  g.addColorStop(0, `rgba(255,236,190,${0.55 * glow})`);
  g.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - rad * 5, y - rad * 5, rad * 10, rad * 10);
  ctx.fillStyle = glow > 0.4 ? '#FFF1CC' : '#CFC6B6';
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#8a7a60';
  for (const [dx, dy, s] of [[-0.3, -0.2, 0.18], [0.25, 0.1, 0.12], [-0.05, 0.35, 0.1]]) {
    ctx.beginPath();
    ctx.arc(x + dx * rad, y + dy * rad, s * rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function tree(ctx: Ctx, r: () => number, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.fillStyle = '#3b2a1e';
  ctx.fillRect(x - s * 0.06, y - s * 0.4, s * 0.12, s * 0.45);
  for (let i = 0; i < 4; i++) {
    wash(ctx, r, x + (r() - 0.5) * s * 0.3, y - s * (0.55 + i * 0.12), s * (0.38 - i * 0.06), color, 6, 0.28);
  }
  ctx.restore();
}

export function lantern(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, s * 3.2);
  g.addColorStop(0, 'rgba(255,200,120,0.55)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - s * 4, y - s * 4, s * 8, s * 8);
  ctx.strokeStyle = '#5a3a1e';
  ctx.lineWidth = s * 0.08;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.2);
  ctx.lineTo(x, y - s * 0.7);
  ctx.stroke();
  const p = ctx.createRadialGradient(x, y - s * 0.1, s * 0.1, x, y, s * 0.8);
  p.addColorStop(0, '#FFE6AE');
  p.addColorStop(1, '#D9792A');
  ctx.fillStyle = p;
  ctx.beginPath();
  ctx.ellipse(x, y, s * 0.55, s * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,70,20,0.45)';
  ctx.lineWidth = s * 0.04;
  for (const dx of [-0.25, 0, 0.25]) {
    ctx.beginPath();
    ctx.ellipse(x + dx * s * 0.4, y, s * 0.55 * (1 - Math.abs(dx) * 1.6), s * 0.7, 0, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(x - s * 0.3, y - s * 0.78, s * 0.6, s * 0.12);
  ctx.fillRect(x - s * 0.3, y + s * 0.66, s * 0.6, s * 0.12);
  ctx.restore();
}

export function fox(ctx: Ctx, r: () => number, x: number, y: number, s: number, flip = false) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  // tail
  wash(ctx, r, -s * 0.9, -s * 0.1, s * 0.45, '#D9662A', 6, 0.35);
  ctx.fillStyle = '#FFF4E6';
  ctx.beginPath();
  ctx.ellipse(-s * 1.25, -s * 0.2, s * 0.16, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // body
  ctx.fillStyle = '#E07434';
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.62, s * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  // head
  ctx.beginPath();
  ctx.ellipse(s * 0.6, -s * 0.38, s * 0.3, s * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 0.45, -s * 0.55);
  ctx.lineTo(s * 0.5, -s * 0.85);
  ctx.lineTo(s * 0.63, -s * 0.6);
  ctx.moveTo(s * 0.66, -s * 0.6);
  ctx.lineTo(s * 0.8, -s * 0.85);
  ctx.lineTo(s * 0.82, -s * 0.52);
  ctx.fill();
  ctx.fillStyle = '#FFF4E6';
  ctx.beginPath();
  ctx.ellipse(s * 0.78, -s * 0.3, s * 0.15, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1b12';
  ctx.beginPath();
  ctx.arc(s * 0.93, -s * 0.32, s * 0.035, 0, Math.PI * 2);
  ctx.arc(s * 0.68, -s * 0.44, s * 0.03, 0, Math.PI * 2);
  ctx.fill();
  // legs
  ctx.fillStyle = '#3b2418';
  for (const lx of [-0.35, -0.15, 0.2, 0.4]) ctx.fillRect(lx * s, s * 0.25, s * 0.08, s * 0.3);
  ctx.restore();
}

/** A tiny mouse with a minuscule note — a secret detail for the Spyglass. */
export function tinyMouse(ctx: Ctx, x: number, y: number, s: number, note: string) {
  ctx.save();
  ctx.fillStyle = '#9b8e80';
  ctx.beginPath();
  ctx.ellipse(x, y, s, s * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + s * 0.9, y - s * 0.3, s * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e7b3b0';
  ctx.beginPath();
  ctx.arc(x + s * 0.85, y - s * 0.8, s * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9b8e80';
  ctx.lineWidth = s * 0.12;
  ctx.beginPath();
  ctx.moveTo(x - s, y);
  ctx.quadraticCurveTo(x - s * 2, y - s * 0.8, x - s * 2.4, y + s * 0.2);
  ctx.stroke();
  // note card
  ctx.fillStyle = '#FFF8EA';
  ctx.fillRect(x + s * 1.5, y - s * 1.6, s * 6.5, s * 2.1);
  ctx.strokeStyle = '#B88A55';
  ctx.lineWidth = s * 0.08;
  ctx.strokeRect(x + s * 1.5, y - s * 1.6, s * 6.5, s * 2.1);
  ctx.fillStyle = '#5a3a1e';
  ctx.font = `italic ${s * 0.55}px Georgia, serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(note, x + s * 1.75, y - s * 0.55, s * 6);
  ctx.restore();
}

export function wrapText(ctx: Ctx, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
  return y;
}

export function storyText(ctx: Ctx, w: number, h: number, text: string, pos: 'top' | 'bottom', dark = true) {
  ctx.save();
  const fs = Math.round(w * 0.04);
  ctx.font = `500 ${fs}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const boxH = fs * 4.2;
  const y0 = pos === 'top' ? h * 0.06 : h - boxH - h * 0.05;
  ctx.fillStyle = dark ? 'rgba(20,18,16,0.38)' : 'rgba(255,248,234,0.72)';
  ctx.beginPath();
  ctx.roundRect(w * 0.07, y0, w * 0.86, boxH, fs * 0.6);
  ctx.fill();
  ctx.fillStyle = dark ? '#FFF4E0' : '#3b2a1e';
  wrapText(ctx, text, w / 2, y0 + fs * 1.55, w * 0.78, fs * 1.3);
  ctx.restore();
}

export function titlePage(ctx: Ctx, w: number, h: number, title: string, author: string) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFF4E0';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = w * 0.02;
  const fs = Math.round(w * 0.085);
  ctx.font = `600 ${fs}px Georgia, serif`;
  const lines = title.split('\n');
  lines.forEach((l, i) => ctx.fillText(l, w / 2, h * 0.16 + i * fs * 1.1));
  ctx.font = `italic ${Math.round(w * 0.035)}px Georgia, serif`;
  ctx.fillStyle = '#F2B86A';
  ctx.fillText(author, w / 2, h * 0.16 + lines.length * fs * 1.1 + w * 0.02);
  ctx.restore();
}


// ============================================================================
// Phase 2 brushes: layered watercolour + ink line work
// ============================================================================

export const SERIF = '"Fraunces Variable", Georgia, "Times New Roman", serif';

/** Make sure the bundled serif is ready before painting text (best-effort, 1.5s cap). */
export async function ensureFonts() {
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`600 64px ${SERIF}`),
        document.fonts.load(`italic 400 32px ${SERIF}`),
        document.fonts.load(`400 40px ${SERIF}`),
      ]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    /* fall back to Georgia */
  }
}

type Pt2 = [number, number];

/** Jittered closed outline around an ellipse — the basis of every organic shape. */
export function blobPts(r: () => number, cx: number, cy: number, rx: number, ry: number, n = 22, wob = 0.12): Pt2[] {
  const pts: Pt2[] = [];
  const phase = r() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (r() - 0.5) * wob * 2 + Math.sin(a * 3 + phase) * wob * 0.5;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return pts;
}

function smoothPath(ctx: Ctx, pts: Pt2[], closed = true, sharp = false) {
  const n = pts.length;
  ctx.beginPath();
  if (sharp) {
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (closed) ctx.closePath();
    return;
  }
  const mid = (a: Pt2, b: Pt2): Pt2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (closed) {
    const s = mid(pts[n - 1], pts[0]);
    ctx.moveTo(s[0], s[1]);
    for (let i = 0; i < n; i++) {
      const m = mid(pts[i], pts[(i + 1) % n]);
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n - 1; i++) {
      const m = mid(pts[i], pts[i + 1]);
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
    }
    ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
  }
}

/**
 * Watercolour fill: several translucent, slightly shifted glazes, a darker
 * pigment-pooled edge, and granulation speckles clipped to the shape.
 */
export function wcShape(ctx: Ctx, r: () => number, pts: Pt2[], color: string, opts: { alpha?: number; layers?: number; edge?: number; grain?: number; sharp?: boolean } = {}) {
  const { alpha = 0.32, layers = 4, edge = 0.35, grain = 0.5, sharp = false } = opts;
  ctx.save();
  ctx.fillStyle = color;
  for (let l = 0; l < layers; l++) {
    const j = pts.map(([x, y]) => [x + (r() - 0.5) * 10, y + (r() - 0.5) * 10] as Pt2);
    ctx.globalAlpha = alpha / (1 + l * 0.25);
    smoothPath(ctx, j, true, sharp);
    ctx.fill();
  }
  // pooled pigment edge
  ctx.globalAlpha = edge * 0.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.filter = 'blur(1px)';
  smoothPath(ctx, pts, true, sharp);
  ctx.stroke();
  ctx.filter = 'none';
  // granulation
  if (grain > 0) {
    smoothPath(ctx, pts, true, sharp);
    ctx.clip();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of pts) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
    const count = Math.min(2500, ((maxX - minX) * (maxY - minY)) / 260) * grain;
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < count; i++) {
      ctx.fillRect(minX + r() * (maxX - minX), minY + r() * (maxY - minY), 1 + r() * 2, 1 + r() * 2);
    }
  }
  ctx.restore();
}

/** Sketchy ink line: two slightly offset passes with tapering alpha. */
export function ink(ctx: Ctx, r: () => number, pts: Pt2[], width = 2.4, color = '#2b1d14', closed = false, sharp = false) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.globalAlpha = pass ? 0.45 : 0.9;
    ctx.lineWidth = pass ? width * 0.6 : width;
    const j = pts.map(([x, y]) => [x + (r() - 0.5) * 2.2, y + (r() - 0.5) * 2.2] as Pt2);
    smoothPath(ctx, j, closed, sharp);
    ctx.stroke();
  }
  ctx.restore();
}

export function inkBlob(ctx: Ctx, r: () => number, cx: number, cy: number, rx: number, ry: number, fill: string, w = 2.2) {
  const pts = blobPts(r, cx, cy, rx, ry, 18, 0.05);
  wcShape(ctx, r, pts, fill, { alpha: 0.75, layers: 2, grain: 0.3 });
  ink(ctx, r, pts, w, '#2b1d14', true);
}

/** Soft night-sky gradient with cloudy watercolour blooms. */
export function nightSky(ctx: Ctx, r: () => number, x: number, y: number, w: number, h: number, top: string, bottom: string, blooms: string[]) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 9; i++) {
    const c = blooms[i % blooms.length];
    wcShape(ctx, r, blobPts(r, x + r() * w, y + r() * h * 0.7, w * (0.08 + r() * 0.12), h * (0.05 + r() * 0.08), 20, 0.2), c, { alpha: 0.08, layers: 5, edge: 0.15, grain: 0.15 });
  }
}

export function starDust(ctx: Ctx, r: () => number, x: number, y: number, w: number, h: number, n: number) {
  ctx.save();
  for (let i = 0; i < n; i++) {
    const sx = x + r() * w, sy = y + r() * h, s = 0.8 + r() * 2.6;
    ctx.globalAlpha = 0.35 + r() * 0.65;
    ctx.fillStyle = r() > 0.85 ? '#FFD98C' : '#FFF4DA';
    ctx.beginPath();
    ctx.arc(sx, sy, s, 0, Math.PI * 2);
    ctx.fill();
    if (s > 2.8) {
      ctx.globalAlpha *= 0.6;
      ctx.fillRect(sx - s * 3, sy - 0.5, s * 6, 1);
      ctx.fillRect(sx - 0.5, sy - s * 3, 1, s * 6);
    }
  }
  ctx.restore();
}

/** A named constellation: joined stars with a tiny italic label (Spyglass bait). */
export function constellation(ctx: Ctx, pts: Pt2[], label: string, scale = 1) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,236,190,0.35)';
  ctx.lineWidth = 1.2 * scale;
  ctx.setLineDash([4 * scale, 5 * scale]);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
  for (const [x, y] of pts) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 10 * scale);
    g.addColorStop(0, 'rgba(255,240,200,0.95)');
    g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 10 * scale, y - 10 * scale, 20 * scale, 20 * scale);
    ctx.fillStyle = '#FFF6DE';
    ctx.beginPath();
    ctx.arc(x, y, 2.6 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,236,190,0.75)';
  ctx.font = `italic ${11 * scale}px ${SERIF}`;
  const [lx, ly] = pts[pts.length - 1];
  ctx.fillText(label, lx + 8 * scale, ly + 16 * scale);
  ctx.restore();
}

/** Rolling ground with ink horizon line and watercolour glazing. */
export function ground(ctx: Ctx, r: () => number, x0: number, w: number, baseY: number, amp: number, bottom: number, color: string, freq = 1) {
  const pts: Pt2[] = [];
  const seg = 14;
  const ph = r() * 6;
  for (let i = 0; i <= seg; i++) {
    const x = x0 + (i / seg) * w;
    pts.push([x, baseY - Math.sin(i * 0.7 * freq + ph) * amp - Math.sin(i * 1.9 * freq + ph * 2) * amp * 0.3]);
  }
  const poly: Pt2[] = [[x0 - 20, bottom + 20], ...pts, [x0 + w + 20, bottom + 20]];
  wcShape(ctx, r, poly, color, { alpha: 0.55, layers: 3, edge: 0.6, grain: 0.6 });
  ink(ctx, r, pts, 2, 'rgba(30,24,18,0.55)');
}

/** Dense textured foliage clump: many tiny leaves over a soft wash. */
export function foliage(ctx: Ctx, r: () => number, cx: number, cy: number, rad: number, palette: string[], leaves = 160) {
  wcShape(ctx, r, blobPts(r, cx, cy, rad, rad * 0.85, 24, 0.18), palette[0], { alpha: 0.45, layers: 3, edge: 0.5, grain: 0.5 });
  ctx.save();
  for (let i = 0; i < leaves; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad * 0.95;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.85;
    const s = rad * (0.05 + r() * 0.05);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r() * Math.PI * 2);
    ctx.globalAlpha = 0.55 + r() * 0.35;
    ctx.fillStyle = palette[1 + Math.floor(r() * (palette.length - 1))];
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    if (r() > 0.6) {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#1d2a1c';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function inkTree(ctx: Ctx, r: () => number, x: number, y: number, h: number, palette: string[]) {
  const trunk: Pt2[] = [[x - h * 0.05, y], [x - h * 0.03, y - h * 0.45], [x - h * 0.06, y - h * 0.62], [x + h * 0.06, y - h * 0.62], [x + h * 0.03, y - h * 0.45], [x + h * 0.05, y]];
  wcShape(ctx, r, trunk, '#5a3b25', { alpha: 0.85, layers: 2, grain: 0.4 });
  ink(ctx, r, trunk, 2.2, '#2b1d14', true);
  foliage(ctx, r, x, y - h * 0.72, h * 0.34, palette, 140);
  foliage(ctx, r, x - h * 0.2, y - h * 0.6, h * 0.22, palette, 70);
  foliage(ctx, r, x + h * 0.2, y - h * 0.62, h * 0.24, palette, 80);
}

export function pine(ctx: Ctx, r: () => number, x: number, y: number, h: number, color: string) {
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const ty = y - h * (0.15 + i * 0.17);
    const tw = h * (0.32 - i * 0.05);
    const pts: Pt2[] = [[x - tw, ty], [x, ty - h * 0.3], [x + tw, ty]];
    wcShape(ctx, r, pts, color, { alpha: 0.5, layers: 3, edge: 0.6, grain: 0.4, sharp: true });
    ink(ctx, r, pts, 1.6, 'rgba(20,28,22,0.7)', false, true);
  }
  ctx.fillStyle = '#3b2a1e';
  ctx.fillRect(x - h * 0.025, y - h * 0.16, h * 0.05, h * 0.16);
}

export function grass(ctx: Ctx, r: () => number, x0: number, w: number, y: number, h: number, colors: string[], n: number) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * w, hh = h * (0.4 + r() * 0.8), lean = (r() - 0.5) * h * 0.5;
    ctx.strokeStyle = colors[Math.floor(r() * colors.length)];
    ctx.globalAlpha = 0.5 + r() * 0.5;
    ctx.lineWidth = 1 + r() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y + r() * 10);
    ctx.quadraticCurveTo(x + lean * 0.3, y - hh * 0.6, x + lean, y - hh);
    ctx.stroke();
  }
  ctx.restore();
}

export function flowers(ctx: Ctx, r: () => number, x0: number, w: number, y: number, n: number, colors: string[]) {
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * w, yy = y + r() * 40, s = 5 + r() * 6;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * s, yy + Math.sin(a) * s, s * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#F6D36B';
    ctx.beginPath();
    ctx.arc(x, yy, s * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function fireflies(ctx: Ctx, r: () => number, x: number, y: number, w: number, h: number, n: number) {
  ctx.save();
  for (let i = 0; i < n; i++) {
    const fx = x + r() * w, fy = y + r() * h, s = 3 + r() * 4;
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, s * 5);
    g.addColorStop(0, 'rgba(255,230,140,0.9)');
    g.addColorStop(0.3, 'rgba(255,210,90,0.35)');
    g.addColorStop(1, 'rgba(255,210,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - s * 5, fy - s * 5, s * 10, s * 10);
  }
  ctx.restore();
}

export function mushroom(ctx: Ctx, r: () => number, x: number, y: number, s: number, cap = '#C8553D') {
  const stem: Pt2[] = [[x - s * 0.18, y], [x - s * 0.14, y - s * 0.6], [x + s * 0.14, y - s * 0.6], [x + s * 0.18, y]];
  wcShape(ctx, r, stem, '#F2E6D0', { alpha: 0.9, layers: 2, grain: 0 });
  ink(ctx, r, stem, 1.4, '#2b1d14', true);
  const capPts: Pt2[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI;
    capPts.push([x + Math.cos(a) * s * 0.55, y - s * 0.6 + Math.sin(a) * s * 0.42]);
  }
  wcShape(ctx, r, capPts, cap, { alpha: 0.85, layers: 2, grain: 0.3 });
  ink(ctx, r, [...capPts, capPts[0]], 1.6, '#2b1d14');
  ctx.fillStyle = '#FFF4E0';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(x + (r() - 0.5) * s * 0.7, y - s * (0.75 + r() * 0.2), s * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function inkHouse(ctx: Ctx, r: () => number, x: number, y: number, s: number, wall: string, roof: string, lit: boolean) {
  const body: Pt2[] = [[x - s * 0.5, y], [x - s * 0.5, y - s * 0.6], [x + s * 0.5, y - s * 0.6], [x + s * 0.5, y]];
  wcShape(ctx, r, body, wall, { alpha: 0.8, layers: 2, grain: 0.4, sharp: true });
  ink(ctx, r, body, 2, '#2b1d14', true, true);
  const rf: Pt2[] = [[x - s * 0.62, y - s * 0.58], [x, y - s * 1.08], [x + s * 0.62, y - s * 0.58]];
  wcShape(ctx, r, rf, roof, { alpha: 0.85, layers: 2, grain: 0.5, sharp: true });
  ink(ctx, r, rf, 2.2, '#2b1d14', true, true);
  // chimney
  const ch: Pt2[] = [[x + s * 0.22, y - s * 0.8], [x + s * 0.22, y - s * 1.02], [x + s * 0.36, y - s * 1.02], [x + s * 0.36, y - s * 0.7]];
  wcShape(ctx, r, ch, roof, { alpha: 0.9, layers: 1, grain: 0, sharp: true });
  ink(ctx, r, ch, 1.6, '#2b1d14', false, true);
  // window
  const wx = x - s * 0.18, wy = y - s * 0.38;
  if (lit) {
    const g = ctx.createRadialGradient(wx, wy, 0, wx, wy, s * 0.6);
    g.addColorStop(0, 'rgba(255,200,110,0.55)');
    g.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(wx - s * 0.6, wy - s * 0.6, s * 1.2, s * 1.2);
  }
  ctx.fillStyle = lit ? '#FFD58A' : '#3a3550';
  ctx.fillRect(wx - s * 0.11, wy - s * 0.11, s * 0.22, s * 0.22);
  ink(ctx, r, [[wx - s * 0.11, wy - s * 0.11], [wx + s * 0.11, wy - s * 0.11], [wx + s * 0.11, wy + s * 0.11], [wx - s * 0.11, wy + s * 0.11]], 1.4, '#2b1d14', true, true);
  ink(ctx, r, [[wx, wy - s * 0.11], [wx, wy + s * 0.11]], 1);
  ink(ctx, r, [[wx - s * 0.11, wy], [wx + s * 0.11, wy]], 1);
  // door
  ink(ctx, r, [[x + s * 0.08, y], [x + s * 0.08, y - s * 0.32], [x + s * 0.3, y - s * 0.32], [x + s * 0.3, y]], 1.6, '#2b1d14', false, true);
}

// ---- tiny hidden critters (sized for Spyglass discovery) -------------------

export function owl(ctx: Ctx, r: () => number, x: number, y: number, s: number) {
  inkBlob(ctx, r, x, y, s * 0.5, s * 0.65, '#8A6A4E', 1.6);
  inkBlob(ctx, r, x, y + s * 0.15, s * 0.32, s * 0.4, '#D9C2A0', 1);
  for (const dx of [-0.2, 0.2]) {
    ctx.fillStyle = '#FFF4DA';
    ctx.beginPath();
    ctx.arc(x + dx * s, y - s * 0.25, s * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b1d14';
    ctx.beginPath();
    ctx.arc(x + dx * s, y - s * 0.25, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#E0A23A';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.06, y - s * 0.12);
  ctx.lineTo(x + s * 0.06, y - s * 0.12);
  ctx.lineTo(x, y - s * 0.02);
  ctx.fill();
  ink(ctx, r, [[x - s * 0.4, y - s * 0.5], [x - s * 0.3, y - s * 0.72], [x - s * 0.18, y - s * 0.55]], 1.4);
  ink(ctx, r, [[x + s * 0.4, y - s * 0.5], [x + s * 0.3, y - s * 0.72], [x + s * 0.18, y - s * 0.55]], 1.4);
}

export function snail(ctx: Ctx, r: () => number, x: number, y: number, s: number) {
  inkBlob(ctx, r, x, y, s * 0.7, s * 0.18, '#C9B79A', 1.2);
  inkBlob(ctx, r, x - s * 0.1, y - s * 0.35, s * 0.4, s * 0.38, '#B5703E', 1.4);
  const sp: Pt2[] = [];
  for (let i = 0; i < 30; i++) {
    const a = i * 0.45, d = s * 0.3 * (1 - i / 32);
    sp.push([x - s * 0.1 + Math.cos(a) * d, y - s * 0.35 + Math.sin(a) * d]);
  }
  ink(ctx, r, sp, 1);
  ink(ctx, r, [[x + s * 0.55, y - s * 0.1], [x + s * 0.7, y - s * 0.45]], 1);
  ink(ctx, r, [[x + s * 0.5, y - s * 0.1], [x + s * 0.55, y - s * 0.45]], 1);
}

export function hedgehog(ctx: Ctx, r: () => number, x: number, y: number, s: number) {
  ctx.save();
  ctx.strokeStyle = '#4a3526';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 70; i++) {
    const a = Math.PI + r() * Math.PI, d = s * (0.35 + r() * 0.25);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * s * 0.2, y + Math.sin(a) * s * 0.1);
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7);
    ctx.stroke();
  }
  ctx.restore();
  inkBlob(ctx, r, x + s * 0.45, y - s * 0.02, s * 0.22, s * 0.14, '#D8B894', 1.1);
  ctx.fillStyle = '#2b1d14';
  ctx.beginPath();
  ctx.arc(x + s * 0.66, y - s * 0.02, s * 0.04, 0, Math.PI * 2);
  ctx.arc(x + s * 0.47, y - s * 0.08, s * 0.03, 0, Math.PI * 2);
  ctx.fill();
}

export function ladybug(ctx: Ctx, r: () => number, x: number, y: number, s: number) {
  inkBlob(ctx, r, x, y, s * 0.5, s * 0.4, '#C8322A', 1);
  ctx.fillStyle = '#2b1d14';
  ctx.beginPath();
  ctx.arc(x + s * 0.45, y, s * 0.2, 0, Math.PI * 2);
  for (const [dx, dy] of [[-0.2, -0.15], [-0.15, 0.18], [0.1, -0.2], [0.12, 0.16]]) ctx.arc(x + dx * s, y + dy * s, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

export function frog(ctx: Ctx, r: () => number, x: number, y: number, s: number) {
  inkBlob(ctx, r, x, y, s * 0.55, s * 0.35, '#7FA35A', 1.3);
  for (const dx of [-0.22, 0.22]) {
    inkBlob(ctx, r, x + dx * s, y - s * 0.32, s * 0.13, s * 0.13, '#9CC076', 1);
    ctx.fillStyle = '#2b1d14';
    ctx.beginPath();
    ctx.arc(x + dx * s, y - s * 0.33, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
  ink(ctx, r, [[x - s * 0.2, y - s * 0.08], [x, y], [x + s * 0.2, y - s * 0.08]], 1);
}

export function rabbit(ctx: Ctx, r: () => number, x: number, y: number, s: number) {
  inkBlob(ctx, r, x, y, s * 0.45, s * 0.35, '#D9CFC2', 1.3);
  inkBlob(ctx, r, x + s * 0.38, y - s * 0.3, s * 0.22, s * 0.2, '#D9CFC2', 1.2);
  inkBlob(ctx, r, x + s * 0.32, y - s * 0.7, s * 0.07, s * 0.25, '#E8DCD0', 1);
  inkBlob(ctx, r, x + s * 0.44, y - s * 0.68, s * 0.07, s * 0.24, '#E8DCD0', 1);
  ctx.fillStyle = '#2b1d14';
  ctx.beginPath();
  ctx.arc(x + s * 0.46, y - s * 0.33, s * 0.035, 0, Math.PI * 2);
  ctx.fill();
}

/** Parchment story card with a drop cap — legible serif text for reading aloud. */
export function storyCard(ctx: Ctx, x: number, y: number, w: number, text: string, fs: number, dropCapColor = '#B5621E') {
  ctx.save();
  ctx.font = `400 ${fs}px ${SERIF}`;
  const lh = fs * 1.38;
  const pad = fs * 0.9;
  const capFs = fs * 2.5;
  // Drop cap = any opening punctuation plus the first letter (e.g. “T).
  const capLen = Math.max(1, (text.match(/^[^\p{L}\p{N}]*[\p{L}\p{N}]/u)?.[0].length ?? 1));
  const cap = text.slice(0, capLen);
  const capW = (() => {
    ctx.font = `600 ${capFs}px ${SERIF}`;
    return ctx.measureText(cap).width + fs * 0.35;
  })();
  ctx.font = `400 ${fs}px ${SERIF}`;
  // Wrap with the first two lines indented by the drop cap.
  const words = text.slice(capLen).split(' ');
  const lines: string[] = [];
  let line = '';
  const maxW = (i: number) => w - pad * 2 - (i < 2 ? capW : 0);
  for (const word of words) {
    const t = line ? `${line} ${word}` : word;
    if (ctx.measureText(t).width > maxW(lines.length) && line) {
      lines.push(line);
      line = word;
    } else line = t;
  }
  if (line) lines.push(line);
  const h = pad * 2 + Math.max(2, lines.length) * lh - (lh - fs);
  // card
  ctx.fillStyle = 'rgba(252,244,228,0.9)';
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = fs * 0.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, fs * 0.5);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(150,100,50,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // drop cap
  ctx.fillStyle = dropCapColor;
  ctx.font = `600 ${capFs}px ${SERIF}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(cap, x + pad, y + pad + fs * 0.95 + lh * 0.95);
  // body
  ctx.fillStyle = '#3b2a1e';
  ctx.font = `400 ${fs}px ${SERIF}`;
  lines.forEach((l, i) => ctx.fillText(l, x + pad + (i < 2 ? capW : 0), y + pad + fs * 0.95 + i * lh));
  ctx.restore();
  return h;
}
