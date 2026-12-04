import { THEMES, setTheme, useTheme } from '../lib/theme';
import { Sheet } from './ui';
import { IconCheck } from './Icons';

/** Choose the room the bookshelf lives in. Saved on this device only; books are untouched. */
export function ThemePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Sheet open={open} onClose={onClose} title="Choose a room">
      <div className="grid gap-2" role="radiogroup" aria-label="Theme">
        {THEMES.map((t) => {
          const on = t.id === theme;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setTheme(t.id);
                onClose();
              }}
              className={`tap flex items-center gap-3 rounded-2xl p-3 text-left ${on ? 'bg-amber/15 ring-2 ring-amber/70' : 'bg-inset active:bg-hover'}`}
            >
              <span className="flex shrink-0 overflow-hidden rounded-xl border-2 border-[#161412]/70 shadow-sm" aria-hidden="true">
                {t.swatch.map((c, i) => (
                  <span key={i} className="block h-11 w-4" style={{ background: c }} />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-lg leading-tight text-parchment">{t.name}</span>
                <span className="block text-xs text-parchment-dim">{t.blurb}</span>
              </span>
              {on && <IconCheck size={20} className="shrink-0 text-amber" />}
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-parchment-dim">The reader keeps its soft dark backdrop in every room, so pages never glare at bedtime.</p>
    </Sheet>
  );
}
