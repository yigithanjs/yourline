import { useEffect, useRef, type RefObject } from "react";
import { getUnlockedAudioContext } from "@/lib/audio-unlock";

const principles = [
  "Pawns decide which pieces are strong.",
  "Two central pawns give your pieces more room.",
  "Keep the c- and f-pawns free to fight for the centre.",
];

// Anchor to the actual voice take so a reordered lesson keeps the same cues.
type Cue = { count: number; at: number; place: "middle" | "lower" | "upper" | "recap"; focus: number };
const cues: Record<string, Cue> = {
  "/journey/philidor/line-1109.mp3": { count: 1, at: 9, place: "middle", focus: 0 },
  "/journey/philidor/line-1201.mp3": { count: 2, at: 15, place: "lower", focus: 1 },
  "/journey/philidor/line-1317.mp3": { count: 3, at: 13, place: "upper", focus: 2 },
  "/journey/philidor/line-1701.mp3": { count: 3, at: 0, place: "recap", focus: -1 },
  "/journey/philidor/line-1702.mp3": { count: 3, at: -1, place: "recap", focus: 0 },
  "/journey/philidor/line-1703.mp3": { count: 3, at: -1, place: "recap", focus: 1 },
  "/journey/philidor/line-1704.mp3": { count: 3, at: -1, place: "recap", focus: 2 },
};

export function Remember({clip, word, paused, muted, effects}: {
  clip: string;
  word: number;
  paused: boolean;
  muted: boolean;
  effects: RefObject<AudioContext | null>;
}) {
  const cue = cues[clip];
  const visible = cue && word >= cue.at;
  const sound = useRef<AudioBuffer | null>(null);
  const played = useRef(false);
  const arrival = cue && cue.place !== "recap";
  useEffect(() => {
    if (!arrival || muted) return;
    const controller = new AbortController();
    const ctx = getUnlockedAudioContext(effects);
    if (ctx) void fetch("/journey/remember.mp3", {signal: controller.signal})
      .then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes))
      .then(buffer => { if (!controller.signal.aborted) sound.current = buffer; })
      .catch(() => { /* An optional effect must never interrupt the lesson. */ });
    return () => controller.abort();
  }, [arrival, effects, muted]);

  useEffect(() => {
    if (!arrival || !visible || played.current || paused) return;
    played.current = true;
    const ctx = effects.current;
    if (muted || !sound.current || ctx?.state !== "running") return;
    const source = ctx.createBufferSource();
    source.buffer = sound.current;
    const gain = ctx.createGain();
    gain.gain.value = 0.32;
    source.connect(gain).connect(ctx.destination);
    source.start();
    return () => source.stop();
  }, [arrival, visible, effects, paused, muted]);

  if (!cue || !visible) return null;
  return (
    <aside className="remember" data-place={cue.place} data-focus={cue.focus} data-done={word === Infinity && !paused} aria-label="Remember">
      <div>
        <span>Remember</span>
        {principles.slice(0, cue.count).map((text, i) => (
          <p key={text} aria-current={cue.focus === i}>{text}</p>
        ))}
      </div>
    </aside>
  );
}
