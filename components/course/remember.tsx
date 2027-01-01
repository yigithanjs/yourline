import { useEffect, useRef, type RefObject } from "react";
import { getUnlockedAudioContext } from "@/lib/audio-unlock";

const principles = [
  "Look at the pawns first.",
  "Put two pawns in the centre.",
  "Keep your c- and f-pawns free.",
];

// Key by closing narration so editing a chapter cannot shift later cards.
const endings: Record<string, number> = {
  "/journey/philidor/line-1506.mp3": 1,
  "/journey/philidor/line-1217.mp3": 2,
  "/journey/philidor/line-1317.mp3": 3,
  "/journey/philidor/line-1704.mp3": 0, // recap
};

export function Remember({clip, visible, paused, muted, effects}: {
  clip: string;
  visible: boolean;
  paused: boolean;
  muted: boolean;
  effects: RefObject<AudioContext | null>;
}) {
  const count = endings[clip];
  const sound = useRef<AudioBuffer | null>(null);
  const played = useRef(false);
  const arrival = !!count;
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

  if (count === undefined || !visible) return null;
  return (
    <aside className="remember" data-recap={!arrival} aria-label="Remember">
      <div>
        <span>Remember</span>
        {principles.slice(0, count || principles.length).map((text, i) => (
          <p key={text} aria-current={count === i + 1}>{text}</p>
        ))}
      </div>
    </aside>
  );
}
