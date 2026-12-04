/**
 * Procedurally painted starter stories so the shelf, reader, spyglass and TV
 * mode can be tried immediately on first launch with zero bundled image assets.
 */
import { db, kvGet, kvSet, saveBook, uid } from './db';
import type { Book, Page } from './types';
import { canvasToBlob, makeCanvas, makeThumbnail, releaseCanvas } from '../lib/image';

type Ctx = CanvasRenderingContext2D;

/** Deterministic PRNG so starter books look identical on every device. */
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

/** Soft watercolour wash: many jittered translucent polygons. */
function wash(ctx: Ctx, r: () => number, cx: number, cy: number, rad: number, color: string, layers = 14, alpha = 0.06) {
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

function paperGrain(ctx: Ctx, w: number, h: number, r: () => number) {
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

function sky(ctx: Ctx, w: number, h: number, top: string, bottom: string) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function stars(ctx: Ctx, r: () => number, w: number, h: number, n: number) {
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

function hills(ctx: Ctx, r: () => number, w: number, h: number, baseY: number, amp: number, color: string) {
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

function moon(ctx: Ctx, x: number, y: number, rad: number, glow: number) {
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

function tree(ctx: Ctx, r: () => number, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.fillStyle = '#3b2a1e';
  ctx.fillRect(x - s * 0.06, y - s * 0.4, s * 0.12, s * 0.45);
  for (let i = 0; i < 4; i++) {
    wash(ctx, r, x + (r() - 0.5) * s * 0.3, y - s * (0.55 + i * 0.12), s * (0.38 - i * 0.06), color, 6, 0.28);
  }
  ctx.restore();
}

function lantern(ctx: Ctx, x: number, y: number, s: number) {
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

function fox(ctx: Ctx, r: () => number, x: number, y: number, s: number, flip = false) {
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
function tinyMouse(ctx: Ctx, x: number, y: number, s: number, note: string) {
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

function wrapText(ctx: Ctx, text: string, x: number, y: number, maxW: number, lh: number) {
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

function storyText(ctx: Ctx, w: number, h: number, text: string, pos: 'top' | 'bottom', dark = true) {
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

function titlePage(ctx: Ctx, w: number, h: number, title: string, author: string) {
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

interface Scene {
  paint: (ctx: Ctx, w: number, h: number, r: () => number) => void;
}

const MOON_W = 1200;
const MOON_H = 1600;

const moonStory: Scene[] = [
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#1B2340', '#4A3B5E');
      stars(ctx, r, w, h * 0.6, 160);
      moon(ctx, w * 0.5, h * 0.48, w * 0.14, 0.9);
      hills(ctx, r, w, h, h * 0.78, h * 0.05, '#2C3A3A');
      hills(ctx, r, w, h, h * 0.86, h * 0.04, '#1E2826');
      titlePage(ctx, w, h, 'The Moon Who\nLost Her Glow', 'a Paper Lantern bedtime tale');
      tinyMouse(ctx, w * 0.12, h * 0.93, w * 0.012, 'Welcome, little reader');
    },
  },
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#202A48', '#55466A');
      stars(ctx, r, w, h * 0.5, 120);
      moon(ctx, w * 0.7, h * 0.25, w * 0.11, 0.15);
      hills(ctx, r, w, h, h * 0.72, h * 0.06, '#33463F');
      tree(ctx, r, w * 0.2, h * 0.78, w * 0.32, '#3F5B47');
      tree(ctx, r, w * 0.85, h * 0.8, w * 0.26, '#46624C');
      storyText(ctx, w, h, 'One quiet night, the Moon woke up and found that her soft silver glow had slipped away.', 'bottom');
      tinyMouse(ctx, w * 0.36, h * 0.7, w * 0.011, 'Where did it go?');
    },
  },
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#2B2F4F', '#6B5A6E');
      stars(ctx, r, w, h * 0.45, 90);
      wash(ctx, r, w * 0.3, h * 0.4, w * 0.25, '#8FA8C8', 12, 0.05);
      wash(ctx, r, w * 0.75, h * 0.35, w * 0.2, '#C8A8C0', 12, 0.05);
      hills(ctx, r, w, h, h * 0.7, h * 0.05, '#3E5546');
      lantern(ctx, w * 0.5, h * 0.55, w * 0.07);
      storyText(ctx, w, h, 'Down in the meadow, a little paper lantern blinked. “I can help you look,” it whispered.', 'top');
      tinyMouse(ctx, w * 0.62, h * 0.77, w * 0.011, 'A lantern friend!');
    },
  },
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#22304A', '#3E5C5A');
      stars(ctx, r, w, h * 0.4, 70);
      wash(ctx, r, w * 0.5, h * 0.6, w * 0.5, '#4F7A63', 16, 0.08);
      for (let i = 0; i < 7; i++) tree(ctx, r, w * (0.08 + i * 0.14), h * (0.82 + (i % 2) * 0.04), w * (0.22 + r() * 0.08), '#2F4F3E');
      lantern(ctx, w * 0.4, h * 0.62, w * 0.05);
      fox(ctx, r, w * 0.65, h * 0.8, w * 0.1, true);
      storyText(ctx, w, h, 'They tiptoed past the sleepy fox, through the whispering pines.', 'top');
      tinyMouse(ctx, w * 0.1, h * 0.95, w * 0.011, 'Shh… fox is napping');
    },
  },
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#1E2B44', '#2E5A6E');
      stars(ctx, r, w, h * 0.45, 110);
      wash(ctx, r, w * 0.5, h * 0.78, w * 0.55, '#5E8FA8', 18, 0.07);
      ctx.save();
      ctx.globalAlpha = 0.6;
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = '#FFF1CC';
        ctx.fillRect(w * (0.2 + r() * 0.6), h * (0.7 + r() * 0.15), w * 0.03 * r(), 2);
      }
      ctx.restore();
      moon(ctx, w * 0.5, h * 0.78, w * 0.06, 0.8);
      lantern(ctx, w * 0.3, h * 0.6, w * 0.05);
      storyText(ctx, w, h, 'At the pond they found it — her glow, resting on the water like a sleepy silver fish.', 'top');
      tinyMouse(ctx, w * 0.75, h * 0.66, w * 0.011, 'Found it!');
    },
  },
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#1B2340', '#5A4A70');
      stars(ctx, r, w, h * 0.7, 200);
      moon(ctx, w * 0.5, h * 0.34, w * 0.16, 1);
      hills(ctx, r, w, h, h * 0.8, h * 0.05, '#2C3A3A');
      lantern(ctx, w * 0.5, h * 0.7, w * 0.05);
      storyText(ctx, w, h, 'The Moon shone bright again. “Thank you, little lantern. Goodnight.” The End.', 'bottom');
      tinyMouse(ctx, w * 0.82, h * 0.76, w * 0.011, 'Sweet dreams ♡');
    },
  },
];

