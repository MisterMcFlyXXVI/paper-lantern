import Dexie, { type EntityTable } from 'dexie';
import type { Book, KV, Page, ReadingLog, ScanDraft, VoiceOver } from './types';
import { closeSource, loadBitmap, makeThumbnail, sourceSize } from '../lib/image';

export class PaperLanternDB extends Dexie {
  books!: EntityTable<Book, 'id'>;
  pages!: EntityTable<Page, 'id'>;
  scanDrafts!: EntityTable<ScanDraft, 'id'>;
  kv!: EntityTable<KV, 'key'>;
  voiceovers!: EntityTable<VoiceOver, 'id'>;
  readingLogs!: EntityTable<ReadingLog, 'id'>;

  constructor() {
    super('paper-lantern');
    this.version(1).stores({
      books: 'id, title, createdAt, isStarter',
      pages: 'id, bookId, [bookId+pageIndex]',
      scanDrafts: 'id, updatedAt',
      kv: 'key',
    });
    // Phase 2: per-page parent narration.
    this.version(2).stores({
      voiceovers: 'id, bookId, [bookId+pageIndex]',
    });
    // Phase 3: favourites, tags and "Continue Reading".
    this.version(3)
      .stores({ books: 'id, title, createdAt, isStarter, lastReadAt, *tags' })
      .upgrade((tx) =>
        tx
          .table('books')
          .toCollection()
          .modify((b: Book) => {
            b.tags ??= b.isStarter && b.title.startsWith('The Moon') ? ['bedtime'] : [];
            b.isFavorite ??= false;
          }),
      );
    // Phase 5: the "Books Read" log (app books and physical books).
    this.version(4).stores({
      readingLogs: 'id, dateRead, source, bookId',
    });
  }
}

export const db = new PaperLanternDB();

/** Ids of books that have a recorded voice. Never throws: a failing read just means "none". */
export async function voicedBookIds(): Promise<Set<string>> {
  try {
    return new Set((await db.voiceovers.orderBy('bookId').keys()) as string[]);
  } catch (e) {
    dbState.problem = `${(e as Error).name}: ${(e as Error).message}`;
    return new Set();
  }
}

/** Erase this phone's Paper Lantern storage (last resort for a database Safari can't read). */
export async function resetLocalStorage() {
  try {
    db.close();
  } catch {
    /* ignore */
  }
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase('paper-lantern');
    r.onsuccess = r.onerror = r.onblocked = () => res();
    setTimeout(res, 4000);
  });
  location.reload();
}

/**
 * Safari sometimes leaves its first IndexedDB open hanging forever (the shelf then sits
 * on "Lighting the lantern…"). Give each attempt a few seconds, then close and retry,
 * and keep the reason around so the screen can show it if every attempt fails.
 */
export const dbState = { ok: false, problem: null as string | null };
export async function ensureDbOpen(attempts = 5): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      await Promise.race([
        db.open(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('Storage on this device didn’t answer')), 4000 + i * 2000)),
      ]);
      // A first open that was interrupted can leave a database with no tables in it.
      // Then there is nothing to lose, so build it again from scratch.
      const have = db.backendDB().objectStoreNames;
      if (!db.tables.every((t) => have.contains(t.name))) {
        await db.delete();
        await db.open();
      }
      // Health check: run the kinds of reads the shelf makes. Some phones open the database fine
      // and then fail the first read ("Unable to open cursor"); closing and reopening often cures it.
      await db.books.orderBy('createdAt').reverse().limit(1).toArray();
      await voicedBookIds();
      dbState.ok = true;
      dbState.problem = null;
      if (i > 0) window.dispatchEvent(new Event('paper-lantern-db-recovered'));
      return true;
    } catch (e) {
      const err = e as Error;
      dbState.problem = `${err.name}: ${err.message}`;
      try {
        db.close();
      } catch {
        /* ignore */
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  return false;
}

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

export async function getPages(bookId: string): Promise<Page[]> {
  return db.pages.where('[bookId+pageIndex]').between([bookId, Dexie.minKey], [bookId, Dexie.maxKey]).toArray();
}

export async function deleteBook(bookId: string) {
  await db.transaction('rw', db.books, db.pages, db.voiceovers, async () => {
    await db.pages.where('bookId').equals(bookId).delete();
    await db.voiceovers.where('bookId').equals(bookId).delete();
    await db.books.delete(bookId);
  });
}

export async function saveBook(book: Book, pages: Page[]) {
  await db.transaction('rw', db.books, db.pages, async () => {
    await db.books.put(book);
    await db.pages.bulkPut(pages);
  });
}

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key);
  return row ? (row.value as T) : fallback;
}

export async function kvSet<T>(key: string, value: T) {
  await db.kv.put({ key, value });
}

/** Ask the browser to keep our data (best-effort; Safari/Chrome may decide). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persisted && !(await navigator.storage.persisted())) {
      await navigator.storage.persist?.();
    }
  } catch {
    /* ignore */
  }
}

export async function getVoiceOvers(bookId: string): Promise<VoiceOver[]> {
  return db.voiceovers.where('bookId').equals(bookId).toArray();
}

/** Save (or replace) the narration for one page. */
export async function saveVoiceOver(bookId: string, pageIndex: number, audioBlob: Blob, durationMs: number) {
  await db.transaction('rw', db.voiceovers, async () => {
    await db.voiceovers.where('[bookId+pageIndex]').equals([bookId, pageIndex]).delete();
    await db.voiceovers.add({ id: uid(), bookId, pageIndex, audioBlob, durationMs, createdAt: Date.now() });
  });
}

export async function deleteVoiceOver(bookId: string, pageIndex: number) {
  await db.voiceovers.where('[bookId+pageIndex]').equals([bookId, pageIndex]).delete();
}

/** A small JPEG of an image blob, for reading-log covers (null if it can't be decoded). */
export async function coverThumb(blob: Blob, edge = 360): Promise<Blob | undefined> {
  try {
    const img = await loadBitmap(blob);
    const { w, h } = sourceSize(img);
    const t = await makeThumbnail(img, w, h, edge);
    closeSource(img);
    return t;
  } catch {
    return undefined;
  }
}

/** Record that a shelf book was read (from its last page or its ⋯ menu). */
export async function logBookRead(book: Book, dateRead = Date.now(), note?: string) {
  const entry: ReadingLog = {
    id: uid(),
    title: book.title,
    author: book.author,
    source: 'app',
    bookId: book.id,
    coverThumbBlob: await coverThumb(book.coverBlob),
    dateRead,
    ...(note ? { note } : {}),
  };
  await db.readingLogs.add(entry);
  return entry;
}

/** The most recent time this book was logged as read, if ever. */
export async function lastLoggedRead(bookId: string): Promise<number | undefined> {
  const rows = await db.readingLogs.where('bookId').equals(bookId).toArray();
  return rows.length ? Math.max(...rows.map((r) => r.dateRead)) : undefined;
}
