import Dexie, { type EntityTable } from 'dexie';
import type { Book, KV, Page, ScanDraft, VoiceOver } from './types';

export class PaperLanternDB extends Dexie {
  books!: EntityTable<Book, 'id'>;
  pages!: EntityTable<Page, 'id'>;
  scanDrafts!: EntityTable<ScanDraft, 'id'>;
  kv!: EntityTable<KV, 'key'>;
  voiceovers!: EntityTable<VoiceOver, 'id'>;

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
  }
}

export const db = new PaperLanternDB();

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