const FOX_W = 1600;
const FOX_H = 1200;

const foxStory: Scene[] = [
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#F3E2C7', '#E9C89A');
      wash(ctx, r, w * 0.3, h * 0.35, w * 0.25, '#F2B86A', 14, 0.06);
      wash(ctx, r, w * 0.75, h * 0.6, w * 0.25, '#C8D6A8', 14, 0.06);
      hills(ctx, r, w, h, h * 0.75, h * 0.06, '#A9BC86');
      hills(ctx, r, w, h, h * 0.85, h * 0.05, '#8CA270');
      fox(ctx, r, w * 0.5, h * 0.72, w * 0.08);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#5a3a1e';
      ctx.font = `600 ${w * 0.06}px Georgia, serif`;
      ctx.fillText('Pip and the Lantern Fox', w / 2, h * 0.2);
      ctx.font = `italic ${w * 0.025}px Georgia, serif`;
      ctx.fillStyle = '#9a5a22';
      ctx.fillText('a watercolour walk at dusk', w / 2, h * 0.28);
      ctx.restore();
      tinyMouse(ctx, w * 0.08, h * 0.92, w * 0.009, 'Pip says hello');
    },
  },
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#F1D7B5', '#E3A878');
      wash(ctx, r, w * 0.8, h * 0.25, w * 0.12, '#F6C86A', 12, 0.12);
      hills(ctx, r, w, h, h * 0.7, h * 0.07, '#9DB07C');
      tree(ctx, r, w * 0.15, h * 0.8, w * 0.2, '#6E8E5A');
      tree(ctx, r, w * 0.3, h * 0.84, w * 0.16, '#7E9E68');
      fox(ctx, r, w * 0.62, h * 0.8, w * 0.07);
      storyText(ctx, w, h, 'Pip the fox loved the golden hour, when the meadow hummed and the sky turned peach.', 'top', false);
      tinyMouse(ctx, w * 0.85, h * 0.88, w * 0.009, 'Bees asleep soon');
    },
  },
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#C9A6A0', '#6E5A78');
      stars(ctx, r, w, h * 0.3, 40);
      hills(ctx, r, w, h, h * 0.72, h * 0.06, '#5E6E58');
      lantern(ctx, w * 0.35, h * 0.55, w * 0.05);
      fox(ctx, r, w * 0.6, h * 0.82, w * 0.07, true);
      storyText(ctx, w, h, 'As dusk crept in, Pip found a lantern glowing all alone in the tall grass.', 'top');
      tinyMouse(ctx, w * 0.15, h * 0.9, w * 0.009, 'Who left it here?');
    },
  },
  {
    paint: (ctx, w, h, r) => {
      sky(ctx, w, h, '#3E3858', '#2A2A40');
      stars(ctx, r, w, h * 0.6, 150);
      moon(ctx, w * 0.82, h * 0.2, w * 0.05, 0.8);
      hills(ctx, r, w, h, h * 0.78, h * 0.05, '#2E3A34');
      for (let i = 0; i < 5; i++) lantern(ctx, w * (0.15 + i * 0.17), h * (0.5 + Math.sin(i) * 0.06), w * 0.03);
      fox(ctx, r, w * 0.5, h * 0.86, w * 0.06);
      storyText(ctx, w, h, 'Pip carried it home, and one by one the whole sky filled with friendly lanterns. Goodnight, Pip.', 'top');
      tinyMouse(ctx, w * 0.9, h * 0.93, w * 0.009, 'The End ✦');
    },
  },
];

