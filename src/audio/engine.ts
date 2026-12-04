/**
 * Procedural bedtime soundscapes — 100% synthesized with the Web Audio API.
 * Zero audio files: everything works offline and adds nothing to the bundle.
 */
import { useSyncExternalStore } from 'react';
import { kvGet, kvSet } from '../db/db';
import { onPersist } from '../lib/lifecycle';

export type SoundId = 'rain' | 'crickets' | 'musicbox' | 'hearth';

export const SOUNDS: { id: SoundId; label: string; hint: string }[] = [
  { id: 'rain', label: 'Soft Rain', hint: 'Filtered pink noise, slow stereo drift' },
  { id: 'crickets', label: 'Night Crickets & Breeze', hint: 'Low wind with gentle chirps' },
  { id: 'musicbox', label: 'Music Box Lullaby', hint: 'Pentatonic chimes over a warm pad' },
  { id: 'hearth', label: 'Crackling Hearth', hint: 'Brown-noise rumble with soft crackles' },
];

export type SleepMinutes = 0 | 15 | 30 | 45;

export interface AudioState {
  active: Record<SoundId, boolean>;
  volume: number;
  muted: boolean;
  sleepMinutes: SleepMinutes;
  sleepEndsAt: number | null;
  fading: boolean;
}

const FADE_SECONDS = 15;

let state: AudioState = {
  active: { rain: false, crickets: false, musicbox: false, hearth: false },
  volume: 0.6,
  muted: false,
  sleepMinutes: 0,
  sleepEndsAt: null,
  fading: false,
};
const subs = new Set<() => void>();
function set(patch: Partial<AudioState>) {
  state = { ...state, ...patch };
  subs.forEach((s) => s());
}

export function useAudioState(): AudioState {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
}

// ---------------------------------------------------------------- graph ----

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let comp: DynamicsCompressorNode | null = null;
let duckGain: GainNode | null = null;
let ducked = false;
/** Ambient level while a parent's narration is playing (~40% quieter). */
const DUCK_LEVEL = 0.6;
const voices = new Map<SoundId, () => void>();
const noiseCache = new Map<string, AudioBuffer>();

function ensureCtx(): AudioContext {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC({ latencyHint: 'playback' });
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    master = ctx.createGain();
    master.gain.value = 0;
    duckGain = ctx.createGain();
    duckGain.gain.value = ducked ? DUCK_LEVEL : 1;
    master.connect(duckGain).connect(comp).connect(ctx.destination);
  }
  if (ctx.state !== 'running') void ctx.resume();
  return ctx;
}

function targetGain() {
  return state.muted ? 0 : state.volume * state.volume; // perceptual curve
}

function applyMaster(time = 0.25) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(master.gain.value, t);
  master.gain.linearRampToValueAtTime(targetGain(), t + time);
}

/** Looping stereo noise buffers: pink (Voss-McCartney approx.) and brown. */
function noiseBuffer(ac: AudioContext, kind: 'pink' | 'brown' | 'white', seconds = 6): AudioBuffer {
  const key = `${kind}-${ac.sampleRate}`;
  const cached = noiseCache.get(key);
  if (cached) return cached;
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w * 0.5;
      else if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // Crossfade the loop seam.
    const fade = Math.floor(ac.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[i] = d[i] * k + d[len - fade + i] * (1 - k);
    }
  }
  noiseCache.set(key, buf);
  return buf;
}

function noiseSource(ac: AudioContext, kind: 'pink' | 'brown' | 'white') {
  const s = ac.createBufferSource();
  s.buffer = noiseBuffer(ac, kind);
  s.loop = true;
  s.loopStart = 0.05;
  s.start(ac.currentTime, Math.random() * 3);
  return s;
}

function lfo(ac: AudioContext, freq: number, depth: number, type: OscillatorType = 'sine') {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = ac.createGain();
  g.gain.value = depth;
  o.connect(g);
  o.start();
  return { osc: o, out: g };
}

/** setInterval-driven look-ahead scheduler for discrete events (chirps, notes, crackles). */
function scheduler(ac: AudioContext, tick: (until: number) => void) {
  const id = window.setInterval(() => tick(ac.currentTime + 0.4), 120);
  tick(ac.currentTime + 0.4);
  return () => window.clearInterval(id);
}

