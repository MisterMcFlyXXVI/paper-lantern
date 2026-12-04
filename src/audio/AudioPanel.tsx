import { useEffect, useState } from 'react';
import { SOUNDS, setMuted, setSleepTimer, setVolume, toggleSound, useAudioState, type SleepMinutes } from './engine';
import { Segmented, Sheet } from '../components/ui';
import { IconMute, IconVolume } from '../components/Icons';

function fmt(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function AudioPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const a = useAudioState();
  const [, force] = useState(0);
  useEffect(() => {
    if (!open || !a.sleepEndsAt) return;
    const id = window.setInterval(() => force((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [open, a.sleepEndsAt]);

  return (
    <Sheet open={open} onClose={onClose} title="Bedtime Sounds">
      <p className="-mt-2 mb-4 text-sm text-parchment-dim">Gently synthesized on your device — no downloads, works offline.</p>
      <div className="grid gap-2">
        {SOUNDS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={a.active[s.id]}
            onClick={() => toggleSound(s.id)}
            className={`tap flex items-center justify-between rounded-2xl px-4 py-3 text-left transition-colors ${
              a.active[s.id] ? 'bg-amber/15 ring-1 ring-amber/60' : 'bg-black/25 active:bg-white/10'
            }`}
          >
            <span>
              <span className={`block font-serif text-lg ${a.active[s.id] ? 'text-amber' : 'text-parchment'}`}>{s.label}</span>
              <span className="block text-xs text-parchment-dim">{s.hint}</span>
            </span>
            <span className={`h-3 w-3 rounded-full ${a.active[s.id] ? 'bg-amber shadow-[0_0_12px_#E89B3C]' : 'bg-white/15'}`} />
          </button>
        ))}
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          aria-label={a.muted ? 'Unmute' : 'Mute'}
          onClick={() => setMuted(!a.muted)}
          className="tap grid place-items-center rounded-full bg-black/25 text-parchment"
        >
          {a.muted ? <IconMute /> : <IconVolume />}
        </button>
        <input
          aria-label="Master volume"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={a.volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          className="flex-1"
        />
        <span className="w-10 text-right text-sm tabular-nums text-parchment-dim">{Math.round(a.volume * 100)}%</span>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-parchment">Sleep timer</span>
          <span className="text-sm tabular-nums text-amber">
            {a.fading ? 'Fading out…' : a.sleepEndsAt ? `${fmt(a.sleepEndsAt - Date.now())} left` : ''}
          </span>
        </div>
        <Segmented<SleepMinutes>
          value={a.sleepMinutes}
          onChange={setSleepTimer}
          options={[
            { value: 15, label: '15m' },
            { value: 30, label: '30m' },
            { value: 45, label: '45m' },
            { value: 0, label: 'Off' },
          ]}
        />
        <p className="mt-2 text-xs text-parchment-dim">When time is up, sounds fade softly to silence over 15 seconds.</p>
      </div>
    </Sheet>
  );
}
