import { IconSingle, IconSpread } from '../components/Icons';

/**
 * "1 | 2" pages-per-view switch for landscape screens. Big, labelled targets so
 * it reads at a glance in a dim bedroom; arrow keys move between the options.
 */
export function PagesToggle({ two, onChange, compact = false }: { two: boolean; onChange: (two: boolean) => void; compact?: boolean }) {
  const opt = (value: boolean, label: string, icon: React.ReactNode, n: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={two === value}
      aria-label={label}
      title={label}
      onClick={() => onChange(value)}
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          onChange(!two);
        }
      }}
      className={`tap inline-flex items-center gap-1.5 rounded-full px-3 text-sm transition-colors ${
        two === value ? 'bg-amber font-semibold text-espresso' : 'text-parchment active:bg-white/10'
      }`}
    >
      {icon}
      {!compact && <span className="tabular-nums">{n}</span>}
    </button>
  );
  return (
    <div role="radiogroup" aria-label="Pages per view" className="inline-flex shrink-0 rounded-full bg-black/40 p-0.5 ring-1 ring-white/10">
      {opt(false, 'One page at a time', <IconSingle size={18} />, '1')}
      {opt(true, 'Two-page spread', <IconSpread size={18} />, '2')}
    </div>
  );
}