function fadeOutAndStop(ac: AudioContext, bus: GainNode, nodes: AudioScheduledSourceNode[], cleanup?: () => void) {
  const t = ac.currentTime;
  bus.gain.cancelScheduledValues(t);
  bus.gain.setValueAtTime(bus.gain.value, t);
  bus.gain.linearRampToValueAtTime(0, t + 1.2);
  cleanup?.();
  window.setTimeout(() => {
    for (const n of nodes) {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
    bus.disconnect();
  }, 1400);
}

/** Where new sound buses connect: the live master, or an export mix while rendering a video. */
let busTarget: AudioNode | null = null;

function makeBus(ac: AudioContext, level: number) {
  const bus = ac.createGain();
  bus.gain.value = 0;
  bus.gain.linearRampToValueAtTime(level, ac.currentTime + 2.5);
  bus.connect(busTarget ?? master!);
  return bus;
}

// --- Soft Rain ---------------------------------------------------------------
function startRain(ac: AudioContext) {
  const bus = makeBus(ac, 0.55);
  const n = noiseSource(ac, 'pink');
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 280;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 3600;
  lp.Q.value = 0.3;
  const pan = ac.createStereoPanner();
  const panL = lfo(ac, 0.045, 0.35);
  panL.out.connect(pan.pan);
  const amp = ac.createGain();
  amp.gain.value = 0.85;
  const ampL = lfo(ac, 0.11, 0.12);
  ampL.out.connect(amp.gain);
  const cut = lfo(ac, 0.03, 700);
  cut.out.connect(lp.frequency);
  n.connect(hp).connect(lp).connect(amp).connect(pan).connect(bus);

  // A gentle second layer of distant drizzle in the opposite channel drift.
  const n2 = noiseSource(ac, 'pink');
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1400;
  bp.Q.value = 0.6;
  const g2 = ac.createGain();
  g2.gain.value = 0.25;
  const pan2 = ac.createStereoPanner();
  pan2.pan.value = 0;
  const pan2L = lfo(ac, 0.06, -0.4);
  pan2L.out.connect(pan2.pan);
  n2.connect(bp).connect(g2).connect(pan2).connect(bus);
  return () => fadeOutAndStop(ac, bus, [n, n2, panL.osc, ampL.osc, cut.osc, pan2L.osc]);
}

// --- Night Crickets & Breeze ----------------------------------------------
function startCrickets(ac: AudioContext) {
  const bus = makeBus(ac, 0.5);
  const wind = noiseSource(ac, 'pink');
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  lp.Q.value = 0.8;
  const sweep = lfo(ac, 0.05, 220);
  sweep.out.connect(lp.frequency);
  const wg = ac.createGain();
  wg.gain.value = 0.5;
  const gust = lfo(ac, 0.07, 0.25);
  gust.out.connect(wg.gain);
  wind.connect(lp).connect(wg).connect(bus);

  const chirpBus = ac.createGain();
  chirpBus.gain.value = 0.08;
  chirpBus.connect(bus);
  let next = ac.currentTime + 0.5;
  const crickets = [
    { f: 4300, pan: -0.6, rate: 1.0 },
    { f: 4650, pan: 0.5, rate: 1.3 },
    { f: 3950, pan: 0.1, rate: 0.8 },
  ];
  const stopSched = scheduler(ac, (until) => {
    while (next < until) {
      const c = crickets[Math.floor(Math.random() * crickets.length)];
      const pulses = 2 + Math.floor(Math.random() * 3);
      const p = ac.createStereoPanner();
      p.pan.value = c.pan + (Math.random() - 0.5) * 0.2;
      p.connect(chirpBus);
      for (let k = 0; k < pulses; k++) {
        const t = next + k * 0.055;
        const o = ac.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(c.f * (0.99 + Math.random() * 0.02), t);
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.6 + Math.random() * 0.4, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        o.connect(g).connect(p);
        o.start(t);
        o.stop(t + 0.05);
      }
      next += (0.55 + Math.random() * 1.1) / c.rate;
      if (Math.random() < 0.12) next += 1.5 + Math.random() * 2;
    }
  });
  return () => fadeOutAndStop(ac, bus, [wind, sweep.osc, gust.osc], stopSched);
}

// --- Music Box / Lullaby Pad ----------------------------------------------
function startMusicBox(ac: AudioContext) {
  const bus = makeBus(ac, 0.5);
  const tone = ac.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2400;
  // Simple feedback-delay "room" for a soft, dreamy tail.
  const delay = ac.createDelay(2);
  delay.delayTime.value = 0.38;
  const fb = ac.createGain();
  fb.gain.value = 0.38;
  const dlp = ac.createBiquadFilter();
  dlp.type = 'lowpass';
  dlp.frequency.value = 1500;
  const wet = ac.createGain();
  wet.gain.value = 0.35;
  tone.connect(bus);
  tone.connect(delay);
  delay.connect(dlp).connect(fb).connect(delay);
  dlp.connect(wet).connect(bus);

  // Warm pad: two detuned triangles through a low-pass, slowly breathing.
  const padG = ac.createGain();
  padG.gain.value = 0.05;
  const padLP = ac.createBiquadFilter();
  padLP.type = 'lowpass';
  padLP.frequency.value = 700;
  const breathe = lfo(ac, 0.06, 0.025);
  breathe.out.connect(padG.gain);
  padLP.connect(padG).connect(bus);
  const pads: OscillatorNode[] = [];
  const chords = [
    [130.81, 196.0, 261.63], // C
    [110.0, 164.81, 220.0], // Am
    [87.31, 130.81, 174.61], // F
    [98.0, 146.83, 196.0], // G
  ];
  const padVoices = chords[0].map((f, i) => {
    const o = ac.createOscillator();
    o.type = i === 0 ? 'sine' : 'triangle';
    o.frequency.value = f;
    o.detune.value = (i - 1) * 6;
    o.connect(padLP);
    o.start();
    pads.push(o);
    return o;
  });

  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51]; // C-major pentatonic
  let next = ac.currentTime + 0.6;
  let step = 0;
  let chordIx = 0;
  let idx = 2;
  const stopSched = scheduler(ac, (until) => {
    while (next < until) {
      if (step % 8 === 0) {
        chordIx = (chordIx + 1) % chords.length;
        padVoices.forEach((o, i) => o.frequency.setTargetAtTime(chords[chordIx][i], next, 1.2));
      }
      // Gentle random walk keeps melodies lullaby-like.
      idx = Math.max(0, Math.min(scale.length - 1, idx + Math.floor(Math.random() * 5) - 2));
      if (Math.random() > 0.18) {
        const f = scale[idx];
        for (const [mult, type, amp] of [
          [1, 'sine', 0.22],
          [2, 'triangle', 0.05],
          [4.01, 'sine', 0.02],
        ] as const) {
          const o = ac.createOscillator();
          o.type = type;
          o.frequency.value = f * mult;
          const g = ac.createGain();
          g.gain.setValueAtTime(0, next);
          g.gain.linearRampToValueAtTime(amp, next + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0008, next + 2.6 / mult);
          o.connect(g).connect(tone);
          o.start(next);
          o.stop(next + 2.8);
        }
      }
      step++;
      next += [0.6, 0.6, 0.9, 1.2][Math.floor(Math.random() * 4)];
    }
  });
  return () => fadeOutAndStop(ac, bus, [...pads, breathe.osc], stopSched);
}

