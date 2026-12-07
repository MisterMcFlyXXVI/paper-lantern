/**
 * Safari (iPhone, iPad and Mac) has a long-standing IndexedDB bug: a Blob read
 * out of the database and then saved back into it (for example by updating
 * any field of the record that holds it) is often left pointing at a deleted
 * file, and afterwards fails to load ("WebKitBlobResource error 1"). See WebKit
 * bugs 235687 and 240216.
 *
 * So the app never writes a stored Blob back as it was read: each one is first
 * copied into a fresh in-memory Blob. Updates to books go through patchBook(),
 * which does this for the cover, and page edits copy the pages they move.
 * repairBrokenCovers() rebuilds covers that an earlier version let break.
 */
import { db, getPages } from './db';
import type { Book } from './types';
import { closeSource, loadBitmap, makeThumbnail, sourceSize } from '../lib/image';

/** A fresh in-memory copy of a Blob (safe to save into IndexedDB on Safari). */
export async function freshBlob(b: Blob): Promise<Blob> {
  return new Blob([await b.arrayBuffer()], { type: b.type });
}

/** True if the Blob's bytes can still be read. */
export async function blobReadable(b: Blob | null | undefined): Promise<boolean> {
  if (!b || !b.size) return false;
  try {
    await b.arrayBuffer();
    return true;
  } catch {
    return false;
  }
}

// One write at a time per book, so quick successive updates never undo each other.
const queues = new Map<string, Promise<unknown>>();

/**
 * Update fields of a book (in place of db.books.update). The record is
 * re-saved with a fresh copy of its cover, never the Blob that was read.
 */
export function patchBook(id: string, changes: Partial<Book> | ((b: Book) => Partial<Book>)): Promise<void> {
  const prev = queues.get(id) ?? Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const book = await db.books.get(id);
      if (!book) return;
      const patch = typeof changes === 'function' ? changes(book) : changes;
      const updated: Book = { ...book, ...patch };
      if (!('coverBlob' in patch)) {
        try {
          updated.coverBlob = await freshBlob(book.coverBlob);
        } catch {
          // Already unreadable: keep the record as is; repairBrokenCovers() rebuilds it.
        }
      }
      await db.books.put(updated);
    });
  queues.set(id, next);
  void next.finally(() => {
    if (queues.get(id) === next) queues.delete(id);
  });
  return next;
}

/** A shelf cover from a stored page picture (null if that picture is unreadable too). */
async function coverFromPage(blob: Blob): Promise<{ coverBlob: Blob; aspectRatio: number } | null> {
  try {
    const img = await loadBitmap(await freshBlob(blob));
    const { w, h } = sourceSize(img);
    const coverBlob = await makeThumbnail(img, w, h, 640);
    closeSource(img);
    return w && h ? { coverBlob, aspectRatio: w / h } : null;
  } catch {
    return null;
  }
}

/**
 * Rebuild any shelf cover that can no longer be read (broken by the Safari bug
 * above), from the book's first readable page. A hand-chosen cover that broke
 * can't be recovered, so the book goes back to the automatic cover.
 */
export async function repairBrokenCovers(): Promise<number> {
  const books = await db.books.toArray();
  let fixed = 0;
  for (const b of books) {
    if (await blobReadable(b.coverBlob)) continue;
    const pages = (await getPages(b.id)).filter((p) => p.kind !== 'bookplate');
    for (const p of pages) {
      const cover = await coverFromPage(p.imageBlob);
      if (!cover) continue;
      await patchBook(b.id, { ...cover, customCover: p.id !== pages[0]?.id });
      fixed++;
      break;
    }
  }
  return fixed;
}
