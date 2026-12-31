"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ArrowRight, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { Arrival } from "@/components/welcome/arrival";
import { Board } from "./board";
import { marksAt, type ChapterIntro } from "@/lib/course/model";
import "./chapter-opening.css";

const OpeningBoard = memo(Board);
const noMarks: ReturnType<typeof marksAt> = [];
export function ChapterOpening({
  embedded = false,
  intro,
  id,
  name,
  joined,
  muted,
  mute,
  paused,
  pause,
  auto,
  close,
  done,
}: {
  embedded?: boolean;
  intro: ChapterIntro;
  id: string;
  name: string;
  joined: boolean;
  muted: boolean;
  mute: (value: boolean) => void;
  paused: boolean;
  pause: (value: boolean) => void;
  auto: boolean;
  close: () => void;
  done: () => void;
}) {
  const { frames } = intro;
  const start = joined ? intro.joinAt : 0;
  const offset = Math.max(0, frames[start].times[0] - 0.14);
  const audio = useRef<HTMLAudioElement>(null);
  const elapsed = useRef(offset);
  const [clock, display] = useState(offset);
  const [ended, finish] = useState(false);
  const [fallback, read] = useState(false);
  const [blocked, block] = useState(false);
  const index = Math.max(
    start,
    frames.findLastIndex((f) => f.times[0] <= clock + 0.03),
  );
  const frame = frames[index];
  const portrait = frame.view === "portrait";
  const lastWord = frames.at(-1)!.times.at(-1)!;

  useEffect(() => {
    const a = audio.current!;
    if (paused || ended) return;
    let active = true,
      raf = 0,
      previous = -1,
      lastChange = performance.now();
    const base = lastChange - elapsed.current * 1000;
    function failed() {
      if (active) {
        a.pause();
        read(true);
      }
    }
    function tick() {
      if (!active) return;
      const now = performance.now();
      const t = fallback ? (now - base) / 1000 : a.currentTime;
      if (!fallback && now - lastChange > 6000) {
        failed();
        return;
      }
      if (t !== elapsed.current) lastChange = now;
      elapsed.current = Math.max(offset, t);
      if (Math.abs(t - previous) > 0.035) {
        display(elapsed.current);
        previous = t;
      }
      if (fallback && t >= lastWord + 1) {
        finish(true);
        return;
      }
      raf = requestAnimationFrame(tick);
    }
    if (fallback) tick();
    else {
      if (a.currentTime < offset) a.currentTime = offset;
      void a.play().catch((e) => {
        if (!active || e.name === "AbortError") return;
        if (e.name === "NotAllowedError") {
          block(true);
          pause(true);
        } else failed();
      });
      raf = requestAnimationFrame(tick);
    }
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      a.pause();
    };
  }, [paused, ended, offset, fallback, lastWord, pause]);

  useEffect(() => {
    if (!ended || paused || !auto) return;
    const timer = window.setTimeout(done, 700);
    return () => window.clearTimeout(timer);
  }, [ended, paused, auto, done]);

  function toggle() {
    if (blocked) {
      block(false);
      void audio.current?.play().catch(() => read(true));
    }
    pause(!paused);
  }
  return (
    <main
      className="firstVisit chapterIntro"
      data-board={!portrait || undefined}
    >
      <audio
        ref={audio}
        src={intro.audio}
        preload="auto"
        onPlaying={() => block(false)}
        muted={muted}
        onEnded={() => {
          display(lastWord);
          finish(true);
        }}
      />
      {!embedded && (
        <div className="welcomeTools">
          <button aria-label="Leave lesson" onClick={close}>
            <X />
          </button>
          {!ended && (
            <button
              aria-label={paused ? "Resume lesson" : "Pause lesson"}
              onClick={toggle}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          )}
          <button
            aria-label={muted ? "Enable voice" : "Mute voice"}
            onClick={() => mute(!muted)}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          {!ended && <button onClick={done}>Skip intro</button>}
        </div>
      )}
      <section>
        <div className="exhibit" aria-hidden="true">
          {portrait && (
            <Arrival
              id={id}
              name={name}
              year={intro.year}
              joined={joined}
              progress={joined ? 1 : Math.min(1, clock / 1.8)}
            />
          )}
          <div className="revealPosition" data-focus={frame.view}>
            <OpeningBoard
              fen={intro.fen}
              side={intro.side}
              marks={
                !frame.cues?.length
                  ? noMarks
                  : marksAt(
                      frame.cues,
                      frame.times.findLastIndex((t) => t <= clock + 0.03),
                    )
              }
            />
          </div>
        </div>
        <div className="welcomeCopy">
          <p key={index} aria-live="polite">
            {frame.text.split(/\s+/).map((w, n) => (
              <span
                key={n}
                className={ended || clock + 0.03 >= frame.times[n] ? "lit" : ""}
              >
                {w}{" "}
              </span>
            ))}
          </p>
        </div>
        <div className="welcomeAction">
          {blocked ? (
            <button onClick={toggle}>
              <Play size={16} />
              Continue
            </button>
          ) : ended && !auto ? (
            <button onClick={done}>
              Continue <ArrowRight size={18} />
            </button>
          ) : null}
        </div>
      </section>
    </main>
  );
}
