"use client";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  ChevronLeft,
  X,
  Volume2,
  VolumeX,
  RotateCcw,
  Pause,
  Play,
  ListVideo,
  ListEnd,
} from "lucide-react";
import {
  master,
  marksAt,
  position,
  resolveLine,
  follows,
  type Lesson,
  type Speech,
  type Scene,
} from "@/lib/course/model";
import books from "@/lib/course/replies.json";
import {
  getUnlockedAudioContext,
  closeUnlockedAudioContext,
  warmAudioContextOnFirstGesture,
} from "@/lib/audio-unlock";
import { playBadgeSound, playChessMoveSound, standardMoveSound } from "@/lib/chess-move-sound";
import { MoveBadge } from "./move-badge";
import { Board } from "./board";
import "./course.css";
import {ChapterOpening} from "./chapter-opening";

const autoKey = "yourline.course.autoAdvance";
// One local hold leaves the user's auto-advance preference untouched.
function AutoAdvance({
  paused,
  delay,
  advance,
  stop,
}: {
  paused: boolean;
  delay: number;
  advance: () => void;
  stop: () => void;
}) {
  const remaining = useRef(delay);
  const callback = useRef(advance);
  useEffect(() => {
    callback.current = advance;
  }, [advance]);
  useEffect(() => {
    if (paused) return;
    const deadline = performance.now() + remaining.current;
    const timer = window.setTimeout(() => callback.current(), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, deadline - performance.now());
    };
  }, [paused]);
  return (
    <button
      type="button"
      className="holdScene"
      disabled={paused}
      aria-label="Stay on this scene"
      title="Stay on this scene"
      onClick={stop}
    >
      <Pause aria-hidden size={15} />
    </button>
  );
}

