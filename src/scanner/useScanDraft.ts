import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../db/db';
import type { ScanDraft } from '../db/types';
import { onPersist } from '../lib/lifecycle';

/**
 * In-progress scan batch, auto-saved to IndexedDB (debounced + on hide).
 * 'current' = the whole-book scan in progress; 'replace' = a single-page re-scan.
 */
export function useScanDraft(DRAFT_ID: 'current' | 'replace' = 'current') {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
