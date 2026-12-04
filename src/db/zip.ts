import JSZip from 'jszip';
import { db, getPages, uid, saveBook } from './db';
import type { Book, Page } from './types';

const FORMAT = 'paper-lantern-book@1';

const extFor = (b: Blob) => (b.type === 'image/png' ? 'png' : b.type === 'image/webp' ? 'webp' : 'jpg');

export async function exportBookZip(bookId: string): Promise<{ blob: Blob; filename: string }> {
  const book = await db.books.get(bookId);
  if (!book) throw new Error('Book not found');
  const pages = await getPages(bookId);
  const zip = new JSZip();
  const { coverBlob, ...meta } = book;
  const coverName = `cover.${extFor(coverBlob)}`;
  zip.file(coverName, coverBlob);
  const pageMeta = pages.map((p) => {
    const name = `pages/${String(p.pageIndex).padStart(4, '0')}.${extFor(p.imageBlob)}`;
    zip.file(name, p.imageBlob);
    return { file: name, pageIndex: p.pageIndex, width: p.width, height: p.height, filterSettings: p.filterSettings };
  });
  zip.file('book.json', JSON.stringify({ format: FORMAT, book: { ...meta, cover: coverName }, pages: pageMeta }, null, 2));
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  const safe = book.title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'book';
  return { blob, filename: `${safe}.paperlantern.zip` };
}

export async function importBookZip(file: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(file);
  const manifest = zip.file('book.json');
  if (!manifest) throw new Error('Not a Paper Lantern book archive (missing book.json)');
  const data = JSON.parse(await manifest.async('string'));
  if (data.format !== FORMAT) throw new Error('Unsupported archive format');
  const mime = (name: string) => (name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
  const read = async (name: string) => {
    const f = zip.file(name);
    if (!f) throw new Error(`Missing ${name}`);
    return new Blob([await f.async('arraybuffer')], { type: mime(name) });
  };
  const id = uid();
  const coverBlob = await read(data.book.cover);
  const pages: Page[] = [];
  for (const p of data.pages) {
    pages.push({
      id: uid(),
      bookId: id,
      pageIndex: p.pageIndex,
      imageBlob: await read(p.file),
      width: p.width,
      height: p.height,
      filterSettings: p.filterSettings ?? null,
    });
  }
  const book: Book = {
    id,
    title: data.book.title ?? 'Imported book',
    author: data.book.author ?? '',
    coverBlob,
    aspectRatio: data.book.aspectRatio ?? 0.75,
    pageCount: pages.length,
    currentPage: Math.min(data.book.currentPage ?? 0, Math.max(0, pages.length - 1)),
    spreadMode: data.book.spreadMode ?? 'auto',
    createdAt: Date.now(),
    isStarter: false,
    source: 'zip',
    coverSolo: data.book.coverSolo ?? true,
  };
  await saveBook(book, pages);
  return id;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