export function Player({
  lesson,
  start = 0,
  startMuted = false,
  opening = "full",
  close,
  report,
}: {
  lesson: Lesson;
  start?: number;
  startMuted?: boolean;
  opening?: "full" | "joined" | "skip";
  close: () => void;
  report?: (index: number) => void;
}) {
  const [introMode, setIntroMode] = useState(!start ? opening : "skip");
  const [index, go] = useState(start),
    [muted, mute] = useState(startMuted),
    [run, restart] = useState(0);
  const playerName = master(lesson.id)?.name ?? "the master";
  const s = lesson.scenes[index],
    end = index === lesson.scenes.length - 1;
  const [menu, show] = useState(false);
  const sceneDialog = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = menuButton.current;
    const dialog = sceneDialog.current;
    if (!menu || !dialog) return;
    dialog.showModal();
    const active = dialog.querySelector<HTMLElement>('[aria-current="true"]');
    active?.focus({ preventScroll: true });
    active?.scrollIntoView({ block: "nearest" });
    return () => {
      dialog.close();
      opener?.focus({ preventScroll: true });
    };
  }, [menu]);
  const [auto, setAuto] = useState(true),
    [paused, pause] = useState(false),
    [hidden, hide] = useState(false);
  const effects = useRef<AudioContext | null>(null);
  useEffect(() => {
    try {
      setAuto(localStorage.getItem(autoKey) !== "off");
    } catch {}
    const visibility = () => hide(document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    const stop = warmAudioContextOnFirstGesture(effects);
    return () => {
      stop();
      closeUnlockedAudioContext(effects);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  function toggleAuto() {
    setAuto(!auto);
    try {
      localStorage.setItem(autoKey, auto ? "off" : "on");
    } catch {}
  }
  function next() {
    pause(false);
    report?.(index);
    if (end) close();
    else go(index + 1);
  }
  if (introMode !== "skip" && lesson.intro) return (
    <ChapterOpening
      intro={lesson.intro} id={lesson.id} name={playerName}
      joined={introMode === "joined"} muted={muted} mute={mute}
      paused={menu || paused || hidden} pause={pause} auto={auto} close={close}
      done={() => {pause(false); setIntroMode("skip");}}
    />
  );
  return (
    <div className="course">
      <header>
        <button aria-label="Leave lesson" onClick={close}>
          <X />
        </button>
        <button
          disabled={!index && !lesson.intro}
          aria-label={!index && lesson.intro ? "Replay introduction" : "Previous scene"}
          title={!index && lesson.intro ? "Replay introduction" : "Previous scene"}
          onClick={() => {
            pause(false);
            if (index === 0) setIntroMode("full");
            else go(index - 1);
          }}
        >
          <ChevronLeft />
        </button>
        <button
          ref={menuButton}
          aria-haspopup="dialog"
          className="courseIndex"
          title="Scenes and sources"
          aria-expanded={menu}
          onClick={() => show(!menu)}
        >
          <span className="fullName">{playerName}</span>
          <span className="shortName">{playerName.split(" ").at(-1)}</span>
          <small>
            {index + 1} / {lesson.scenes.length}
          </small>
        </button>
        <button
          aria-label={paused ? "Resume lesson" : "Pause lesson"}
          title={paused ? "Resume lesson" : "Pause lesson"}
          onClick={() => pause(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <button
          aria-label="Auto-advance"
          aria-pressed={auto}
          className="advanceToggle"
          title={auto ? "Auto-advance on" : "Auto-advance off"}
          onClick={toggleAuto}
        >
          {auto ? <ListVideo /> : <ListEnd />}
        </button>
        <button
          title={muted ? "Enable lesson audio" : "Mute lesson audio"}
          aria-label={muted ? "Enable voice" : "Mute voice"}
          onClick={() => mute(!muted)}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
      </header>
      <progress value={index + 1} max={lesson.scenes.length} />
      {menu && (
        <dialog
          ref={sceneDialog}
          className="chapters"
          aria-label="Scenes and sources"
          onCancel={() => show(false)}
          onClick={event => {
            if (event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right ||
                event.clientY < rect.top || event.clientY > rect.bottom) show(false);
          }}
        >
          <button type="button" className="closeScenes" aria-label="Close scenes" onClick={() => show(false)}>
            <X size={18} />
          </button>
          <h2>{lesson.title}</h2>
          {lesson.scenes.map((step, n) => (
            <button
              key={n}
              aria-current={n === index}
              onClick={() => {
                pause(false);
                go(n);
                show(false);
              }}
            >
              {n + 1}. {step.label}
            </button>
          ))}
          <button
            onClick={() => {
              pause(false);
              restart(run + 1);
              show(false);
            }}
          >
            <RotateCcw size={15} />
            Restart scene
          </button>
          <p>{lesson.sources}</p>
        </dialog>
      )}
      <Step
        key={index + "-" + run}
        s={s}
        name={master(lesson.id)?.name.split(" ").at(-1) ?? "the master"}
        muted={muted}
        auto={auto}
        effects={effects}
        resume={() => pause(false)}
        hold={menu || paused || hidden}
        next={next}
        end={end}
      />
    </div>
  );
}

function Step({
  s,
  name,
  muted,
  hold,
  auto,
  effects,
  resume,
  next,
  end,
}: {
  s: Scene;
  name: string;
  muted: boolean;
  hold: boolean;
  auto: boolean;
  effects: React.RefObject<AudioContext | null>;
  resume: () => void;
  next: () => void;
  end: boolean;
}) {
  const [line, play] = useState<string[]>([]),
    [phase, set] = useState<"main" | "compare" | "other" | "match" | "branch">(
      "main",
    );
  const [spoken, finish] = useState(false),
    [word, point] = useState(-1),
    [blocked, block] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const failedAudio = useRef<HTMLAudioElement | null>(null);
  const result = resolveLine(s, line),
    branch = result.kind === "branch" ? result.branch : null;
  const speech: Speech =
    phase === "match"
      ? {
          text: s.success || "You found the line.",
          audio: s.successAudio || "",
          times: [],
          cues: [],
        }
      : phase === "branch" && branch
        ? branch
        : s;
  const speaking =
    (phase === "main" || phase === "branch" || phase === "match") &&
    !(s.mode === "play" && phase === "main" && line.length);
  const voice = speaking && speech.audio;
  const locked = hold;
  const demo = phase === "compare" || (phase === "main" && s.mode === "show");
  const asking = s.mode === "play" && phase === "main";
  const done = demo && line.length === s.line.length;
  const board = useMemo(() => position(s.fen, line), [s.fen, line]),
    last = board.history({ verbose: true }).at(-1);
  const words = speech.text.trim().split(/\s+/);
  // A blank line introduces a new caption. Keep absolute word indices for board cues.
  let firstWord = 0;
  let afterWord = words.length;
  if (voice && !blocked && !muted && speech.text.includes("\n\n")) {
    const current = spoken ? words.length - 1 : Math.max(0, word);
    for (const part of speech.text.trim().split(/\n\s*\n/)) {
      afterWord = firstWord + part.trim().split(/\s+/).length;
      if (current < afterWord) break;
      firstWord = afterWord;
    }
  }
  const marks = speaking
    ? marksAt(speech.cues, spoken ? words.length : Math.max(word, 0))
    : [];
  const reply = result.kind === "reply" ? result.move : undefined;
  useEffect(() => {
    if (!speaking || locked || (voice && !blocked) || word >= words.length - 1)
      return;
    const id = setTimeout(() => point((w) => w + 1), 330);
    return () => clearTimeout(id);
  }, [speaking, locked, voice, blocked, word, words.length]);
  function choose(san: string) {
    const updated = [...line, san],
      r = resolveLine(s, updated);
    play(updated);
    if (r.kind === "match") {
      set("match");
      point(-1);
      finish(false);
      block(false);
    }
    if (r.kind === "branch") {
      set("branch");
      point(-1);
      finish(false);
      block(false);
    }
    if (r.kind === "other") {
      const book =
        s.replyBook &&
        (books[s.replyBook] as Record<string, string> | undefined);
      const reply = book?.[updated.join(" ")];
      const ch = position(s.fen, updated);
      if (
        ch.isGameOver() ||
        updated.length >= s.line.length ||
        (updated.length % 2 && (!reply || !ch.moves().includes(reply)))
      )
        set("other");
    }
  }
  const [held, setHeld] = useState(false);
  // Switching auto-advance back on should also release a previous local hold.
  if (!auto && held) setHeld(false);
  const reaction = phase === "branch" || phase === "other" || phase === "match";
  const returnsToGame = phase === "branch" || phase === "other";
  const eligible = reaction || done || s.mode === "talk";
  const read =
    phase === "other" ||
    phase === "compare" ||
    (voice && !blocked ? spoken : word >= words.length - 1);
  // A question in narration invites reflection. Only a playable board waits for input.
  const reflect = speaking && /[?？]$/.test(speech.text.trim());
  const advancing =
    !asking && eligible && read && auto && !held && (!end || returnsToGame);
  function proceed() {
    setHeld(false);
    resume();
    if (!returnsToGame) {
      next();
      return;
    }
    play([]);
    set("compare");
    point(-1);
    finish(false);
    block(false);
  }
  const previousLine = useRef(line);
  useEffect(() => {
    const previous = previousLine.current;
    previousLine.current = line;
    if (
      muted ||
      locked ||
      !last ||
      line.length <= previous.length ||
      (!demo && line.length % 2)
    )
      return;
    const ctx = getUnlockedAudioContext(effects);
    if (ctx)
      playChessMoveSound(ctx, standardMoveSound(last.san));
  }, [line, last, muted, locked, demo, effects]);
  const onMove = useRef(choose);
  useEffect(() => {
    onMove.current = choose;
  });
  useEffect(() => {
    if (locked) return;
    if (demo && !done) {
      const id = setTimeout(() => play([...line, s.line[line.length]]), s.pace);
      return () => clearTimeout(id);
    }
    if (asking && line.length % 2) {
      const book =
        s.replyBook &&
        (books[s.replyBook] as Record<string, string> | undefined);
      const move = reply ?? book?.[line.join(" ")];
      if (move) {
        const id = setTimeout(() => onMove.current(move), 1650);
        return () => clearTimeout(id);
      }
    }
  }, [line, s, locked, demo, done, asking, reply]);
  useEffect(() => {
    const a = audio.current;
    if (!a || !voice || spoken || a === failedAudio.current) return;
    let active = true;
    if (locked) return;
    let watchdog: number | undefined;
    function giveUp() {
      if (!active || !a) return;
      active = false;
      failedAudio.current = a;
      remove();
      a.pause();
      block(true);
    }
    function watch() {
      window.clearTimeout(watchdog);
      watchdog = window.setTimeout(giveUp, 6000);
    }
    function playing() {
      window.clearTimeout(watchdog);
    }
    function attempt() {
      if (!active || !a) return;
      removeGesture();
      watch();
      void a.play().then(() => {
        if (active) block(false);
      }).catch(error => {
        if (!active) return;
        if (error?.name !== "NotAllowedError") return giveUp();
        playing();
        block(true);
        window.addEventListener("pointerup", attempt);
        window.addEventListener("keydown", attempt);
      });
    }
    function removeGesture() {
      window.removeEventListener("pointerup", attempt);
      window.removeEventListener("keydown", attempt);
    }
    function remove() {
      playing();
      removeGesture();
      a?.removeEventListener("playing", playing);
      a?.removeEventListener("waiting", watch);
      a?.removeEventListener("error", giveUp);
    }
    // A media request can stall without ever firing error or resolving play().
    a.addEventListener("playing", playing);
    a.addEventListener("waiting", watch);
    a.addEventListener("error", giveUp);
    attempt();
    return () => {
      remove();
      active = false;
      a.pause();
    };
  }, [voice, locked, spoken, phase]);
  const canPlay = asking && line.length % 2 === 0 && !locked;
  const caption =
    phase === "other"
      ? s.variation
        ? "Let’s look at another way."
        : "You chose a different line from " + name + "."
      : phase === "compare"
        ? s.variation
          ? "Let’s see the alternative."
          : "Here’s how " + name + " played it."
        : asking && line.length && canPlay
          ? "Continue your line."
          : "";
  const alternate =
    s.variation ||
    (s.mode === "play" && phase !== "compare" && line.length > 0);
  const userMove = line.length % 2 === 1 ? last : undefined;
  const before = userMove?.before ?? board.fen();
  return (
    <div className="courseStage">
      <Board
        cueTurn
        side={s.side}
        dim={alternate}
        fen={board.fen()}
        last={last && last.from + last.to}
        marks={marks}
        onMove={canPlay ? choose : undefined}
      >
        {s.mode === "play" && phase !== "compare" && (asking || userMove) && (
          <MoveBadge
            onBadge={(kind) => {
              if (muted || locked) return;
              const ctx = getUnlockedAudioContext(effects);
              if (!ctx) return;
              if (kind) playBadgeSound(ctx, kind);
              else if (userMove) playChessMoveSound(ctx, standardMoveSound(userMove.san));
            }}
            key={before}
            before={before}
            played={userMove}
            side={s.side}
            matched={!!userMove && !s.variation && follows(s.line, line)}
          />
        )}
      </Board>
      <div className="coach">
        {voice && (
          <audio
            key={phase}
            muted={muted}
            ref={audio}
            src={voice}
            onTimeUpdate={(e) => {
              const a = e.currentTarget;
              if (failedAudio.current === a) return;
              point(
                speech.times.length
                  ? speech.times.filter((t) => t <= a.currentTime).length - 1
                  : Math.floor(
                      (words.length * a.currentTime) / (a.duration || 1),
                    ),
              );
            }}
            onEnded={() => finish(true)}
            onError={() => block(true)}
          />
        )}
        <p aria-live="polite">
          {caption ||
            (speaking &&
              words.map((w, n) => n >= firstWord && n < afterWord && (
                <span
                  key={n}
                  className={
                    voice && !muted && !spoken && !blocked && n > word
                      ? "unread"
                      : ""
                  }
                >
                  {w}{" "}
                </span>
              )))}
        </p>
        {asking && !locked && (
          <div className={canPlay && !line.length ? "movePrompt" : "sr-only"}>
            <span role="status">{canPlay ? "Your line" : "Opponent’s reply"}</span>
            {canPlay && !line.length && <span>Move a piece</span>}
          </div>
        )}
        {eligible && (
          <div
            className="courseActions"
            data-flow={advancing && !reflect ? "next" : undefined}
            data-paused={locked || undefined}
          >
            <button className="go" onClick={proceed}>
              {end && !returnsToGame ? "Finish lesson" : "Continue"}{" "}
              <span aria-hidden>→</span>
            </button>
            {advancing && (
              <AutoAdvance
                delay={reflect ? 5500 : 3000}
                paused={locked}
                advance={proceed}
                stop={() => setHeld(true)}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
