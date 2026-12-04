import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../db/db';
import type { ScanDraft } from '../db/types';
import { onPersist } from '../lib/lifecycle';

const DRAFT_ID = 'current';

/** In-progress scan batch, auto-saved to IndexedDB (debounced + on hide). */
export function useScanDraft() {
  const [draft, setDraft] = useState<ScanDraft | null>(null);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef<ScanDraft | null>(null);
  const dirty = useRef(false);
  const t = useRef(0);

  useEffect(() => {
    db.scanDrafts.get(DRAFT_ID).then((d) => {
      const v = d ?? { id: DRAFT_ID, title: '', mode: 'single' as const, pages: [], updatedAt: Date.now() };
      latest.current = v;
      setDraft(v);
      setLoaded(true);
    });
  }, []);

  const flush = useCallback(async () => {
    window.clearTimeout(t.current);
    if (!dirty.current || !latest.current) return;
    dirty.current = false;
    await db.scanDrafts.put({ ...latest.current, updatedAt: Date.now() });
  }, []);

  useEffect(() => {
    const off = onPersist(flush);
    return () => {
      off();
      void flush();
    };
  }, [flush]);

  const update = useCallback((fn: (d: ScanDraft) => ScanDraft) => {
    setDraft((cur) => {
      if (!cur) return cur;
      const next = fn(cur);
      latest.current = next;
      dirty.current = true;
      window.clearTimeout(t.current);
      t.current = window.setTimeout(() => void flush(), 800);
      return next;
    });
  }, [flush]);

  const discard = useCallback(async () => {
    window.clearTimeout(t.current);
    dirty.current = false;
    await db.scanDrafts.delete(DRAFT_ID);
    const fresh = { id: DRAFT_ID, title: '', mode: 'single' as const, pages: [], updatedAt: Date.now() };
    latest.current = fresh;
    setDraft(fresh);
  }, []);

  return { draft, loaded, update, discard, flush };
}
