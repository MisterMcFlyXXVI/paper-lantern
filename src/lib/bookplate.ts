/**
 * Renders the "Ex Libris" bookplate page: warm parchment, sepia double-rule
 * border with corner flourishes, a glowing lantern emblem, the owner's name,
 * the dedication and the handwritten signature — painted straight into a page
 * image so it shows in the Reader, Spyglass, TV view and .zip bundles.
 */
import { SERIF, ensureFonts, lantern, paperGrain, rng, wash, tinyMouse } from '../db/starter/kit';
import { loadBitmap, closeSource, makeCanvas, sourceSize } from './image';

export interface BookplateFields {
  ownerName: string;
  dedication: string;
  signature: Blob | null;
  /** Shown small under the signature, e.g. "December 2026". */
  dateLine?: string;
}

const INK = '#3b2414';
const RUST = '#8A4B1C';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const lines: string[] = [];
  for (const para of text.split(/\n/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${word}` : word;
      if (ctx.measureText(t).width > maxW && line) {
        lines.push(line);
        line = word;
      } else line = t;
    }
    lines.push(line);
  }
  return lines;
}

function flourish(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fx: number, fy: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(fx, fy);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 60 * s);
  ctx.bezierCurveTo(0, 20 * s, 20 * s, 0, 60 * s, 0);
  ctx.moveTo(14 * s, 46 * s);
  ctx.bezierCurveTo(16 * s, 26 * s, 26 * s, 16 * s, 46 * s, 14 * s);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(26 * s, 26 * s, 6 * s, 0, Math.PI * 2);
  ctx.fillStyle = RUST;
  ctx.fill();
  ctx.restore();
}

function rule(ctx: CanvasRenderingContext2D, cx: number, y: number, half: number, s: number) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(cx - half, y);
  ctx.lineTo(cx - 16 * s, y);
  ctx.moveTo(cx + 16 * s, y);
  ctx.lineTo(cx + half, y);
  ctx.stroke();
  ctx.fillStyle = RUST;
  ctx.beginPath();
  ctx.moveTo(cx, y - 9 * s);
  ctx.lineTo(cx + 9 * s, y);
  ctx.lineTo(cx, y + 9 * s);
  ctx.lineTo(cx - 9 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Paint the bookplate onto a new canvas of w×h. */
export async function renderBookplate(f: BookplateFields, w: number, h: number): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  const s = w / 1200;
  const r = rng(77);

  // Parchment
  ctx.fillStyle = '#F1E4C6';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) wash(ctx, r, r() * w, r() * h, w * (0.25 + r() * 0.3), i % 2 ? '#E6CF9E' : '#F8EED6', 10, 0.045);
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(120,80,30,0)');
  vg.addColorStop(1, 'rgba(120,80,30,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  // Double-rule border + corner flourishes
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(60 * s, 60 * s, w - 120 * s, h - 120 * s);
  ctx.lineWidth = 1.4 * s;
  ctx.strokeRect(78 * s, 78 * s, w - 156 * s, h - 156 * s);
  const m = 92 * s;
  flourish(ctx, m, m, s, 1, 1);
  flourish(ctx, w - m, m, s, -1, 1);
  flourish(ctx, m, h - m, s, 1, -1);
  flourish(ctx, w - m, h - m, s, -1, -1);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const cx = w / 2;

  // Heading
  ctx.fillStyle = RUST;
  ctx.font = `italic 600 ${118 * s}px ${SERIF}`;
  ctx.fillText('Ex Libris', cx, h * 0.17);

  // Lantern emblem with a few stars
  lantern(ctx, cx, h * 0.27, 58 * s);
  ctx.fillStyle = '#C98A2E';
  for (const [dx, dy, rr] of [[-150, -40, 5], [140, -60, 4], [-110, 60, 3], [170, 40, 5], [-190, 0, 3]]) {
    ctx.beginPath();
    ctx.arc(cx + dx * s, h * 0.27 + dy * s, rr * s, 0, Math.PI * 2);
    ctx.fill();
  }
  rule(ctx, cx, h * 0.36, w * 0.28, s);

  // Owner
  ctx.fillStyle = INK;
  ctx.font = `600 ${30 * s}px ${SERIF}`;
  const label = 'THIS BOOK BELONGS TO';
  // letter-spaced small caps
  const spacing = 6 * s;
  const lw = [...label].reduce((a, ch) => a + ctx.measureText(ch).width + spacing, -spacing);
  let lx = cx - lw / 2;
  ctx.textAlign = 'left';
  for (const ch of label) {
    ctx.fillText(ch, lx, h * 0.43);
    lx += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = 'center';

  const name = f.ownerName.trim() || ' ';
  let nfs = 104 * s;
  ctx.font = `italic 500 ${nfs}px ${SERIF}`;
  while (ctx.measureText(name).width > w * 0.72 && nfs > 40 * s) {
    nfs -= 4 * s;
    ctx.font = `italic 500 ${nfs}px ${SERIF}`;
  }
  ctx.fillStyle = '#2a1a10';
  ctx.fillText(name, cx, h * 0.43 + 30 * s + nfs);
  const nameY = h * 0.43 + 30 * s + nfs + 26 * s;
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.3, nameY);
  ctx.bezierCurveTo(cx - w * 0.1, nameY + 10 * s, cx + w * 0.1, nameY - 10 * s, cx + w * 0.3, nameY);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Dedication
  const ded = f.dedication.trim();
  let sigTop = h * 0.74;
  if (ded) {
    let fs = 46 * s;
    let lines: string[] = [];
    const top = nameY + 70 * s;
    const room = sigTop - top - 20 * s;
    for (;;) {
      ctx.font = `italic 400 ${fs}px ${SERIF}`;
      lines = wrap(ctx, ded, w * 0.7);
      if (lines.length * fs * 1.4 <= room || fs <= 26 * s) break;
      fs -= 2 * s;
    }
    ctx.fillStyle = '#3b2a1e';
    lines.forEach((l, i) => ctx.fillText(l, cx, top + fs + i * fs * 1.4));
    sigTop = Math.max(sigTop, top + lines.length * fs * 1.4 + 30 * s);
  }

  // Signature
  if (f.signature) {
    const img = await loadBitmap(f.signature);
    const { w: iw, h: ih } = sourceSize(img);
    const maxW = w * 0.5;
    const maxH = h - sigTop - 190 * s;
    const k = Math.min(maxW / iw, maxH / ih);
    const dw = iw * k;
    const dh = ih * k;
    ctx.drawImage(img, cx - dw / 2, sigTop, dw, dh);
    closeSource(img);
    sigTop += dh;
  }
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.22, sigTop + 8 * s);
  ctx.lineTo(cx + w * 0.22, sigTop + 8 * s);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (f.dateLine) {
    ctx.fillStyle = '#5a3a1e';
    ctx.font = `italic 400 ${28 * s}px ${SERIF}`;
    ctx.fillText(f.dateLine, cx, sigTop + 50 * s);
  }

  // A tiny reader hiding in the corner, for the Spyglass to find.
  tinyMouse(ctx, w - 230 * s, h - 130 * s, 16 * s, 'with love');

  paperGrain(ctx, w, h, r);
  return c;
}

/** Output size for a book's bookplate page: same shape as its pages, high resolution. */
export function bookplateSize(pageW: number, pageH: number) {
  let aspect = pageW / pageH;
  if (!isFinite(aspect) || aspect > 1.4) aspect = pageW / 2 / pageH; // a full spread → one page of it
  aspect = Math.max(0.55, Math.min(1.25, aspect || 0.75));
  const h = 2400;
  return { w: Math.round(h * aspect), h };
}
