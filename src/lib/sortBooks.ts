import type { Book } from '../db/types';

export type ShelfSort = 'newest' | 'oldest' | 'title' | 'titleDesc' | 'author' | 'recent';

export const SORTS: { id: ShelfSort; label: string }[] = [
  { id: 'newest', label: 'Newest added' },
  { id: 'oldest', label: 'Oldest added' },
  { id: 'title', label: 'Title A–Z' },
  { id: 'titleDesc', label: 'Title Z–A' },
  { id: 'author', label: 'Author A–Z' },
  { id: 'recent', label: 'Recently read' },
];

const text = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** "The Moon" files under M, like a library shelf. */
const titleKey = (b: Book) => b.title.trim().replace(/^(the|a|an)\s+/i, '');

export function sortBooks(books: Book[], sort: ShelfSort): Book[] {
  const byTitle = (a: Book, b: Book) => text.compare(titleKey(a), titleKey(b));
  const compare: Record<ShelfSort, (a: Book, b: Book) => number> = {
    newest: (a, b) => b.createdAt - a.createdAt,
    oldest: (a, b) => a.createdAt - b.createdAt,
    title: byTitle,
    titleDesc: (a, b) => byTitle(b, a),
    // Books without an author go last.
    author: (a, b) => Number(!a.author.trim()) - Number(!b.author.trim()) || text.compare(a.author, b.author) || byTitle(a, b),
    // Never-opened books go last, newest first.
    recent: (a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0) || b.createdAt - a.createdAt,
  };
  return [...books].sort(compare[sort] ?? compare.newest);
}
