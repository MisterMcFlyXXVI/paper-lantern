import { useEffect, useRef } from 'react';
import type { Page } from '../db/types';
import { useThumbURL } from '../lib/thumbs';

const H = 76;

function Thumb({ page }: { page: Page }) {
  const url = useThumbURL(page.imageBlob, 240);
  const w = Math.round((H * page.width) / Math.max(1, page.height));
  return (
    <span className="block shrink-0 overflow-hidden bg-[#2a2620]" style={{ width: w, height: H }}>
      {url && <img src={url} alt="" className="page-img h-full w-full object-cover" draggable={false} />}
    </span>
  );
}

/**
 * A strip of page thumbnails, one per view (a page, or a two-page spread), for
 * jumping straight to any page. The current view is ringed in lantern gold.
 */
export function Filmstrip({ pages, views, viewIx, onJump }: { pages: Page[]; views: number[][]; viewIx: number; onJump: (ix: number) => void }) {
  const cur = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cur.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [viewIx]);
  return (
    <div className="pl-strip overflow-x-auto overscroll-contain px-safe pb-1 pt-2" role="listbox" aria-label="Jump to a page">
      <div className="flex w-max items-end gap-3 px-2">
        {views.map((v, ix) => {
          const on = ix === viewIx;
          const label = v.map((i) => i + 1).join('–');
          return (
            <button
              key={ix}
              ref={on ? cur : undefined}
              type="button"
              role="option"
              aria-selected={on}
              aria-label={`Page ${label}`}
              onClick={() => onJump(ix)}
              className="group flex shrink-0 flex-col items-center gap-1"
            >
              <span
                className={`flex overflow-hidden rounded-[3px] transition-transform ${
                  on
                    ? 'scale-105 ring-[3px] ring-[#f2b938] shadow-[0_0_14px_rgba(242,185,56,0.55)]'
                    : 'opacity-80 ring-1 ring-white/15 group-active:scale-95'
                }`}
              >
                {v.map((i) => pages[i] && <Thumb key={pages[i].id} page={pages[i]} />)}
              </span>
              <span className={`text-[11px] tabular-nums ${on ? 'font-semibold text-[#f2b938]' : 'text-parchment-dim'}`}>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
