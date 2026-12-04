/**
 * Narrated Video Export — entirely in the browser.
 *
 * A 1920×1080 (1280×720 on memory-constrained phones) canvas is painted at
 * 30 fps while an AudioContext plays the parent's recorded narration (and an
 * optional soft soundscape) into a MediaStreamAudioDestinationNode. The canvas
 * stream and the audio track are recorded together with MediaRecorder, so the
 * video takes as long to make as it does to watch.
 *
 * Timeline (seconds):
 *   view 0 hold │ 0.75s page turn │ view 1 hold │ … │ last hold │ 1.5s fade to black
 * A view's hold is the silent-page duration, or for narrated pages
 * Σ (0.5s lead-in + clip + 0.8s tail) over its recordings.
 */
import { db, getPages, getVoiceOvers } from '../db/db';
import type { Book, Page, VoiceOver } from '../db/types';
import { buildViews, hasPairs, layoutView, pagesArePortrait, slotOn, type Slot } from '../reader/layout';
import { startSoundInto } from '../audio/engine';

export type VideoLayout = 'auto' | 'single';
export type VideoAmbient = 'none' | 'rain' | 'lullaby';
export type SilentSeconds = 3 | 4.5 | 6;
export interface VideoOptions {
  layout: VideoLayout;
  silentSec: SilentSeconds;
  ambient: VideoAmbient;
}

export const LEAD_IN = 0.5;
export const TAIL = 0.8;
export const TURN_SEC = 0.75;
export const END_FADE = 1.5;
const AMBIENT_FADE = 2;
const AMBIENT_GAIN = 0.15;
const FPS = 30;
const BG = '#141210';

// ---------------------------------------------------------------- planning ---

export interface BookMedia {
  book: Book;
  pages: Page[];
  voices: VoiceOver[];
}

export async function loadBookMedia(bookId: string): Promise<BookMedia> {
  const book = await db.books.get(bookId);
  if (!book) throw new Error('This book is no longer on the shelf');
  const [pages, voices] = await Promise.all([getPages(bookId), getVoiceOvers(bookId)]);
  if (!pages.length) throw new Error('This book has no pages yet');
  return { book, pages, voices };
}

interface Clip {
  voice: VoiceOver;
  /** Start, seconds from the beginning of the video. */
  at: number;
  dur: number;
}
interface Segment {
  pages: Page[];
  start: number;
  hold: number;
  clips: Clip[];
}
export interface VideoPlan {
  segments: Segment[];
  spread: boolean;
  coverSolo: boolean;
  /** Seconds, including the final fade to black. */
  total: number;
  narrated: number;
}

export function videoUsesSpread(media: BookMedia, layout: VideoLayout) {
  if (layout === 'single' || media.pages.length < 2) return false;
  const coverSolo = media.book.coverSolo ?? true;
  if (!hasPairs(media.pages, coverSolo)) return false;
  // Video frames are landscape: pair portrait pages (or whatever the reader chose).
  return media.book.spreadMode === 'spread' || pagesArePortrait(media.pages);
}

/** Lay out the whole video. `durOf` gives a clip's length (decoded, or the saved estimate). */
export function planVideo(media: BookMedia, opts: VideoOptions, durOf: (v: VoiceOver) => number = (v) => v.durationMs / 1000): VideoPlan {
  const coverSolo = media.book.coverSolo ?? true;
  const spread = videoUsesSpread(media, opts.layout);
  const views = buildViews(media.pages, spread, coverSolo);
  const byPage = new Map(media.voices.map((v) => [v.pageIndex, v]));
  const segments: Segment[] = [];
  let t = 0;
  let narrated = 0;
  views.forEach((ix, i) => {
    if (i > 0) t += TURN_SEC;
    const pages = ix.map((k) => media.pages[k]);
    const clips: Clip[] = [];
    let local = 0;
    for (const p of pages) {
      const v = byPage.get(p.pageIndex);
      const dur = v ? durOf(v) : 0;
      if (!v || !(dur > 0)) continue;
      clips.push({ voice: v, at: t + local + LEAD_IN, dur });
      local += LEAD_IN + dur + TAIL;
      narrated++;
    }
    const hold = clips.length ? local : opts.silentSec;
    segments.push({ pages, start: t, hold, clips });
    t += hold;
  });
  return { segments, spread, coverSolo, total: t + END_FADE, narrated };
}

export function formatDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

// ------------------------------------------------------------ capabilities ---

