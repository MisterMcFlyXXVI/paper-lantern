/**
 * Page-level edits for an existing book: reorder, delete, insert and replace.
 * Every change runs in one IndexedDB transaction and keeps the things that point
 * at pages by position in step: narration recordings, reading position and the
 * bookplate. Covers are re-made from the first real page when it changes,
 * unless the cover was chosen by hand (book.customCover).
 */
import { db, getPages } from './db';
import type { Book, FilterSettings, Page, VoiceOver } from './types';
import { freshBlob, patchBook } from './safeBlobs';
import { loadBitmap, makeThumbnail, closeSource, sourceSize } from '../lib/image';

/** Shelf cover = first page that isn't the bookplate. */
async function coverFor(pages: Page[]): Promise<{ blob: Blob; aspect: number } | null> {
  const first = pages.find((p) => p.kind !== 'bookplate');
  if (!first) return null;
  const img = await loadBitmap(await freshBlob(first.imageBlob));
  const { w, h } = sourceSize(img);
  const blob = await makeThumbnail(img, w, h);
  closeSource(img);
  return { blob, aspect: w / h };
}

/**
 * Put the book's pages in `order` (page ids). Ids left out are deleted, `added`
 * pages are inserted wherever their id appears in `order`.
 */
export async function setPageOrder(bookId: string, order: string[], added: Page[] = [], patch: Partial<Book> = {}) {
  const before = await getPages(bookId);
  const addedIds = new Set(added.map((p) => p.id));
  const oldIndex = new Map(before.map((p) => [p.id, p.pageIndex]));
  const byId = new Map([...before, ...added].map((p) => [p.id, p]));
  const next = order.map((id, i) => {
    const p = byId.get(id);
    if (!p) throw new Error('Unknown page');
    return { ...p, bookId, pageIndex: i };
  });
  const oldFirst = before.find((p) => p.kind !== 'bookplate')?.id;
  const newFirst = next.find((p) => p.kind !== 'bookplate')?.id;
  const cover = oldFirst !== newFirst ? await coverFor(next) : null;

  // Only pages that move (or are new) are written, and a moved page is saved
  // with a fresh copy of its picture, never the Blob read from the database
  // (Safari corrupts re-saved Blobs; see safeBlobs.ts).
  const changed: Page[] = [];
  for (const p of next) {
    if (addedIds.has(p.id)) changed.push(p);
    else if (oldIndex.get(p.id) !== p.pageIndex) changed.push({ ...p, imageBlob: await freshBlob(p.imageBlob) });
  }
  const newIndex = new Map(next.map((p) => [p.id, p.pageIndex]));
  // Narration follows its page; recordings of deleted pages go with them.
  const voices = await db.voiceovers.where('bookId').equals(bookId).toArray();
  const voiceDeletes: string[] = [];
  const voiceMoves: VoiceOver[] = [];
  for (const v of voices) {
    const pageId = before[v.pageIndex]?.id;
    const ni = pageId !== undefined ? newIndex.get(pageId) : undefined;
    if (ni === undefined) voiceDeletes.push(v.id);
    else if (ni !== v.pageIndex) voiceMoves.push({ ...v, pageIndex: ni, audioBlob: await freshBlob(v.audioBlob) });
  }
  const startBook = await db.books.get(bookId);
  if (!startBook) throw new Error('Book not found');
  const keepCover = !cover || startBook.customCover ? await freshBlob(startBook.coverBlob).catch(() => startBook.coverBlob) : null;

  await db.transaction('rw', db.books, db.pages, db.voiceovers, async () => {
    const book = await db.books.get(bookId);
    if (!book) throw new Error('Book not found');
    if (voiceDeletes.length) await db.voiceovers.bulkDelete(voiceDeletes);
    if (voiceMoves.length) await db.voiceovers.bulkPut(voiceMoves);
    const removed = before.filter((p) => !newIndex.has(p.id)).map((p) => p.id);
    if (removed.length) await db.pages.bulkDelete(removed);
    if (changed.length) await db.pages.bulkPut(changed);
    // Keep reading from the same page if it still exists.
    const curId = before[book.currentPage]?.id;
    const cur = curId !== undefined && newIndex.has(curId) ? newIndex.get(curId)! : Math.min(book.currentPage, next.length - 1);
    const bookplate = book.bookplate && newIndex.has(book.bookplate.pageId) ? book.bookplate : undefined;
    await db.books.put({
      ...book,
      ...patch,
      bookplate: 'bookplate' in patch ? patch.bookplate : bookplate,
      pageCount: next.length,
      currentPage: Math.max(0, cur),
      updatedAt: Date.now(),
      ...(keepCover ? { coverBlob: keepCover } : { coverBlob: cover!.blob, aspectRatio: cover!.aspect }),
    });
  });
}

export async function movePage(bookId: string, pageId: string, toIndex: number) {
  const ids = (await getPages(bookId)).map((p) => p.id);
  const from = ids.indexOf(pageId);
  if (from < 0) return;
  ids.splice(from, 1);
  ids.splice(Math.max(0, Math.min(ids.length, toIndex)), 0, pageId);
  await setPageOrder(bookId, ids);
}

export async function deletePage(bookId: string, pageId: string) {
  const ids = (await getPages(bookId)).map((p) => p.id).filter((id) => id !== pageId);
  if (!ids.length) throw new Error('A book needs at least one page');
  await setPageOrder(bookId, ids);
}

/** Swap one page's picture (e.g. after re-scanning a blurry shot). Narration stays. */
export async function replacePageImage(
  bookId: string,
  pageId: string,
  imageBlob: Blob,
  width: number,
  height: number,
  filterSettings: FilterSettings | null,
) {
  const pages = await getPages(bookId);
  const updated = pages.map((p) => (p.id === pageId ? { ...p, imageBlob, width, height, filterSettings, half: undefined } : p));
  const isCover = pages.find((p) => p.kind !== 'bookplate')?.id === pageId;
  const cover = isCover ? await coverFor(updated) : null;
  // The page record is replaced whole: its only Blob is the new picture.
  const page = pages.find((p) => p.id === pageId);
  if (!page) throw new Error('That page is no longer in the book');
  await db.pages.put({ ...page, imageBlob, width, height, filterSettings, half: undefined, crop: undefined });
  await patchBook(bookId, (book) => ({
    updatedAt: Date.now(),
    ...(cover && !book.customCover ? { coverBlob: cover.blob, aspectRatio: cover.aspect } : {}),
  }));
}

/** Save a hand-checked crop for one page (undefined = go back to the book's setting). */
export async function setPageCrop(pageId: string, crop: Page['crop']) {
  const page = await db.pages.get(pageId);
  if (!page) throw new Error('That page is no longer in the book');
  const next: Page = { ...page, imageBlob: await freshBlob(page.imageBlob), crop };
  if (crop === undefined) delete next.crop;
  await db.pages.put(next);
}
