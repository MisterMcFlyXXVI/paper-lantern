import { Button, Sheet } from '../components/ui';
import { IconCheck, IconCrop, IconFilm, IconGrid, IconPause, IconPen, IconPlay, IconShare, IconSunset } from '../components/Icons';
import type { TrimMargin } from '../db/types';
import type { WindMinutes } from './windDown';

type ReadAlong = 'off' | 'playing' | 'paused';
type Dwell = 10 | 15 | 20;

function Segmented<T extends number | string>({ value, options, onChange, label, fmt }: {
  value: T;
  options: T[];
  onChange: (v: T) => void;
  label: string;
  fmt: (v: T) => string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-full bg-inset p-1">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={`tap rounded-full px-2 text-sm font-semibold transition-colors ${
            value === o ? 'wash-primary' : 'text-parchment-dim active:bg-hover'
          }`}
        >
          {fmt(o)}
        </button>
      ))}
    </div>
  );
}

/** The Reader's ⋯ menu: bedtime pacing plus the book-keeping tools. */
export function ReaderMenu({
  open,
  onClose,
  wind,
  readAlong,
  onToggleReadAlong,
  dwell,
  onDwell,
  hasBookplate,
  trim,
  onTrim,
  onCropCheck,
  onLogRead,
  onEditPages,
  onBookplate,
  onShare,
  onVideo,
}: {
  open: boolean;
  onClose: () => void;
  wind: { minutes: WindMinutes; level: number; remainingMin: number; start: (m: WindMinutes) => void };
  readAlong: ReadAlong;
  onToggleReadAlong: () => void;
  dwell: Dwell;
  onDwell: (d: Dwell) => void;
  hasBookplate: boolean;
  trim: TrimMargin;
  onTrim: (t: TrimMargin) => void;
  onCropCheck: () => void;
  onLogRead: () => void;
  onEditPages: () => void;
  onBookplate: () => void;
  onShare: () => void;
  onVideo: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Reading options">
      <div className="grid gap-5 text-sm">
        <section className="grid gap-2">
          <div className="flex items-center gap-2">
            <IconSunset size={18} className="text-amber" />
            <h3 className="font-serif text-base text-parchment">Bedtime Wind-Down</h3>
          </div>
          <p className="text-parchment-dim">The screen slowly turns warmer and dimmer, so the light softens as eyes get heavy.</p>
          <Segmented<WindMinutes>
            label="Wind-down length"
            value={wind.minutes}
            options={[0, 10, 15, 20]}
            onChange={(m) => wind.start(m)}
            fmt={(m) => (m ? `${m}m` : 'Off')}
          />
          {wind.minutes > 0 && (
            <p className="text-amber" role="status">
              {wind.level >= 1 ? 'Fully wound down — sleep well.' : `Dimming… about ${wind.remainingMin} min to go.`}
            </p>
          )}
        </section>

        <section className="grid gap-2">
          <div className="flex items-center gap-2">
            <IconCrop size={18} className="text-amber" />
            <h3 className="font-serif text-base text-parchment">Trim page margins</h3>
          </div>
          <p className="text-parchment-dim">Crops borders from scanned or PDF pages so the pictures fill the screen. Auto finds white, black or grey edges on each page; the percentages trim every side evenly. Saved for this book.</p>
          <Segmented<TrimMargin>
            label="Trim page margins"
            value={trim}
            options={[0, 'auto', 5, 10, 15]}
            onChange={onTrim}
            fmt={(t) => (t === 'auto' ? 'Auto' : t ? `${t}%` : 'Off')}
          />
          <Button icon={<IconCrop size={18} />} onClick={onCropCheck} className="justify-start">
            Check or fix each page’s crop
          </Button>
        </section>

        <section className="grid gap-2">
          <h3 className="font-serif text-base text-parchment">Read-Along</h3>
          <p className="text-parchment-dim">
            Pages turn by themselves. A recorded voice plays first, then the page turns; pages without a voice wait for the time below.
            Touching the page or opening the Spyglass pauses it.
          </p>
          <div className="grid grid-cols-[1fr_auto] items-center gap-2">
            <Segmented<Dwell> label="Seconds per page without a voice" value={dwell} options={[10, 15, 20]} onChange={onDwell} fmt={(d) => `${d}s`} />
            <Button
              variant={readAlong === 'playing' ? 'soft' : 'primary'}
              icon={readAlong === 'playing' ? <IconPause size={16} /> : <IconPlay size={16} />}
              onClick={() => {
                onToggleReadAlong();
                onClose();
              }}
            >
              {readAlong === 'playing' ? 'Pause' : readAlong === 'paused' ? 'Resume' : 'Start'}
            </Button>
          </div>
        </section>

        <section className="grid gap-2 border-t border-line pt-4">
          <Button variant="accent" icon={<IconCheck size={18} />} onClick={onLogRead} className="justify-start">
            Mark finished · log as read
          </Button>
          <Button icon={<IconGrid size={18} />} onClick={onEditPages} className="justify-start">
            Edit pages
          </Button>
          <Button icon={<IconPen size={18} />} onClick={onBookplate} className="justify-start">
            {hasBookplate ? 'Edit Ex Libris bookplate' : 'Add Ex Libris bookplate'}
          </Button>
          <Button icon={<IconShare size={18} />} onClick={onShare} className="justify-start">
            Share keepsake bundle
          </Button>
          <Button icon={<IconFilm size={18} />} onClick={onVideo} className="justify-start">
            Export video
          </Button>
        </section>
      </div>
    </Sheet>
  );
}