const MIME_CANDIDATES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export function pickVideoMime(): { mime: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  for (const mime of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return { mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
    } catch {
      /* keep looking */
    }
  }
  return null;
}

export function pickVideoSize(): { w: number; h: number } {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const shortSide = Math.min(screen.width, screen.height);
  const constrained = coarse && (mem !== undefined ? mem <= 4 : shortSide < 900);
  return constrained ? { w: 1280, h: 720 } : { w: 1920, h: 1080 };
}

// --------------------------------------------------------------- rendering ---

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'finishing';
  elapsed: number;
  total: number;
  page: number;
  pageCount: number;
}
export interface ExportResult {
  blob: Blob;
  filename: string;
  mime: string;
  ext: 'mp4' | 'webm';
  width: number;
  height: number;
  duration: number;
}

type Bitmap = ImageBitmap | HTMLImageElement;
const bw = (b: Bitmap) => ('naturalWidth' in b ? b.naturalWidth : b.width);
const bh = (b: Bitmap) => ('naturalHeight' in b ? b.naturalHeight : b.height);

async function decodePage(blob: Blob, w: number, h: number): Promise<Bitmap> {
  const rw = Math.max(1, Math.round(w));
  const rh = Math.max(1, Math.round(h));
  try {
    return await createImageBitmap(blob, { resizeWidth: rw, resizeHeight: rh, resizeQuality: 'high' });
  } catch {
    try {
      return await createImageBitmap(blob);
    } catch {
      const img = new Image();
      img.src = URL.createObjectURL(blob);
      await img.decode();
      URL.revokeObjectURL(img.src);
      return img;
    }
  }
}

function roundRectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r);
  else {
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Renders and records the book. Must be called straight from a tap (the audio
 * context is created synchronously, before the first await, so iOS lets it play).
 */
export function exportVideo(
  bookId: string,
  opts: VideoOptions,
  hooks: { onProgress?: (p: ExportProgress) => void; signal?: AbortSignal; host?: HTMLElement | null } = {},
): Promise<ExportResult> {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = new AC({ latencyHint: 'playback' });
  void ac.resume();

  const cleanups: (() => void)[] = [() => void ac.close().catch(() => {})];
  const cleanup = () => {
    while (cleanups.length) {
      try {
        cleanups.pop()!();
      } catch {
        /* keep going */
      }
    }
  };

  const run = async (): Promise<ExportResult> => {
    const format = pickVideoMime();
    if (!format) throw new Error('This browser can’t record video. Try Safari on iPhone/iPad or Chrome.');
    const aborted = () => hooks.signal?.aborted;
    const bail = () => {
      if (aborted()) throw new DOMException('Export cancelled', 'AbortError');
    };

    // --- data & decoded narration ---------------------------------------
    const media = await loadBookMedia(bookId);
    hooks.onProgress?.({ phase: 'preparing', elapsed: 0, total: 0, page: 0, pageCount: media.pages.length });
    const buffers = new Map<string, AudioBuffer>();
    for (const v of media.voices) {
      bail();
      try {
        buffers.set(v.id, await ac.decodeAudioData(await v.audioBlob.arrayBuffer()));
      } catch {
        /* unreadable recording: that page becomes a silent page */
      }
    }
    const plan = planVideo(media, opts, (v) => buffers.get(v.id)?.duration ?? 0);
    const { w: W, h: H } = pickVideoSize();
    const pad = Math.round(H * 0.07);
    const coverIx = media.pages.findIndex((p) => p.kind !== 'bookplate');
    const slotsOf = (pages: Page[]): Slot[] => {
      const isCover = plan.coverSolo && pages.length === 1 && pages[0].pageIndex === Math.max(0, coverIx);
      return layoutView(pages, plan.spread, isCover, media.pages.length, W, H, pad);
    };
    const segSlots = plan.segments.map((s) => slotsOf(s.pages));

    // --- canvas -----------------------------------------------------------
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute('aria-hidden', 'true');
    // Kept in the document (Safari only streams canvases that are attached).
    if (hooks.host) {
      canvas.style.cssText = 'width:100%;height:auto;display:block;border-radius:12px;background:#141210';
      hooks.host.appendChild(canvas);
    } else {
      canvas.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:180px;pointer-events:none';
      document.body.appendChild(canvas);
    }
    cleanups.push(() => canvas.remove());
    const g = canvas.getContext('2d', { alpha: false })!;
    g.imageSmoothingQuality = 'high';

    try {
      await document.fonts?.load(`600 ${Math.round(H * 0.06)}px "Fraunces Variable"`);
    } catch {
      /* fall back to Georgia */
    }

    // --- page bitmaps: only the views around the playhead are kept -----------
    const bitmaps = new Map<string, Bitmap>();
    const pending = new Map<string, Promise<void>>();
    const want = (i: number) => {
      for (const sl of segSlots[i] ?? []) {
        const id = sl.page.id;
        if (bitmaps.has(id) || pending.has(id)) continue;
        pending.set(
          id,
          decodePage(sl.page.imageBlob, sl.box.w, sl.box.h)
            .then((b) => void bitmaps.set(id, b))
            .catch(() => {})
            .finally(() => pending.delete(id)),
        );
      }
    };
    const evict = (keepFrom: number, keepTo: number) => {
      const keep = new Set<string>();
      for (let i = Math.max(0, keepFrom); i <= keepTo; i++) segSlots[i]?.forEach((sl) => keep.add(sl.page.id));
      for (const [id, b] of bitmaps)
        if (!keep.has(id)) {
          if ('close' in b) b.close();
          bitmaps.delete(id);
        }
    };
    cleanups.push(() => evict(1, 0));
    want(0);
    want(1);
    await Promise.all(pending.values());
    bail();

    // --- drawing ----------------------------------------------------------
    const radius = Math.round(H * 0.012);
    const unionOf = (slots: Slot[]) => {
      const x0 = Math.min(...slots.map((s) => s.box.x));
      const y0 = Math.min(...slots.map((s) => s.box.y));
      const x1 = Math.max(...slots.map((s) => s.box.x + s.box.w));
      const y1 = Math.max(...slots.map((s) => s.box.y + s.box.h));
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    };

    const drawPage = (sl: Slot | undefined, gutter: boolean) => {
      if (!sl) return;
      const { box } = sl;
      const b = bitmaps.get(sl.page.id);
      g.fillStyle = '#2a241e';
      g.fillRect(box.x, box.y, box.w, box.h);
      if (b) g.drawImage(b, box.x, box.y, box.w, box.h);
      if (gutter && sl.side !== 'center') {
        // Inner-page curvature toward the spine.
        const gw = box.w * 0.14;
        const left = sl.side === 'left';
        const gx = left ? box.x + box.w - gw : box.x;
        const grad = g.createLinearGradient(left ? gx : gx + gw, 0, left ? gx + gw : gx, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.45, 'rgba(0,0,0,0.05)');
        grad.addColorStop(0.85, 'rgba(20,12,6,0.2)');
        grad.addColorStop(1, 'rgba(10,6,3,0.34)');
        g.fillStyle = grad;
        g.fillRect(gx, box.y, gw, box.h);
      }
    };

    const spineCrease = (slots: Slot[]) => {
      const l = slotOn(slots, 'left');
      const r = slotOn(slots, 'right');
      if (!l || !r) return;
      const x = l.box.x + l.box.w;
      const w = Math.max(10, l.box.w * 0.035);
      const grad = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.38, 'rgba(0,0,0,0.18)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.5)');
      grad.addColorStop(0.62, 'rgba(0,0,0,0.18)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - w / 2, l.box.y, w, l.box.h);
    };

    /** The open book, rock-steady: soft drop shadow, rounded outer corners, spine crease. */
    const drawBook = (slots: (Slot | undefined)[]) => {
      const present = slots.filter(Boolean) as Slot[];
      if (!present.length) return;
      const u = unionOf(present);
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.6)';
      g.shadowBlur = H * 0.04;
      g.shadowOffsetY = H * 0.012;
      g.fillStyle = '#2a241e';
      roundRectPath(g, u.x, u.y, u.w, u.h, radius);
      g.fill();
      g.restore();
      g.save();
      roundRectPath(g, u.x, u.y, u.w, u.h, radius);
      g.clip();
      const twoUp = plan.spread;
      present.forEach((sl) => drawPage(sl, twoUp));
      if (twoUp) spineCrease(present);
      g.restore();
    };

    /**
     * One physical page turn. The sheet hinges at `hinge` and rotates by θ; each
     * of its vertical strips is foreshortened (cos θ) and scaled by a simple
     * perspective so the lifting edge grows toward the viewer, with lighting,
     * a warm crease highlight along the fold and a cast shadow on the page below.
     */
    const drawSheet = (o: {
      hinge: number;
      dir: 1 | -1;
      w: number;
      y: number;
      h: number;
      front?: Slot;
      back?: Slot;
      theta: number;
      clipTo: { x: number; y: number; w: number; h: number } | null;
      paperBack: boolean;
    }) => {
      const { hinge, dir, w, y, h, theta } = o;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const D = w * 4;
      const cy = y + h / 2;
      const proj = (u: number) => {
        const s = D / (D - u * sin);
        return { x: hinge + dir * u * cos * s, s };
      };
      const edge = proj(w).x;

      // Cast shadow on the page(s) beneath, past the sheet's outer edge.
      if (o.clipTo && sin > 0.01) {
        const side = Math.sign(edge - hinge) || dir;
        g.save();
        roundRectPath(g, o.clipTo.x, o.clipTo.y, o.clipTo.w, o.clipTo.h, radius);
        g.clip();
        const reach = w * (0.12 + 0.3 * sin);
        const grad = g.createLinearGradient(edge, 0, edge + side * reach, 0);
        grad.addColorStop(0, `rgba(10,6,3,${0.5 * sin})`);
        grad.addColorStop(1, 'rgba(10,6,3,0)');
        g.fillStyle = grad;
        g.fillRect(Math.min(edge, edge + side * reach), y, reach, h);
        // Ambient occlusion under the sheet itself.
        g.fillStyle = `rgba(10,6,3,${0.22 * sin})`;
        g.fillRect(Math.min(hinge, edge), y, Math.abs(edge - hinge), h);
        g.restore();
      }

      const showFront = cos >= 0;
      const face = showFront ? o.front : o.back;
      const bmp = face ? bitmaps.get(face.page.id) : undefined;
      const N = 40;
      const shadeBase = 0.42 * (1 - Math.abs(cos));
      for (let k = 0; k < N; k++) {
        const u0 = (k / N) * w;
        const u1 = ((k + 1) / N) * w;
        const a = proj(u0);
        const b = proj(u1);
        const x0 = Math.min(a.x, b.x);
        const dw = Math.abs(b.x - a.x) + 0.8; // overlap hides seams
        const sh = (h * (a.s + b.s)) / 2;
        const dy = cy - sh / 2;
        if (dw < 0.05) continue;
        if (bmp) {
          // Column in the face image: the spine edge is where u = 0.
          const spineLeft = showFront ? dir > 0 : dir < 0;
          const c0 = spineLeft ? u0 : w - u1;
          const sx = (c0 / w) * bw(bmp);
          const sw = Math.max(0.5, ((u1 - u0) / w) * bw(bmp));
          g.drawImage(bmp, sx, 0, sw, bh(bmp), x0, dy, dw, sh);
        } else {
          g.fillStyle = o.paperBack ? '#ece2cd' : '#2a241e';
          g.fillRect(x0, dy, dw, sh);
        }
      }
      // Lighting in one pass over the sheet's outline (per-strip overlays band at the seams):
      // darker as it turns edge-on, deepest at the fold, plus a warm crease highlight.
      {
        const M = 24;
        const top: { x: number; y: number }[] = [];
        const bot: { x: number; y: number }[] = [];
        for (let k = 0; k <= M; k++) {
          const q = proj((k / M) * w);
          top.push({ x: q.x, y: cy - (h * q.s) / 2 });
          bot.push({ x: q.x, y: cy + (h * q.s) / 2 });
        }
        const x0 = top[0].x;
        const x1 = top[M].x;
        if (Math.abs(x1 - x0) > 0.5) {
          const grad = g.createLinearGradient(x0, 0, x1, 0);
          for (let k = 0; k <= 10; k++) {
            const f = k / 10;
            const near = 1 - f;
            const shade = Math.min(0.85, shadeBase + 0.16 * sin * near * near * near);
            grad.addColorStop(f, `rgba(8,5,2,${shade.toFixed(3)})`);
          }
          g.beginPath();
          top.forEach((pt, i) => (i ? g.lineTo(pt.x, pt.y) : g.moveTo(pt.x, pt.y)));
          for (let i = M; i >= 0; i--) g.lineTo(bot[i].x, bot[i].y);
          g.closePath();
          g.fillStyle = grad;
          g.fill();
          const crease = g.createLinearGradient(x0, 0, x0 + (x1 - x0) * 0.09, 0);
          crease.addColorStop(0, `rgba(255,232,196,${(0.26 * sin).toFixed(3)})`);
          crease.addColorStop(1, 'rgba(255,232,196,0)');
          g.fillStyle = crease;
          g.fill();
        }
      }
      // Hairline along the outer edge: the thickness of the paper.
      const e = proj(w);
      g.strokeStyle = `rgba(30,20,10,${0.25 + 0.25 * sin})`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(e.x, cy - (h * e.s) / 2);
      g.lineTo(e.x, cy + (h * e.s) / 2);
      g.stroke();
    };

    const drawTurn = (from: Slot[], to: Slot[], p: number) => {
      const theta = Math.PI * (0.5 - 0.5 * Math.cos(p * Math.PI)); // ease-in-out cosine
      const single = from[0]?.side === 'center' || to[0]?.side === 'center';
      const dir: 1 | -1 = 1;
      if (single) {
        const base = to[0];
        const leaf = from[0];
        drawBook([base]);
        if (leaf) {
          // Peel the outgoing page off its spine edge (to ~105°, like the reader);
          // it fades as it swings away so its blank back never lingers.
          const peel = (theta / Math.PI) * (Math.PI * 0.58);
          g.save();
          g.globalAlpha = 1 - clamp01((p - 0.55) / 0.45);
          drawSheet({ hinge: leaf.box.x, dir, w: leaf.box.w, y: leaf.box.y, h: leaf.box.h, front: leaf, theta: peel, clipTo: base ? base.box : null, paperBack: true });
          g.restore();
        }
        return;
      }
      const fromL = slotOn(from, 'left');
      const fromR = slotOn(from, 'right');
      const toL = slotOn(to, 'left');
      const toR = slotOn(to, 'right');
      const baseL = fromL;
      const baseR = toR;
      drawBook([baseL, baseR]);
      const front = fromR;
      const back = toL;
      const ref = front ?? back;
      if (!ref) return;
      const hinge = front ? front.box.x : back!.box.x + back!.box.w;
      const base = [baseL, baseR].filter(Boolean) as Slot[];
      drawSheet({
        hinge,
        dir,
        w: ref.box.w,
        y: ref.box.y,
        h: ref.box.h,
        front,
        back,
        theta,
        clipTo: base.length ? unionOf(base) : null,
        paperBack: false,
      });
    };

    const drawTitleCard = (alpha: number) => {
      if (alpha <= 0.001) return;
      g.save();
      g.globalAlpha = alpha;
      const band = H * 0.3;
      const grad = g.createLinearGradient(0, H - band, 0, H);
      grad.addColorStop(0, 'rgba(14,11,8,0)');
      grad.addColorStop(0.55, 'rgba(14,11,8,0.72)');
      grad.addColorStop(1, 'rgba(14,11,8,0.88)');
      g.fillStyle = grad;
      g.fillRect(0, H - band, W, band);
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.shadowColor = 'rgba(0,0,0,0.6)';
      g.shadowBlur = H * 0.012;
      let size = Math.round(H * 0.064);
      g.font = `600 ${size}px "Fraunces Variable", Georgia, serif`;
      while (g.measureText(media.book.title).width > W * 0.84 && size > 18) {
        size -= 2;
        g.font = `600 ${size}px "Fraunces Variable", Georgia, serif`;
      }
      g.fillStyle = '#f5ead6';
      g.fillText(media.book.title, W / 2, H - H * 0.105);
      const author = media.book.author && !/paper lantern/i.test(media.book.author) ? media.book.author : '';
      const credit = [author, plan.narrated ? 'Read aloud with Paper Lantern' : 'A Paper Lantern story'].filter(Boolean).join('  ·  ');
      g.font = `italic ${Math.round(H * 0.026)}px "Fraunces Variable", Georgia, serif`;
      g.fillStyle = '#e8b06a';
      g.fillText(credit, W / 2, H - H * 0.055);
      g.restore();
    };

    const segAt = (t: number) => {
      const segs = plan.segments;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const end = s.start + s.hold;
        if (t < end) return { i, turn: t < s.start && i > 0 ? (t - (segs[i - 1].start + segs[i - 1].hold)) / TURN_SEC : -1 };
      }
      return { i: segs.length - 1, turn: -1 };
    };

    const frame = (t: number) => {
      g.fillStyle = BG;
      g.fillRect(0, 0, W, H);
      const { i, turn } = segAt(t);
      if (turn >= 0) drawTurn(segSlots[i - 1], segSlots[i], clamp01(turn));
      else drawBook(segSlots[i]);
      const first = plan.segments[0];
      if (i === 0 && turn < 0) {
        const fadeIn = clamp01((t - 0.35) / 0.9);
        const fadeOut = clamp01((first.start + first.hold - t) / 0.45);
        drawTitleCard(Math.min(fadeIn, fadeOut));
      }
      const last = plan.segments[plan.segments.length - 1];
      const fade = clamp01((t - (last.start + last.hold)) / END_FADE);
      if (fade > 0) {
        g.fillStyle = `rgba(0,0,0,${fade})`;
        g.fillRect(0, 0, W, H);
      }
      return i;
    };

    // --- audio graph ------------------------------------------------------
    const dest = ac.createMediaStreamDestination();
    const voiceBus = ac.createGain();
    voiceBus.gain.value = 1;
    voiceBus.connect(dest);
    let stopAmbient: (() => void) | null = null;
    let ambGain: GainNode | null = null;
    if (opts.ambient !== 'none') {
      ambGain = ac.createGain();
      ambGain.gain.value = AMBIENT_GAIN;
      ambGain.connect(dest);
      stopAmbient = startSoundInto(ac, ambGain, opts.ambient === 'rain' ? 'rain' : 'musicbox');
      cleanups.push(() => stopAmbient?.());
    }

    // --- recorder -----------------------------------------------------------
    const vStream = canvas.captureStream(FPS);
    const stream = new MediaStream([...vStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    cleanups.push(() => stream.getTracks().forEach((tr) => tr.stop()));
    const rec = new MediaRecorder(stream, {
      mimeType: format.mime,
      videoBitsPerSecond: H >= 1080 ? 8_000_000 : 5_000_000,
      audioBitsPerSecond: 160_000,
    });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((res) => (rec.onstop = () => res()));

    // --- keep the screen awake ---------------------------------------------
    type Sentinel = { release(): Promise<void> };
    let lock: Sentinel | null = null;
    const wl = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<Sentinel> } }).wakeLock;
    const grabLock = async () => {
      try {
        if (wl && document.visibilityState === 'visible') lock = await wl.request('screen');
      } catch {
        /* not allowed (low battery, etc.) */
      }
    };
    const onVis = () => document.visibilityState === 'visible' && void grabLock();
    document.addEventListener('visibilitychange', onVis);
    cleanups.push(() => {
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => {});
    });
    await grabLock();

    // --- go ------------------------------------------------------------------
    frame(0);
    await ac.resume();
    rec.start(1000);
    const t0 = ac.currentTime + 0.3;
    for (const seg of plan.segments)
      for (const c of seg.clips) {
        const buf = buffers.get(c.voice.id);
        if (!buf) continue;
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(voiceBus);
        src.start(t0 + c.at);
        cleanups.push(() => {
          try {
            src.stop();
          } catch {
            /* not started */
          }
        });
      }
    if (ambGain) {
      const end = t0 + plan.total;
      ambGain.gain.setValueAtTime(AMBIENT_GAIN, Math.max(t0, end - AMBIENT_FADE));
      ambGain.gain.linearRampToValueAtTime(0, end);
    }

    await new Promise<void>((resolve, reject) => {
      let timer = 0;
      let lastSeg = -1;
      const tick = () => {
        if (aborted()) {
          window.clearTimeout(timer);
          return reject(new DOMException('Export cancelled', 'AbortError'));
        }
        const t = ac.currentTime - t0;
        const i = frame(Math.max(0, t));
        if (i !== lastSeg) {
          lastSeg = i;
          want(i + 1);
          want(i + 2);
          evict(i - 1, i + 2);
        }
        const seg = plan.segments[i];
        hooks.onProgress?.({
          phase: 'rendering',
          elapsed: Math.min(plan.total, Math.max(0, t)),
          total: plan.total,
          page: (seg.pages[seg.pages.length - 1]?.pageIndex ?? 0) + 1,
          pageCount: media.pages.length,
        });
        if (t >= plan.total + 0.15) return resolve();
        timer = window.setTimeout(tick, 1000 / FPS);
      };
      tick();
    }).catch((e) => {
      if (rec.state !== 'inactive') rec.stop();
      throw e;
    });

    hooks.onProgress?.({ phase: 'finishing', elapsed: plan.total, total: plan.total, page: media.pages.length, pageCount: media.pages.length });
    rec.stop();
    await stopped;
    const type = format.mime.split(';')[0];
    const blob = new Blob(chunks, { type });
    if (!blob.size) throw new Error('The recording came out empty. Please try again with the screen kept on.');
    const safe = media.book.title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'book';
    return { blob, filename: `${safe}.${format.ext}`, mime: type, ext: format.ext, width: W, height: H, duration: plan.total };
  };

  return run().finally(cleanup);
}
