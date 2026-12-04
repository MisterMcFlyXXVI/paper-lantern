import JSZip from 'jszip';
import { db, getPages, uid, saveBook } from './db';
import type { Book, Page, VoiceOver } from './types';

const FORMAT = 'paper-lantern-book@1';

const audioExt = (b: Blob) => (b.type.includes('mp4') || b.type.includes('aac') ? 'm4a' : b.type.includes('ogg') ? 'ogg' : 'webm');
const audioMime = (name: string) => (name.endsWith('.m4a') ? 'audio/mp4' : name.endsWith('.ogg') ? 'audio/ogg' : 'audio/webm');

const extFor = (b: Blob) => (b.type === 'image/png' ? 'png' : b.type === 'image/webp' ? 'webp' : 'jpg');

const KEEPSAKE = 'paper-lantern-keepsake@2';
const n3 = (n: number) => String(n).padStart(3, '0');

/**
 * Pack a book as a self-contained "Read-To-Me" keepsake bundle:
 *   manifest.json          metadata, tags, bookplate and page order
 *   cover.jpg
 *   pages/page-001.jpg …   full-resolution page images, in reading order
 *   audio/voice-001.m4a …  recorded narration for that page (.webm on Chrome/Android)
 *   bookplate/signature.png
 */
export async function exportBookZip(bookId: string, onProgress?: (v: number) => void): Promise<{ blob: Blob; filename: string; pages: number; voices: number }> {
  const book = await db.books.get(bookId);
  if (!book) throw new Error('Book not found');
  const pages = await getPages(bookId);
  const voices = new Map((await db.voiceovers.where('bookId').equals(bookId).toArray()).map((v) => [v.pageIndex, v]));
  const zip = new JSZip();
  const coverName = `cover.${extFor(book.coverBlob)}`;
  zip.file(coverName, book.coverBlob);

  const pageMeta = pages.map((p, i) => {
    const file = `pages/page-${n3(i + 1)}.${extFor(p.imageBlob)}`;
    zip.file(file, p.imageBlob);
    const v = voices.get(p.pageIndex);
    let narration = null;
    if (v) {
      const vf = `audio/voice-${n3(i + 1)}.${audioExt(v.audioBlob)}`;
      zip.file(vf, v.audioBlob);
      narration = { file: vf, durationMs: v.durationMs, createdAt: v.createdAt, mime: v.audioBlob.type };
    }
    return {
      number: i + 1,
      file,
      width: p.width,
      height: p.height,
      filterSettings: p.filterSettings,
      ...(p.half ? { half: p.half } : {}),
      ...(p.kind ? { kind: p.kind } : {}),
      narration,
    };
  });

  let bookplate = null;
  if (book.bookplate) {
    const idx = pages.findIndex((p) => p.id === book.bookplate!.pageId);
    let signature = null;
    if (book.bookplate.signature) {
      signature = 'bookplate/signature.png';
      zip.file(signature, book.bookplate.signature);
    }
    bookplate = { ownerName: book.bookplate.ownerName, dedication: book.bookplate.dedication, signature, page: idx + 1 };
  }

  const manifest = {
    format: KEEPSAKE,
    app: 'Paper Lantern',
    exportedAt: new Date().toISOString(),
    book: {
      title: book.title,
      author: book.author,
      tags: book.tags ?? [],
      isFavorite: !!book.isFavorite,
      spreadMode: book.spreadMode,
      coverSolo: book.coverSolo ?? true,
      aspectRatio: book.aspectRatio,
      currentPage: book.currentPage,
      createdAt: book.createdAt,
      source: book.source,
      cover: coverName,
      bookplate,
    },
    pages: pageMeta,
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file(
    'README.txt',
    `"${book.title}" — a Paper Lantern keepsake bundle.\n\nTo add it to a shelf: open Paper Lantern, tap Import on the bookshelf (or Settings → Import a .zip book) and choose this file.\nPages are in pages/, recorded narration in audio/.\n`,
  );
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' }, (m) => onProgress?.(m.percent / 100));
  const safe = book.title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'book';
  return { blob, filename: `${safe}.paperlantern.zip`, pages: pages.length, voices: voices.size };
}

/**
 * Hand a bundle to the system share sheet (AirDrop, Messages, Mail…), falling
 * back to a normal download where sharing files isn't supported.
 * Must be called straight from a tap — browsers only allow sharing then.
 */
export async function shareOrDownload(blob: Blob, filename: string, title: string, type = 'application/zip'): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      /* e.g. NotAllowedError — fall back to a download */
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

export const canShareFiles = () => {
  try {
    return !!navigator.canShare?.({ files: [new File([''], 'x.zip', { type: 'application/zip' })] });
  } catch {
    return false;
  }
};

export async function importBookZip(file: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(file);
  const mime = (name: string) => (name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
  const read = async (name: string, type = mime(name)) => {
    const f = zip.file(name);
    if (!f) throw new Error(`Missing ${name}`);
    return new Blob([await f.async('arraybuffer')], { type });
  };
  const manifestFile = zip.file('manifest.json');
  if (manifestFile) return importKeepsake(JSON.parse(await manifestFile.async('string')), read, zip);
  const legacy = zip.file('book.json');
  if (!legacy) throw new Error('This isn’t a Paper Lantern book (no manifest.json inside)');
  const data = JSON.parse(await legacy.async('string'));
  if (data.format !== FORMAT) throw new Error('Unsupported archive format');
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
      ...(p.half === 'left' || p.half === 'right' ? { half: p.half } : {}),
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
    tags: [],
    isFavorite: false,
  };
  const voiceovers: VoiceOver[] = [];
  for (const v of data.voiceovers ?? []) {
    const f = zip.file(v.file);
    if (!f) continue;
    voiceovers.push({
      id: uid(),
      bookId: id,
      pageIndex: v.pageIndex,
      audioBlob: new Blob([await f.async('arraybuffer')], { type: v.mime || audioMime(v.file) }),
      durationMs: v.durationMs ?? 0,
      createdAt: v.createdAt ?? Date.now(),
    });
  }
  await saveBook(book, pages);
  if (voiceovers.length) await db.voiceovers.bulkPut(voiceovers);
  return id;
}

interface KeepsakeManifest {
  format: string;
  book: {
    title?: string;
    author?: string;
    tags?: string[];
    isFavorite?: boolean;
    spreadMode?: Book['spreadMode'];
    coverSolo?: boolean;
    aspectRatio?: number;
    cover?: string;
    bookplate?: { ownerName: string; dedication: string; signature: string | null; page: number } | null;
  };
  pages: {
    number: number;
    file: string;
    width: number;
    height: number;
    filterSettings?: Page['filterSettings'];
    half?: Page['half'];
    kind?: Page['kind'];
    narration?: { file: string; durationMs?: number; createdAt?: number; mime?: string } | null;
  }[];
}

async function importKeepsake(m: KeepsakeManifest, read: (name: string, type?: string) => Promise<Blob>, zip: JSZip): Promise<string> {
  if (m.format !== KEEPSAKE) throw new Error('This bundle was made by a newer Paper Lantern — please update the app');
  const id = uid();
  const sorted = [...m.pages].sort((a, b) => a.number - b.number);
  if (!sorted.length) throw new Error('This bundle has no pages');
  const pages: Page[] = [];
  const voiceovers: VoiceOver[] = [];
  for (const [i, p] of sorted.entries()) {
    const page: Page = {
      id: uid(),
      bookId: id,
      pageIndex: i,
      imageBlob: await read(p.file),
      width: p.width,
      height: p.height,
      filterSettings: p.filterSettings ?? null,
      ...(p.half === 'left' || p.half === 'right' ? { half: p.half } : {}),
      ...(p.kind === 'bookplate' ? { kind: 'bookplate' as const } : {}),
    };
    pages.push(page);
    if (p.narration?.file && zip.file(p.narration.file)) {
      voiceovers.push({
        id: uid(),
        bookId: id,
        pageIndex: i,
        audioBlob: await read(p.narration.file, p.narration.mime || audioMime(p.narration.file)),
        durationMs: p.narration.durationMs ?? 0,
        createdAt: p.narration.createdAt ?? Date.now(),
      });
    }
  }
  const coverBlob = m.book.cover && zip.file(m.book.cover) ? await read(m.book.cover) : pages.find((p) => p.kind !== 'bookplate')!.imageBlob;
  const bp = m.book.bookplate;
  const bpPage = bp ? pages[bp.page - 1] ?? pages.find((p) => p.kind === 'bookplate') : undefined;
  const book: Book = {
    id,
    title: m.book.title || 'Imported book',
    author: m.book.author ?? '',
    coverBlob,
    aspectRatio: m.book.aspectRatio ?? 0.75,
    pageCount: pages.length,
    currentPage: 0,
    spreadMode: m.book.spreadMode ?? 'auto',
    createdAt: Date.now(),
    isStarter: false,
    source: 'zip',
    coverSolo: m.book.coverSolo ?? true,
    tags: (m.book.tags ?? []).filter((t) => typeof t === 'string'),
    isFavorite: false,
    ...(bp && bpPage
      ? {
          bookplate: {
            ownerName: bp.ownerName ?? '',
            dedication: bp.dedication ?? '',
            signature: bp.signature && zip.file(bp.signature) ? await read(bp.signature, 'image/png') : null,
            pageId: bpPage.id,
            updatedAt: Date.now(),
          },
        }
      : {}),
  };
  await saveBook(book, pages);
  if (voiceovers.length) await db.voiceovers.bulkPut(voiceovers);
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
