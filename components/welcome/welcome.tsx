"use client";

import { memo, useLayoutEffect, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Pause, Play, Volume2, VolumeX } from "lucide-react";
import script from "./script.json";
import "chessground/assets/chessground.cburnett.css";
import "./welcome.css";

const seen = "yourline.welcome.seen";
function rememberVisit() {
  try {
    localStorage.setItem(seen, "1");
  } catch {}
}

function Photo({ id, name }: { id: string; name: string }) {
  return (
    <figure className="memoryPrint">
      <div style={{ backgroundImage: "url(/journey/" + id + ".webp)" }} />
      <figcaption>{name}</figcaption>
    </figure>
  );
}

const opening = [
  [52, 36],
  [12, 28],
  [62, 45],
  [1, 18],
  [61, 34],
  [6, 21],
  [60, 62],
  [63, 61],
];
const pieces =
  "rnbqkbnrpppppppp                                PPPPPPPPRNBQKBNR";
const roles = ["rook", "knight", "bishop", "queen", "king", "pawn"];
const Miniature = memo(function Miniature({ step }: { step: number }) {
  const board = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = board.current!;
    for (const [origin, piece] of [...pieces].entries()) {
      if (piece === " ") continue;
      const icon = document.createElement("piece");
      icon.dataset.origin = String(origin);
      icon.className =
        roles["rnbqkp".indexOf(piece.toLowerCase())] +
        (piece === piece.toLowerCase() ? " black" : " white");
      host.appendChild(icon);
    }
    return () => host.replaceChildren();
  }, []);
  useLayoutEffect(() => {
    board.current!.querySelectorAll<HTMLElement>("piece").forEach((icon) => {
      const origin = Number(icon.dataset.origin);
      const dest =
        opening.slice(0, step).find(([from]) => from === origin)?.[1] ?? origin;
      icon.style.transform =
        "translate(" +
        (dest % 8) * 100 +
        "%," +
        Math.floor(dest / 8) * 100 +
        "%)";
    });
  }, [step]);
  return (
    <div className="studyPrint">
      <div className="miniature cg-wrap" ref={board} />
    </div>
  );
});
function Artwork({ index, time }: { index: number; time: number }) {
  const progress = Math.min(
    1,
    Math.max(0, (time - script[11].times[1]) / 1.86),
  );
  const year =
    1749 + Math.round((new Date().getFullYear() - 1749) * (1 - progress) ** 2);
  if (index >= 11)
    return (
      <div className="arrival">
        <div className="dateRoll">{year}</div>
        <div className="dateStill">1749</div>
        {progress === 1 && (
          <Photo id="philidor" name="François-André Philidor" />
        )}
      </div>
    );
  if (index === 1 || index === 2 || index === 9 || index === 10) {
    const moments =
      index <= 2
        ? [5.28, 5.82, 6.31, 6.67, 7.02, 7.36, 7.68, 7.68]
        : [33.95, 34.43, 34.95, 35.39];
    return <Miniature step={moments.filter((at) => time >= at).length} />;
  }
  return (
    <div
      className={
        "fan " + (index === 4 ? "attack" : index === 5 ? "defence" : "")
      }
    >
      <Photo id="anderssen" name="Anderssen" />
      <Photo id="steinitz" name="Steinitz" />
      <Photo id="morphy" name="Morphy" />
    </div>
  );
}

export function Welcome({ replay = false }: { replay?: boolean }) {
  const router = useRouter();
  const audio = useRef<HTMLAudioElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "paused" | "ended">(
    "ready",
  );
  const [muted, mute] = useState(false);
  const [silent, fallback] = useState(false);
  const [time, setTime] = useState(0);
  const elapsed = useRef(0);
  const playing = phase === "playing",
    ended = phase === "ended",
    ready = phase === "ready";
  const index = Math.max(
    0,
    script.findLastIndex((s) => s.times[0] <= time + 0.04),
  );
  const line = script[index];
  useEffect(() => {
    if (!replay) {
      try {
        if (
          localStorage.getItem(seen) ||
          Object.keys(localStorage).some(
            (k) =>
              k.startsWith("yourline.course.v2:") ||
              k === "yourline.course.philidor" ||
              k === "yourline.archive.philidor.v1",
          )
        ) {
          router.replace("/dashboard");
          return;
        }
      } catch {}
    }
    router.prefetch("/learn/philidor");
  }, [router, replay]);
  useEffect(() => {
    if (!playing) return;
    const a = audio.current!;
    const base = performance.now() - elapsed.current * 1000;
    let timeStamp = -1,
      frame = 0,
      lastProgress = performance.now();
    function tick() {
      const now = performance.now();
      const next = silent ? (now - base) / 1000 : a.currentTime;
      if (next !== elapsed.current) lastProgress = now;
      if (!silent && now - lastProgress > 6000) {
        a.pause();
        fallback(true);
        return;
      }
      elapsed.current = next;
      if (Math.abs(next - timeStamp) >= 0.04) {
        timeStamp = next;
        setTime(next);
      }
      if (silent && next >= script.at(-1)!.times.at(-1)! + 0.8) {
        setPhase("ended");
        return;
      }
      frame = requestAnimationFrame(tick);
    }
    function hide() {
      if (document.hidden) {
        a.pause();
        setPhase("paused");
      }
    }
    frame = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", hide);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [playing, silent]);
  function toggle() {
    const a = audio.current!;
    if (playing) {
      a.pause();
      setPhase("paused");
      return;
    }
    rememberVisit();
    setPhase("playing");
    if (!silent)
      void a.play().catch((e) => {
        if (e.name !== "AbortError") fallback(true);
      });
  }
  function leave(lesson: boolean) {
    rememberVisit();
    audio.current?.pause();
    router.replace(
      lesson
        ? "/learn/philidor?start=beginning" + (muted ? "&quiet=1" : "")
        : "/dashboard",
    );
  }
  return (
    <main className="firstVisit">
      <audio
        ref={audio}
        muted={muted}
        src="/journey/welcome.mp3"
        preload="metadata"
        onEnded={() => {
          setTime(script.at(-1)!.times.at(-1)!);
          setPhase("ended");
        }}
      />
      <div className="welcomeTools">
        {!ready && !ended && (
          <button aria-label={playing ? "Pause" : "Resume"} onClick={toggle}>
            {playing ? <Pause /> : <Play />}
          </button>
        )}
        {!silent && (
          <button
            aria-label={muted ? "Unmute" : "Mute"}
            onClick={() => mute(!muted)}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
        )}
        {!ended && <button onClick={() => leave(false)}>Skip</button>}
      </div>
      <section>
        <div className="exhibit" aria-hidden="true">
          <Artwork index={ready ? -1 : index} time={time} />
        </div>
        <div className="welcomeCopy">
          {ready ? (
            <h1>
              Who taught us
              <br />
              how to play chess?
            </h1>
          ) : (
            <p key={index} aria-live="polite">
              {line.words.map((word, i) => (
                <span
                  key={i}
                  className={ended || time + 0.04 >= line.times[i] ? "lit" : ""}
                >
                  {word}{" "}
                </span>
              ))}
            </p>
          )}
        </div>
        <div className="welcomeAction">
          {(ready || ended) && (
            <button onClick={ready ? toggle : () => leave(true)}>
              {ready ? "Begin" : "Meet Philidor"} <ArrowRight size={18} />
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