async function paintBook(
  scenes: Scene[],
  w: number,
  h: number,
  seed: number,
  meta: Pick<Book, 'title' | 'author' | 'spreadMode'>,
) {
  const id = uid();
  const pages: Page[] = [];
  let coverBlob: Blob | null = null;
  for (let i = 0; i < scenes.length; i++) {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d')!;
    const r = rng(seed + i * 977);
    scenes[i].paint(ctx, w, h, r);
    paperGrain(ctx, w, h, r);
    const blob = await canvasToBlob(c, 'image/jpeg', 0.9);
    if (i === 0) coverBlob = await makeThumbnail(c, w, h);
    releaseCanvas(c);
    pages.push({ id: uid(), bookId: id, pageIndex: i, imageBlob: blob, width: w, height: h, filterSettings: null });
    // Yield so first launch stays responsive.
    await new Promise((res) => setTimeout(res, 0));
  }
  const book: Book = {
    id,
    ...meta,
    coverBlob: coverBlob!,
    aspectRatio: w / h,
    pageCount: pages.length,
    currentPage: 0,
    createdAt: Date.now() - seed,
    isStarter: true,
    source: 'starter',
  };
  await saveBook(book, pages);
}

let seeding: Promise<void> | null = null;

export function seedStarterBooks(force = false): Promise<void> {
  if (seeding) return seeding;
  seeding = (async () => {
    const done = await kvGet('seeded', false);
    if (done && !force) return;
    if (force) {
      const starters = await db.books.filter((b) => b.isStarter).toArray();
      for (const b of starters) {
        await db.pages.where('bookId').equals(b.id).delete();
        await db.books.delete(b.id);
      }
    }
    await paintBook(moonStory, MOON_W, MOON_H, 11, {
      title: 'The Moon Who Lost Her Glow',
      author: 'Paper Lantern',
      spreadMode: 'auto',
    });
    await paintBook(foxStory, FOX_W, FOX_H, 29, {
      title: 'Pip and the Lantern Fox',
      author: 'Paper Lantern',
      spreadMode: 'single',
    });
    await kvSet('seeded', true);
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}
