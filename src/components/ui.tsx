import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'accent' | 'ghost' | 'soft' | 'danger';
  icon?: ReactNode;
  active?: boolean;
};

export function Button({ variant = 'soft', icon, active, className = '', children, ...rest }: BtnProps) {
  const v = {
    primary: 'wash-primary font-semibold',
    accent: 'wash-accent font-semibold',
    soft: 'wash-soft',
    ghost: 'bg-transparent text-parchment active:bg-hover',
    danger: 'wash-danger',
  }[variant];
  return (
    <button
      type="button"
      className={`tap inline-flex items-center justify-center gap-2 rounded-full px-4 text-[15px] disabled:opacity-40 ${active ? 'wash-primary font-semibold' : v} ${className}`}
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
      className={`tap grid place-items-center rounded-full text-parchment transition-colors active:bg-hover disabled:opacity-35 ${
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
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-track ${className}`} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="wash-progress h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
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
      <div className="absolute inset-0 bg-scrim backdrop-blur-[2px]" onClick={onClose} />
      <div className="paper-card sheet-card glow-frame flex max-h-[88dvh] w-full max-w-lg flex-col">
        <div className="overflow-y-auto p-5 pb-safe">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line sm:hidden" />
          <h2 className="mb-4 font-serif text-2xl text-parchment">{title}</h2>
          {children}
        </div>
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
    <div className={`ink-frame inline-flex gap-0.5 rounded-[22px_26px_23px_20px/24px_21px_26px_22px] bg-inset p-1 ${className}`} role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`tap rounded-full px-3 text-sm transition-colors ${o.value === value ? 'wash-primary font-semibold' : 'text-parchment-dim active:bg-hover'}`}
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
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="tap ink-frame flex w-full items-center justify-between gap-3 rounded-[16px_20px_17px_21px/19px_15px_20px_16px] bg-inset px-4 py-2 text-left">
      <span>
        <span className="block text-parchment">{label}</span>
        {hint && <span className="block text-xs text-parchment-dim">{hint}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'wash-primary' : 'bg-track'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-walnut shadow ring-1 ring-line transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}
