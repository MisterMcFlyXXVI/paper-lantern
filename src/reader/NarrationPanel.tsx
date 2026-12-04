import { useEffect, useRef, useState } from 'react';
import type { Page, VoiceOver } from '../db/types';
import { deleteVoiceOver, saveVoiceOver } from '../db/db';
import { onPersist } from '../lib/lifecycle';
import { playNarration, recordingSupported, startRecording, stopNarration, useNarrationState, MAX_RECORDING_MS, type Recording } from '../audio/voice';
import { Toggle } from '../components/ui';
import { IconClose, IconMic, IconPlay, IconStop, IconTrash } from '../components/Icons';

const fmt = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Floating card for recording a parent's narration of the pages on screen.
 * Kept small and docked above the bottom HUD so the page stays visible to read from.
 */
export function NarrationPanel({
  bookId,
  pages,
  voices,
  autoPlay,
  onAutoPlay,
  onClose,
}: {
  bookId: string;
  pages: Page[];
  voices: Map<number, VoiceOver>;
  autoPlay: boolean;
  onAutoPlay: (v: boolean) => void;
  onClose: () => void;
}) {
  const [rec, setRec] = useState<{ pageIndex: number; handle: Recording } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const narration = useNarrationState();
  const recRef = useRef(rec);
  recRef.current = rec;

  useEffect(() => {
    if (!rec) return;
    const id = window.setInterval(() => setElapsed(performance.now() - rec.handle.startedAt), 250);
    return () => window.clearInterval(id);
  }, [rec]);

  // Finish (and save) a recording if the app is hidden, the page turns or the panel closes.
  useEffect(() => onPersist(() => recRef.current?.handle.stop()), []);
  const pageKey = pages.map((p) => p.pageIndex).join(',');
  useEffect(() => () => recRef.current?.handle.stop(), [pageKey]);

  const record = async (pageIndex: number) => {
    setError(null);
    stopNarration();
    try {
      const handle = await startRecording(
        (blob, ms) => {
          void saveVoiceOver(bookId, pageIndex, blob, ms);
          setRec(null);
        },
        (e) => {
          setError(e.message);
          setRec(null);
        },
      );
      setElapsed(0);
      setRec({ pageIndex, handle });
    } catch (e) {
      const name = (e as Error).name;
      setError(name === 'NotAllowedError' ? 'Microphone permission was declined.' : 'Could not start the microphone.');
    }
  };

  if (!recordingSupported()) {
    return (
      <Card onClose={onClose}>
        <p className="text-sm text-parchment-dim">Voice recording isn’t supported in this browser.</p>
      </Card>
    );
  }

  return (
    <Card onClose={() => { rec?.handle.stop(); onClose(); }}>
      <div className="grid gap-2">
        {pages.map((p) => {
          const v = voices.get(p.pageIndex);
          const recording = rec?.pageIndex === p.pageIndex;
          const playingThis = narration.playing && narration.pageIndex === p.pageIndex;
          return (
            <div key={p.id} className="flex items-center gap-2 rounded-2xl bg-black/25 px-3 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="font-serif text-parchment">Page {p.pageIndex + 1}</p>
                <p className="text-xs tabular-nums text-parchment-dim">
                  {recording ? (
                    <span className="text-red-300">● Recording {fmt(elapsed)} / {fmt(MAX_RECORDING_MS)}</span>
                  ) : v ? (
                    `Narration · ${fmt(v.durationMs)}`
                  ) : (
                    'No narration yet'
                  )}
                </p>
              </div>
              {recording ? (
                <button type="button" onClick={() => rec?.handle.stop()} className="tap inline-flex items-center gap-1 rounded-full bg-red-700/80 px-3 text-sm font-semibold text-white" aria-label="Stop recording">
                  <IconStop size={16} /> Stop
                </button>
              ) : (
                <>
                  {v && (
                    <button
                      type="button"
                      aria-label={playingThis ? 'Stop narration' : `Play narration for page ${p.pageIndex + 1}`}
                      onClick={() => (playingThis ? stopNarration() : void playNarration([{ pageIndex: p.pageIndex, blob: v.audioBlob }]))}
                      className="tap grid place-items-center rounded-full text-amber"
                    >
                      {playingThis ? <IconStop size={18} /> : <IconPlay size={18} />}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!!rec}
                    onClick={() => record(p.pageIndex)}
                    className="tap inline-flex items-center gap-1 rounded-full bg-amber/15 px-3 text-sm text-amber ring-1 ring-amber/40 disabled:opacity-40"
                  >
                    <IconMic size={16} /> {v ? 'Re-record' : 'Record'}
                  </button>
                  {v && (
                    <button
                      type="button"
                      aria-label={`Delete narration for page ${p.pageIndex + 1}`}
                      disabled={!!rec}
                      onClick={() => {
                        if (confirm(`Delete the narration for page ${p.pageIndex + 1}?`)) void deleteVoiceOver(bookId, p.pageIndex);
                      }}
                      className="tap grid place-items-center rounded-full text-parchment-dim disabled:opacity-40"
                    >
                      <IconTrash size={18} />
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
        {error && <p className="rounded-xl bg-red-900/40 px-3 py-2 text-sm text-red-100">{error}</p>}
        <Toggle checked={autoPlay} onChange={onAutoPlay} label="Auto-play narration on page turn" hint="Background sounds dip softly while a voice plays." />
        <p className="px-1 text-[11px] text-parchment-dim">Recordings stay on this device and are included in .zip backups.</p>
      </div>
    </Card>
  );
}

function Card({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-x-0 z-40 flex justify-center px-3"
      style={{ bottom: 'calc(max(env(safe-area-inset-bottom), 0.5rem) + 64px)' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="linen w-full max-w-md rounded-3xl border border-amber/25 p-3 shadow-2xl" role="dialog" aria-label="Record narration">
        <div className="mb-2 flex items-center justify-between pl-1">
          <h2 className="font-serif text-lg text-parchment">Your voice, page by page</h2>
          <button type="button" aria-label="Close narration panel" onClick={onClose} className="tap grid place-items-center rounded-full text-parchment-dim">
            <IconClose size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
