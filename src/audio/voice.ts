/**
 * Parent narration: recording with MediaRecorder and playback with ambient ducking.
 * Everything stays on the device (IndexedDB) — nothing is uploaded.
 */
import { useSyncExternalStore } from 'react';
import { setDucked } from './engine';

/** True for Safari and every iOS browser (all iOS browsers are WebKit). */
function isAppleWebKit() {
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const desktopSafari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|Android/.test(ua);
  return iOS || desktopSafari;
}

/**
 * Pick a recording container the *same* browser can play back reliably:
 * AAC in MP4 on iOS/Safari, Opus in WebM on Chrome/Android/Firefox.
 */
export function pickRecordingMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const mp4 = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac'];
  const webm = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  const order = isAppleWebKit() ? [...mp4, ...webm] : [...webm, ...mp4];
  return order.find((t) => MediaRecorder.isTypeSupported?.(t));
}

export const recordingSupported = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

export const MAX_RECORDING_MS = 5 * 60_000;

export interface Recording {
  stop: () => void;
  cancel: () => void;
  startedAt: number;
}

/** Start recording from the microphone. `onDone` receives the finished clip. */
export async function startRecording(onDone: (blob: Blob, durationMs: number) => void, onError: (e: Error) => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const mimeType = pickRecordingMime();
  const rec = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 64_000 } : undefined);
  const chunks: Blob[] = [];
  const startedAt = performance.now();
  let cancelled = false;
  const release = () => stream.getTracks().forEach((t) => t.stop());
  const limit = window.setTimeout(() => rec.state !== 'inactive' && rec.stop(), MAX_RECORDING_MS);
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onerror = () => {
    release();
    onError(new Error('Recording failed'));
  };
  rec.onstop = () => {
    window.clearTimeout(limit);
    release();
    if (cancelled) return;
    const type = (rec.mimeType || mimeType || 'audio/webm').split(';')[0];
    const blob = new Blob(chunks, { type });
    if (blob.size) onDone(blob, Math.round(performance.now() - startedAt));
  };
  rec.start(1000); // timesliced so a pagehide mid-recording still has data
  return {
    startedAt,
    stop: () => rec.state !== 'inactive' && rec.stop(),
    cancel: () => {
      cancelled = true;
      if (rec.state !== 'inactive') rec.stop();
    },
  };
}

// ------------------------------------------------------------ playback ----

interface PlayState {
  playing: boolean;
  pageIndex: number | null;
}
let state: PlayState = { playing: false, pageIndex: null };
const subs = new Set<() => void>();
const emit = (s: PlayState) => {
  state = s;
  subs.forEach((f) => f());
};

export function useNarrationState(): PlayState {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
}

let audioEl: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let queueToken = 0;

function cleanup() {
  if (audioEl) {
    audioEl.onended = null;
    audioEl.onerror = null;
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
  }
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = null;
}

export function stopNarration() {
  queueToken++;
  cleanup();
  setDucked(false);
  if (state.playing) emit({ playing: false, pageIndex: null });
}

export type NarrationEnd = 'ended' | 'stopped' | 'error';

/**
 * Play clips one after another (e.g. left then right page of a spread).
 * Resolves 'ended' when every clip finished, 'stopped' if something else took
 * over, or 'error' if the browser refused to play.
 */
export async function playNarration(clips: { pageIndex: number; blob: Blob }[]): Promise<NarrationEnd> {
  stopNarration();
  if (!clips.length) return 'ended';
  let failed = false;
  const token = ++queueToken;
  audioEl ??= new Audio();
  audioEl.preload = 'auto';
  setDucked(true);
  for (const clip of clips) {
    if (token !== queueToken) return 'stopped';
    emit({ playing: true, pageIndex: clip.pageIndex });
    currentUrl = URL.createObjectURL(clip.blob);
    audioEl.src = currentUrl;
    try {
      await new Promise<void>((resolve, reject) => {
        audioEl!.onended = () => resolve();
        audioEl!.onerror = () => reject(new Error('Playback failed'));
        audioEl!.play().catch(reject);
      });
    } catch {
      failed = true;
      break;
    } finally {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      currentUrl = null;
    }
  }
  if (token !== queueToken) return 'stopped';
  setDucked(false);
  emit({ playing: false, pageIndex: null });
  return failed ? 'error' : 'ended';
}
