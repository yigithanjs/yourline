import type { Verdict } from "./course/verdict";

export type ChessMoveSoundType = "move" | "capture" | "check" | "explosion";

export function standardMoveSound(san: string): "move" | "capture" | "check" {
  if (/[+#]/.test(san)) return "check";
  return san.includes("x") ? "capture" : "move";
}

// Original wooden piece foley, mono at 24 kHz. Each slot includes its decay.
const slotSeconds = 0.25;
const moves = {
  move: [0, 2, 3],
  capture: [4, 5],
  check: [6],
  explosion: [7],
};
const badges = {
  master: [8, 1.12],
  best: [9, 1.06],
  okay: [2, 1],
  inaccuracy: [10, 0.95],
  mistake: [11, 0.86],
  blunder: [5, 0.78],
} satisfies Record<Verdict, [number, number]>;

const buffers = new WeakMap<AudioContext, Promise<AudioBuffer>>();
const counters = new WeakMap<AudioContext, Map<ChessMoveSoundType, number>>();

let samples:Promise<ArrayBuffer>|undefined;
export function preloadBoardSounds(){
  if(!samples){
    samples=fetch("/board-foley.wav",{cache:"force-cache"}).then(response=>{
      if(!response.ok)throw Error("Board sounds unavailable");
      return response.arrayBuffer();
    });
    void samples.catch(()=>{samples=undefined});
  }
  return samples;
}
function load(context: AudioContext) {
  const cached = buffers.get(context);
  if (cached) return cached;
  const request = preloadBoardSounds().then(data=>context.decodeAudioData(data.slice(0)));
  buffers.set(context, request);
  void request.catch(() => buffers.delete(context));
  return request;
}

export function prepareBoardSounds(context: AudioContext) {
  void load(context);
}

function play(context: AudioContext, slot: number, rate = 1, volume = 0.6) {
  const started = performance.now();
  void load(context).then(buffer => {
    // A delayed download must never sound like another move.
    if (document.hidden || context.state !== "running" || performance.now() - started > 160) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(context.destination);
    source.start(0, slot * slotSeconds, slotSeconds);
  }).catch(() => {
    // Sound is optional. Never interrupt play on a failed decode or closed context.
  });
}

export function playChessMoveSound(context: AudioContext, type: ChessMoveSoundType) {
  const counts = counters.get(context) ?? new Map<ChessMoveSoundType, number>();
  counters.set(context, counts);
  const index = counts.get(type) ?? 0;
  counts.set(type, (index + 1) % moves[type].length);
  play(context, moves[type][index]);
}

export function playBadgeSound(context: AudioContext, kind: Verdict) {
  const [slot, rate] = badges[kind];
  play(context, slot, rate, 0.48);
}
