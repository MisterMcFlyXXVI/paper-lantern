import Dexie, { type EntityTable } from 'dexie';
import type { Book, KV, Page, ScanDraft } from './types';

export class PaperLanternDB extends Dexie {
  books!: EntityTable<Book, 'id'>;
  pages!: EntityTable<Page, 'id'>;
  scanDrafts!: EntityTable<ScanDraft, 'id'>;
  kv!: EntityTable<KV, 'key'>;

  constructor() {
    super('paper-lantern');
    this.version(1).stores({
      books: 'id, title, createdAt, isStarter',
      pages: 'id, bookId, [bookId+pageIndex]',
      scanDrafts: 'id, updatedAt',
      kv: 'key',
    });
  }
}

export const db = new PaperLanternDB();

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

export async function getPages(bookId: string): Promise<Page[]> {
  return db.pages.where('[bookId+pageIndex]').between([bookId, Dexie.minKey], [bookId, Dexie.maxKey]).toArray();
}

export async function deleteBook(bookId: string) {
  await db.transaction('rw', db.books, db.pages, async () => {
    await db.pages.where('bookId').equals(bookId).delete();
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