// --- Crackling Hearth --------------------------------------------------------
function startHearth(ac: AudioContext) {
  const bus = makeBus(ac, 0.6);
  const rumble = noiseSource(ac, 'brown');
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 380;
  const rg = ac.createGain();
  rg.gain.value = 0.6;
  const flicker = lfo(ac, 0.23, 0.15);
  flicker.out.connect(rg.gain);
  rumble.connect(lp).connect(rg).connect(bus);

  const white = noiseBuffer(ac, 'white');
  const crackBus = ac.createGain();
  crackBus.gain.value = 0.55;
  crackBus.connect(bus);
  let next = ac.currentTime + 0.3;
  const stopSched = scheduler(ac, (until) => {
    while (next < until) {
      const burst = Math.random() < 0.2 ? 2 + Math.floor(Math.random() * 4) : 1;
      for (let k = 0; k < burst; k++) {
        const t = next + k * (0.015 + Math.random() * 0.05);
        const s = ac.createBufferSource();
        s.buffer = white;
        const hp = ac.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 1200 + Math.random() * 3200;
        hp.Q.value = 0.8 + Math.random() * 2;
        const g = ac.createGain();
        const a = 0.15 + Math.random() * 0.6;
        const dur = 0.006 + Math.random() * 0.03;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(a, t + 0.001);
        g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
        const p = ac.createStereoPanner();
        p.pan.value = (Math.random() - 0.5) * 0.8;
        s.connect(hp).connect(g).connect(p).connect(crackBus);
        s.start(t, Math.random() * 4, dur + 0.01);
      }
      next += Math.random() < 0.7 ? 0.08 + Math.random() * 0.35 : 0.6 + Math.random() * 1.4;
    }
  });
  return () => fadeOutAndStop(ac, bus, [rumble, flicker.osc], stopSched);
}

