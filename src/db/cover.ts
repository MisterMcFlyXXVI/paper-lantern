/**
 * Choosing a book's shelf cover by hand: an uploaded picture, or any page of
 * the book. The cover is stored as a small JPEG (like the automatic one), with
 * its own aspect ratio, so the shelf shows it at its true shape.
 */
import { getPages } from './db';
import { freshBlob, patchBook } from './safeBlobs';
import { cropTo } from '../lib/borders';
import { closeSource, loadBitmap, makeThumbnail, sourceSize } from '../lib/image';

/** Covers are a little larger than page thumbnails: they also fill the Continue Reading card. */
const COVER_EDGE = 640;

async function toCover(blob: Blob): Promise<{ coverBlob: Blob; aspectRatio: number }> {
  let img: Awaited<ReturnType<typeof loadBitmap>>;
  try {
    img = await loadBitmap(blob);
  } catch {
    throw new Error('That picture couldn’t be opened. Try a JPEG or PNG.');
  }
  const { w, h } = sourceSize(img);
  if (!w || !h) {
    closeSource(img);
    throw new Error('That picture couldn’t be opened. Try a JPEG or PNG.');
  }
  const coverBlob = await makeThumbnail(img, w, h, COVER_EDGE);
  closeSource(img);
  return { coverBlob, aspectRatio: w / h };
}

/** Use an uploaded picture (a photo of the real cover, say) as the shelf cover. */
export async function setCoverFromImage(bookId: string, file: Blob) {
  const cover = await toCover(file);
  await patchBook(bookId, { ...cover, customCover: true, updatedAt: Date.now() });
}

/** Use one of the book's own pages as the shelf cover. Page 1 goes back to automatic. */
export async function setCoverFromPage(bookId: string, pageId: string) {
  const pages = await getPages(bookId);
  const page = pages.find((p) => p.id === pageId);
  if (!page) throw new Error('That page is no longer in the book');
  const first = pages.find((p) => p.kind !== 'bookplate');
  let picture = await freshBlob(page.imageBlob);
  // The automatic cover is cropped as it's shown (lib/useCover); a chosen page is cropped here.
  if (page.crop && first?.id !== pageId) picture = (await cropTo(picture, page.crop)).blob;
  const cover = await toCover(picture);
  await patchBook(bookId, { ...cover, customCover: first?.id !== pageId, updatedAt: Date.now() });
}
