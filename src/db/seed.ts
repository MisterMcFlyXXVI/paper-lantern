/**
 * Procedurally painted starter stories so the shelf, reader, spyglass and TV
 * mode can be tried immediately on first launch with zero bundled image assets.
 */
import { db, deleteBook, kvGet, kvSet, saveBook, uid } from './db';
import type { Book, Page } from './types';
import { canvasToBlob, makeCanvas, makeThumbnail, releaseCanvas } from '../lib/image';
import { ensureFonts, hills, lantern, moon, paperGrain, rng, sky, stars, storyText, tree, fox, tinyMouse, wash, type Ctx } from './starter/kit';
import { paintMoonBook, MOON_TITLE } from './starter/moonBook';

interface Scene {
  paint: (ctx: Ctx, w: number, h: number, r: () => number) => void;
}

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

/** Bump when a starter book is repainted; existing installs get the new art. */
const SEED_VERSION = 2;
const PIP_TITLE = 'Pip and the Lantern Fox';

export function seedStarterBooks(force = false): Promise<void> {
  if (seeding) return seeding;
  seeding = (async () => {
    const firstDone = await kvGet('seeded', false);
    const version = await kvGet<number>('seededVersion', firstDone ? 1 : 0);
    if (version >= SEED_VERSION && !force) return;
    await ensureFonts();
    const starters = await db.books.filter((b) => !!b.isStarter).toArray();
    if (force) {
      for (const b of starters) await deleteBook(b.id);
    }
    if (!firstDone || force) {
      await paintMoonBook();
      await paintBook(foxStory, FOX_W, FOX_H, 29, { title: PIP_TITLE, author: 'Paper Lantern', spreadMode: 'single' });
    } else {
      // Upgrade: only replace the old Moon starter (if the family kept it); leave everything else alone.
      const oldMoon = starters.find((b) => b.title === MOON_TITLE);
      if (oldMoon) {
        await deleteBook(oldMoon.id);
        await paintMoonBook(oldMoon.createdAt);
      }
    }
    await kvSet('seeded', true);
    await kvSet('seededVersion', SEED_VERSION);
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}