const starters: Record<SoundId, (ac: AudioContext) => () => void> = {
  rain: startRain,
  crickets: startCrickets,
  musicbox: startMusicBox,
  hearth: startHearth,
};

// ------------------------------------------------------------- public API ---

export function toggleSound(id: SoundId, on = !state.active[id]) {
  if (on) {
    const ac = ensureCtx();
    if (state.fading) cancelFade();
    if (!voices.has(id)) voices.set(id, starters[id](ac));
    applyMaster();
  } else {
    voices.get(id)?.();
    voices.delete(id);
  }
  set({ active: { ...state.active, [id]: on } });
  schedulePersist();
}

export function setVolume(v: number) {
  set({ volume: Math.max(0, Math.min(1, v)) });
  applyMaster(0.1);
  schedulePersist();
}

export function setMuted(m: boolean) {
  set({ muted: m });
  applyMaster(0.3);
  schedulePersist();
}

export function stopAll() {
  for (const stop of voices.values()) stop();
  voices.clear();
  set({ active: { rain: false, crickets: false, musicbox: false, hearth: false } });
}

// --- Sleep timer -------------------------------------------------------------
let sleepTimer: number | null = null;

function cancelFade() {
  set({ fading: false });
  applyMaster(0.5);
}

export function setSleepTimer(min: SleepMinutes) {
  if (sleepTimer) window.clearInterval(sleepTimer);
  sleepTimer = null;
  if (state.fading) cancelFade();
  if (!min) {
    set({ sleepMinutes: 0, sleepEndsAt: null });
    schedulePersist();
    return;
  }
  set({ sleepMinutes: min, sleepEndsAt: Date.now() + min * 60_000 });
  sleepTimer = window.setInterval(checkSleep, 1000);
  schedulePersist();
}

function checkSleep() {
  if (!state.sleepEndsAt || state.fading) return;
  if (Date.now() < state.sleepEndsAt) {
    subs.forEach((s) => s()); // tick countdown displays
    return;
  }
  set({ fading: true });
  if (ctx && master) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(0, t + FADE_SECONDS);
  }
  window.setTimeout(() => {
    if (!state.fading) return;
    stopAll();
    if (sleepTimer) window.clearInterval(sleepTimer);
    sleepTimer = null;
    set({ fading: false, sleepMinutes: 0, sleepEndsAt: null });
    void ctx?.suspend();
    schedulePersist();
  }, FADE_SECONDS * 1000 + 200);
}

// --- Persistence -------------------------------------------------------------
interface Persisted {
  volume: number;
  muted: boolean;
  lastActive: SoundId[];
}

let persistT: number | null = null;
function schedulePersist() {
  if (persistT) window.clearTimeout(persistT);
  persistT = window.setTimeout(persistNow, 600);
}

function persistNow() {
  const data: Persisted = {
    volume: state.volume,
    muted: state.muted,
    lastActive: (Object.keys(state.active) as SoundId[]).filter((k) => state.active[k]),
  };
  return kvSet('audio', data);
}

export async function initAudio() {
  const saved = await kvGet<Persisted | null>('audio', null);
  if (saved) set({ volume: saved.volume, muted: saved.muted });
  onPersist(persistNow);
  // Browsers require a user gesture before audio can start, so remembered
  // soundscapes are offered back in the UI rather than auto-played.
  return saved?.lastActive ?? [];
}

export function resumeSounds(ids: SoundId[]) {
  for (const id of ids) toggleSound(id, true);
}

/** Duck the ambient soundscape while narration plays, and restore it afterwards. */
export function setDucked(on: boolean) {
  ducked = on;
  if (!ctx || !duckGain) return;
  const t = ctx.currentTime;
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setValueAtTime(duckGain.gain.value, t);
  duckGain.gain.linearRampToValueAtTime(on ? DUCK_LEVEL : 1, t + (on ? 0.4 : 1.2));
}

/**
 * Start one of the procedural soundscapes on another AudioContext (the video
 * exporter's), playing into `out`. Returns a stop function.
 */
export function startSoundInto(ac: AudioContext, out: AudioNode, id: SoundId): () => void {
  busTarget = out;
  try {
    return starters[id](ac);
  } finally {
    busTarget = null;
  }
}
