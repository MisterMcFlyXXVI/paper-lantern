import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost' | 'soft' | 'danger';
  icon?: ReactNode;
  active?: boolean;
};

export function Button({ variant = 'soft', icon, active, className = '', children, ...rest }: BtnProps) {
  const v = {
    primary: 'bg-amber text-espresso font-semibold active:bg-amber-soft',
    soft: 'bg-walnut-2 text-parchment active:bg-walnut-3 border border-white/5',
    ghost: 'bg-transparent text-parchment active:bg-white/10',
    danger: 'bg-red-900/60 text-red-100 active:bg-red-800/70',
  }[variant];
  return (
    <button
      type="button"
      className={`tap inline-flex items-center justify-center gap-2 rounded-full px-4 text-[15px] transition-colors disabled:opacity-40 ${v} ${
        active ? '!bg-amber/20 !text-amber ring-1 ring-amber/60' : ''
      } ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className = '',
  active,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`tap grid place-items-center rounded-full text-parchment transition-colors active:bg-white/15 disabled:opacity-35 ${
        active ? 'bg-amber/20 text-amber ring-1 ring-amber/60' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-white/10 ${className}`} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-amber transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="linen relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 p-5 pb-safe shadow-2xl sm:rounded-3xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        <h2 className="mb-4 font-serif text-2xl text-parchment">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className = '',
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={`inline-flex rounded-full bg-black/30 p-1 ${className}`} role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`tap rounded-full px-3 text-sm transition-colors ${o.value === value ? 'bg-amber text-espresso font-semibold' : 'text-parchment-dim active:bg-white/10'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="block">
      <div className="flex justify-between text-sm text-parchment-dim">
        <span>{label}</span>
        <span className="tabular-nums">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input type="range" className="w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="tap flex w-full items-center justify-between gap-3 rounded-2xl bg-black/20 px-4 py-2 text-left">
      <span>
        <span className="block text-parchment">{label}</span>
        {hint && <span className="block text-xs text-parchment-dim">{hint}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-amber' : 'bg-white/15'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-parchment shadow transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}
