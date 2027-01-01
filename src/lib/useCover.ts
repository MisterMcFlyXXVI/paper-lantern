import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Dexie from 'dexie';
import { db } from '../db/db';
import type { Book } from '../db/types';
import { cropTo, detectBorders } from './borders';
import { useObjectURL } from './useObjectURL';

/**
 * A book's cover as it should look: an automatic cover (page 1) is cropped the same
 * way page 1 is in the reader. A cover chosen by hand is shown as it was saved.
 */
export function useCover(book: Book): { url: string | null; aspect: number } {
  const first = useLiveQuery(
    () =>
      db.pages
        .where('[bookId+pageIndex]')
        .between([book.id, Dexie.minKey], [book.id, Dexie.maxKey])
        .filter((p) => p.kind !== 'bookplate')
        .first(),
    [book.id],
  );
  const own = first?.crop;
  const auto = book.trimMargin === 'auto' && own === undefined;
  // A string, so an unrelated page save doesn't crop the cover again.
  const want = book.customCover || !first ? '' : own ? JSON.stringify(own) : auto ? 'auto' : '';
  const [cut, setCut] = useState<{ from: Blob; want: string; blob: Blob; aspect: number } | null>(null);

  useEffect(() => {
    if (!want) return;
    let alive = true;
    const from = book.coverBlob;
    void (async () => {
      const rect = want === 'auto' ? await detectBorders(from) : JSON.parse(want);
      if (!rect) return;
      const c = await cropTo(from, rect);
      if (alive) setCut({ from, want, blob: c.blob, aspect: c.width / c.height });
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [book.coverBlob, want]);

  const fresh = cut && cut.want === want && cut.from === book.coverBlob ? cut : null;
  const url = useObjectURL(fresh?.blob ?? book.coverBlob);
  return { url, aspect: fresh?.aspect ?? book.aspectRatio };
}
