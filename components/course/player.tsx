"use client";
import { useLayoutEffect, useState, useEffect, useRef, useMemo } from "react";
import {
  ChevronDown,
  ChevronLeft,
  X,
  Volume2,
  VolumeX,
  RotateCcw,
  Pause,
  Play,
  ChevronRight,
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
import {
  preloadBoardSounds,
  playBadgeSound,
  playChessMoveSound,
  standardMoveSound,
} from "@/lib/chess-move-sound";
import { Remember } from "./remember";
import { LessonReview } from "./lesson-review";
import { MoveBadge } from "./move-badge";
import { Board } from "./board";
import "./course.css";
import { ChapterOpening } from "./chapter-opening";

const noMoves: string[] = [];
const autoKey = "yourline.course.autoAdvance";
function AutoAdvance({
  paused,
  delay,
  advance,
}: {
  paused: boolean;
  delay: number;
  advance: () => void;
}) {
  const remaining = useRef(delay);
  const callback = useRef(advance);
  useEffect(() => {
    callback.current = advance;
  }, [advance]);
  useEffect(() => {
    if (paused) return;
    const deadline = performance.now() + remaining.current;
    const timer = window.setTimeout(
      () => callback.current(),
      remaining.current,
    );
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, deadline - performance.now());
    };
  }, [paused]);
  return null;
}

export function Player({
  lesson,
  start = 0,
  startMuted = false,
  opening = "full",
  close,
  report, practice,
}: {
  lesson: Lesson;
  start?: number;
  startMuted?: boolean;
  opening?: "full" | "joined" | "skip";
  close: () => void;
  practice?: (muted: boolean) => void;
  report?: (index: number) => void;
}) {
  const [introMode, setIntroMode] = useState(!start ? opening : "skip");
  const [index, go] = useState(start),
    [muted, mute] = useState(startMuted),
    [run, restart] = useState(0);
  const playerName = master(lesson.id)?.name ?? "the master";
  const [attempts, save] = useState<Record<number, string[]>>({});
  const [review, reviewing] = useState(false);
  const scene = lesson.scenes[index];
  const previous = lesson.scenes
    .slice(0, index)
    .findLastIndex((item) => item.mode === "play");
  const prior = attempts[previous];
  const s =
      scene.familiar &&
      prior &&
      prior.length >= scene.familiar.prefix.length &&
      follows(prior, scene.familiar.prefix)
        ? { ...scene, ...scene.familiar }
        : scene,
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
    void preloadBoardSounds();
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
  const [answered, setAnswered] = useState<number>();
  function next() {
    pause(false);
    report?.(index);
    if (end) close();
    else {
      const replay = lesson.scenes[index + 1];
      const skipReplay = replay?.skipOnMatch && s.mode === "play" &&
        replay.mode === "show" && replay.fen === s.fen &&
        replay.section === s.section && index + 2 < lesson.scenes.length &&
        replay.line.length === 1 && s.line[0] === replay.line[0] &&
        attempts[index]?.[0] === replay.line[0];
      const target = index + (skipReplay ? 2 : 1);
      const upcoming = lesson.scenes[target];
      if (upcoming.mode === "play" || upcoming.section !== s.section) setAnswered(undefined);
      go(target);
    }
  }
  const trail = useRef<CaptionTrail>({ history: [] });
  if (review)
    return <LessonReview lesson={lesson} attempts={attempts} close={close} />;
  const grouped = !!s.section;
  const chapters = lesson.scenes.flatMap((step, i, all) =>
    !step.section || step.section !== all[i - 1]?.section ? [i] : []);
  const chapter = chapters.findLastIndex(i => i <= index);
  const introducing = !!lesson.intro && introMode !== "skip";
  const retry = grouped && answered !== undefined && answered >= chapters[chapter] && answered <= index;
  const within = grouped && index > chapters[chapter];
  const backLabel = retry ? "Try another move" : within ? "Previous step"
    : !introducing && !chapter && lesson.intro ? "Replay introduction"
    : grouped ? "Previous chapter" : "Previous scene";
  function back() {
    pause(false);
    setAnswered(undefined);
    if (retry || within) {
      // Only revisit scenes that were shown. A matching answer can skip a replay.
      const history = trail.current.history;
      const target = retry ? answered : history.findLast(item => item.scene < index)?.scene ?? index - 1;
      trail.current.history = history.filter(item => item.scene < target);
      trail.current.identity = undefined;
      restart(r => r + 1);
      go(target);
    } else if (chapter === 0) {
      trail.current = { history: [] };
      go(0);
      setIntroMode("full");
    } else go(chapters[chapter - 1]);
  }
  return (
    <div className="course">
      <header className="courseNav"><div className="navStart">
        <button aria-label="Leave lesson" onClick={close}>
          <X />
        </button>
        <button
          hidden={grouped&&!retry&&!within} disabled={introducing || (!retry && !within && !chapter && !lesson.intro)}
          aria-label={grouped && !retry&&!within ? "Previous step" : backLabel}
          title={backLabel}
          onClick={back}
        >
          {retry ? <RotateCcw /> : <ChevronLeft />}
        </button>
        </div>
        <nav aria-label="Lesson navigation">
        {grouped && <button aria-label={!chapter && lesson.intro && !introducing ? "Replay introduction" : "Previous chapter"} disabled={introducing||(!chapter&&!lesson.intro)} onClick={()=>{
          pause(false);setAnswered(undefined);trail.current={history:[]};
          if(!chapter){go(0);setIntroMode("full")}else go(chapters[chapter-1]);
        }}><ChevronLeft/></button>}
        <button
          ref={menuButton}
          aria-haspopup="dialog"
          className={grouped ? "courseIndex compactIndex" : "courseIndex"}
          title={grouped ? "Chapters and sources" : "Scenes and sources"}
          aria-expanded={menu}
          onClick={() => show(!menu)}
        >
          <span className="fullName">{playerName}</span>
          <span className="shortName">{playerName.split(" ").at(-1)}</span>
          <small>
            {s.section
              ? <><span>{introducing ? "Introduction" : s.section}</span> <b>{introducing?0:chapter+1} / {chapters.length}</b></>
              : (introducing ? 0 : index + 1) + " / " + lesson.scenes.length}
          </small>
          {grouped && <ChevronDown />}
        </button>
        <button
          aria-label={introducing ? "Skip intro" : practice && chapter === chapters.length-1 ? "Open practice" : grouped ? "Next chapter" : "Next scene"}
          title={introducing ? "Skip intro" : practice && chapter === chapters.length-1 ? "Open practice" : grouped ? "Next chapter" : "Next scene"}
          disabled={!introducing && chapter === chapters.length - 1 && !practice}
          onClick={() => {
            pause(false);
            setAnswered(undefined);
            if (introducing) setIntroMode("skip");
            else if(chapter===chapters.length-1)practice?.(muted);
            else go(chapters[chapter + 1]);
          }}
        >
          <ChevronRight />
        </button>
        </nav>
        <div className="navEnd">
        <button
          aria-label={paused ? "Resume lesson" : "Pause lesson"}
          title={paused ? "Resume lesson" : "Pause lesson"}
          onClick={() => pause(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        {!grouped && <button
          aria-label="Auto-advance"
          aria-pressed={auto}
          className="advanceToggle"
          title={auto ? "Auto-advance on" : "Auto-advance off"}
          onClick={toggleAuto}
        >
          Auto <span aria-hidden="true" />
        </button>}
        <button
          title={muted ? "Enable lesson audio" : "Mute lesson audio"}
          aria-label={muted ? "Enable voice" : "Mute voice"}
          onClick={() => mute(!muted)}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        </div>
      </header>
      <progress
        aria-label="Lesson progress"
        value={introducing ? 0 : chapter + 1}
        max={chapters.length}
      />
      {menu && (
        <dialog
          ref={sceneDialog}
          className="chapters"
          aria-label={grouped ? "Chapters and sources" : "Scenes and sources"}
          onCancel={() => show(false)}
          onClick={(event) => {
            if (event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < rect.left ||
              event.clientX > rect.right ||
              event.clientY < rect.top ||
              event.clientY > rect.bottom
            )
              show(false);
          }}
        >
          <button
            type="button"
            className="closeScenes"
            aria-label="Close scenes"
            onClick={() => show(false)}
          >
            <X size={18} />
          </button>
          <h2>{lesson.title}</h2>
          {lesson.intro && (
            <button
              aria-current={introducing}
              onClick={() => {
                pause(false);
                setAnswered(undefined);
                trail.current = { history: [] };
                go(0);
                setIntroMode("full");
                restart(run + 1);
                show(false);
              }}
            >
              0. Introduction
            </button>
          )}
          {chapters.map((n, i) => (
            <button
              key={n}
              aria-current={!introducing && i === chapter}
              onClick={() => {
                pause(false);
                setIntroMode("skip");
                setAnswered(undefined);
                trail.current = { history: [] };
                go(n);
                restart(run + 1);
                show(false);
              }}
            >
              {i + 1}. {lesson.scenes[n].section ?? lesson.scenes[n].label}
            </button>
          ))}
          <button
            onClick={() => {
              pause(false);
              trail.current = { history: [] };
              setAnswered(undefined);
              if (grouped) go(chapters[chapter]);
              restart(run + 1);
              show(false);
            }}
          >
            <RotateCcw size={15} />
            {grouped ? "Restart chapter" : "Restart scene"}
          </button>
          {practice && <button className="jumpPractice" onClick={()=>practice(muted)}>Practice · 3 positions <ChevronRight size={15}/></button>}
          <p>{lesson.sources}</p>
        </dialog>
      )}
      {introducing && lesson.intro ? (
        <ChapterOpening
          embedded
          key={run}
          intro={lesson.intro}
          id={lesson.id}
          name={playerName}
          joined={introMode === "joined"}
          muted={muted}
          mute={mute}
          paused={menu || paused || hidden}
          pause={pause}
          auto={grouped || auto}
          close={close}
          done={() => {
            pause(false);
            setIntroMode("skip");
          }}
        />
      ) : (
        <Step
          key={index + "-" + run}
          s={s}
          following={lesson.scenes[index + 1]}
          trail={trail}
          courseId={lesson.id}
          sceneKey={index}
          startWithChoice={!!(
            previous === index - 1 &&
            prior?.length === 1 &&
            lesson.scenes[previous]?.historicalChoice &&
            s.mode === "show" &&
            s.fen === lesson.scenes[previous].fen &&
            prior[0] === s.line[0]
          )}
          remember={(line) => {
            setAnswered(index);
            save((old) => ({ ...old, [index]: line }));
          }}
          practice={end && practice ? () => { report?.(index); practice(muted); } : undefined}
          analyze={
            end && lesson.scenes.some((x) => x.mode === "play")
              ? () => {
                  report?.(index);
                  reviewing(true);
                }
              : undefined
          }
          name={master(lesson.id)?.name.split(" ").at(-1) ?? "the master"}
          muted={muted}
          auto={grouped || auto}
          effects={effects}
          stopReading={() => pause(true)}
          resume={() => pause(false)}
          hold={menu || paused || hidden}
          next={next}
          end={end}
        />
      )}
    </div>
  );
}

function Step({
  following, trail, sceneKey, stopReading, courseId,
  startWithChoice,
  remember,
  analyze, practice,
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
  stopReading: () => void;
  following?: Scene;
  trail: React.RefObject<CaptionTrail>;
  courseId: string;
  sceneKey: number;
  startWithChoice: boolean;
  remember: (line: string[]) => void;
  practice?: () => void;
  analyze?: () => void;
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
  const [line, play] = useState<string[]>(() => startWithChoice ? s.line.slice(0, 1) : []),
    [phase, set] = useState<
      "main" | "compare" | "other" | "match" | "branch" | "inspect" | "refute"
    >("main");
  const [answer, selectAnswer] = useState<number>();
  const feedback = answer === undefined ? undefined : s.answers?.[answer];
  const [spoken, finish] = useState(false),
    [word, point] = useState(-1),
    [blocked, block] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const failedAudio = useRef<HTMLAudioElement | null>(null);
  const result = resolveLine(s, line),
    branch = result.kind === "branch" ? result.branch : null;
  const [refutation, explain] = useState<{ start: number; line: string[] }>({
    start: 0,
    line: [],
  });
  const [overlap, shared] = useState(0);
  const partial = s.partial?.[overlap - 1];
  const showingMistake = phase === "refute" && line.length === refutation.start;
  const reactionSpeech =
    phase === "refute"
      ? s.reactions?.blunder
      : phase === "compare" || phase === "other"
        ? (partial ?? s.reactions?.[phase])
        : undefined;
  const speech: Speech =
    feedback ??
    reactionSpeech ??
    (phase === "match"
      ? {
          text: s.success || "You found the line.",
          audio: s.successAudio || "",
          times: [],
          cues: [],
        }
      : phase === "branch" && branch
        ? branch
        : s);
  const speaking =
    (!!reactionSpeech ||
      phase === "main" ||
      phase === "branch" ||
      phase === "match") &&
    !(s.mode === "play" && phase === "main" && line.length);
  const voice = speaking && speech.audio;
  const locked = hold;
  const demonstration =
    phase === "refute"
      ? refutation.line
      : phase === "compare" && s.narratedReplay
        ? noMoves
        : s.line;
  const demo =
    phase === "refute" ||
    phase === "compare" ||
    (phase === "main" && s.mode === "show");
  const asking = s.mode === "play" && phase === "main";
  const done = demo && line.length === demonstration.length;
  const board = useMemo(() => position(s.fen, line), [s.fen, line]),
    last = board.history({ verbose: true }).at(-1);
  const words = speech.text.trim().split(/\s+/);
  // A blank line introduces a new caption. Keep absolute word indices for board cues.
  let firstWord = 0;
  let afterWord = words.length;
  const paragraphs = speech.text.trim().split(/\n\s*\n/);
  let paragraph = 0;
  if ((voice || s.section) && paragraphs.length > 1) {
    const current = spoken ? words.length - 1 : Math.max(0, word);
    for (const part of paragraphs) {
      afterWord = firstWord + part.trim().split(/\s+/).length;
      if (current < afterWord) break;
      firstWord = afterWord;
      paragraph++;
    }
  }
  const marks =
    phase === "refute" && !showingMistake && last
      ? [{ orig: last.from, dest: last.to, brush: "red" as const }]
      : speaking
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
    remember(updated);
    const diverged = updated.findIndex((m, i) => s.line[i] !== m);
    shared(diverged < 0 ? 0 : Math.ceil(diverged / 2));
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
      ) {
        set(
          !s.historicalChoice && s.reactions && updated.length % 2 && !ch.isGameOver()
            ? "inspect"
            : "other",
        );
        point(-1);
        finish(false);
        block(false);
      }
    }
  }
  const reaction = phase === "branch" || phase === "other" || phase === "match";
  const returnsToGame =
    phase === "branch" || phase === "other" || phase === "refute";
  const waitingForAnswer = !!s.answers && !feedback;
  const eligible = !waitingForAnswer && (reaction || done || s.mode === "talk");
  const read =
    !speaking || (voice && !blocked ? spoken : word >= words.length - 1);
  const advancing =
    !asking && eligible && read && (auto || !!s.section) && (!end || returnsToGame);
  const leavesScene = !returnsToGame ||
    (s.narratedReplay && (phase === "other" || s.historicalChoice || s.variation));
  const chapterEnd = !!s.section && leavesScene && following?.section !== s.section;
  const showActions = Boolean(eligible && (!s.section || (chapterEnd && read)));
  const flowing = !!s.section && !chapterEnd;
  function proceed() {
    resume();
    if (leavesScene) {
      next();
      return;
    }

    play([]);
    set("compare");
    point(-1);
    finish(false);
    block(false);
  }
  useEffect(() => {
    if (locked || phase !== "inspect") return;
    const id = setTimeout(() => set("other"), 2000);
    return () => clearTimeout(id);
  }, [phase, locked]);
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
    if (ctx) playChessMoveSound(ctx, standardMoveSound(last.san));
  }, [line, last, muted, locked, demo, effects]);
  const onMove = useRef(choose);
  useEffect(() => {
    onMove.current = choose;
  });
  const cue = phase === "main" ? s.moveWords?.[line.length] : undefined;
  const due = cue === undefined ? undefined : spoken || word >= cue;
  useEffect(() => {
    if (locked || due === false) return;
    if (demo && !done) {
      const id = setTimeout(
        () => play([...line, demonstration[line.length]]),
        due ? 0 : phase === "refute" ? 2300 : s.pace,
      );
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
  }, [line, s, locked, demo, done, asking, reply, due, demonstration, phase]);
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
    let lastTime = a.currentTime;
    function checkProgress() {
      if (!active || !a) return;
      if (a.ended) {
        finish(true);
        return;
      }
      if (!a.paused && a.currentTime !== lastTime) {
        lastTime = a.currentTime;
        watch();
      }
    }
    function attempt() {
      if (!active || !a) return;
      removeGesture();
      watch();
      void a
        .play()
        .then(() => {
          if (active) block(false);
        })
        .catch((error) => {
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
      a?.removeEventListener("timeupdate", checkProgress);
      a?.removeEventListener("playing", watch);
      a?.removeEventListener("waiting", watch);
      a?.removeEventListener("error", giveUp);
    }
    // A media request can stall without ever firing error or resolving play().
    a.addEventListener("timeupdate", checkProgress);
    a.addEventListener("playing", watch);
    a.addEventListener("waiting", watch);
    a.addEventListener("error", giveUp);
    attempt();
    return () => {
      remove();
      active = false;
      a.pause();
    };
  }, [voice, locked, spoken, phase]);
  // Keep the board playable, but let the coach finish setting up the question
  // before cueing the student. Never hide the prompt if audio cannot start.
  const promptReady = !s.section || !voice || muted || blocked || spoken ||
    afterWord === words.length;
  const canPlay = asking && line.length % 2 === 0 && !locked;
  const caption = reactionSpeech
    ? ""
    : phase === "other"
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
    (s.variation && line.length >= (s.variationAfter ?? 0)) ||
    (s.mode === "play" && phase !== "compare" && line.length > 0);
  const userMove = line.length % 2 === 1 ? last : undefined;
  const before = userMove?.before ?? board.fen();
  return (
    <div className="courseStage">
      <Board
        cueTurn={promptReady}
        side={s.side}
        dim={alternate}
        fen={board.fen()}
        last={last && last.from + last.to}
        marks={marks}
        onMove={
          canPlay
            ? (san) => {
                const ctx = !muted && getUnlockedAudioContext(effects);
                if (ctx) playChessMoveSound(ctx, standardMoveSound(san));
                choose(san);
              }
            : undefined
        }
      >
        {s.mode === "play" &&
          !s.historicalChoice &&
          phase !== "compare" &&
          (phase !== "refute" || showingMistake) &&
          (asking || userMove) && (
            <MoveBadge
              onBlunder={
                s.reactions &&
                result.kind === "other" &&
                (asking || phase === "inspect")
                  ? (moves) => {
                      explain({
                        start: line.length,
                        line: [...line, ...moves],
                      });
                      set("refute");
                      point(-1);
                      finish(false);
                      block(false);
                    }
                  : undefined
              }
              onBadge={(kind) => {
                if (muted || locked) return;
                const ctx = getUnlockedAudioContext(effects);
                if (!ctx) return;
                playBadgeSound(ctx, kind);
              }}
              key={before}
              before={before}
              played={userMove}
              side={s.side}
              matched={!!userMove && !s.variation && follows(s.line, line)}
            />
          )}
        {courseId === "philidor" && chapterEnd && s.mode !== "play" && (
          <Remember clip={s.audio} visible={showActions}
            paused={locked} muted={muted} effects={effects} />
        )}
      </Board>
      <div className={s.section ? "coach chapterCoach" : "coach"}>
        {voice && (
          <audio
            key={phase + (answer ?? "")}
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
        {s.section ? (
          <ChapterText
            scene={sceneKey}
            key={s.section}
            stopReading={stopReading}
            paused={locked}
            section={s.section}
            trail={trail}
            identity={sceneKey + "-" + phase + "-" + answer + "-" + paragraph}
            text={caption || (speaking ? paragraphs[paragraph] : asking ? "Your line" : "")}
            preview={!caption && speaking ? paragraphs[paragraph + 1] ??
              (s.mode !== "play" && !waitingForAnswer && !chapterEnd &&
                !paragraphs[paragraph]?.endsWith("?") ? following?.text.split(/\n\s*\n/)[0] : "") : ""}
            lit={voice && !muted && !spoken && !blocked && !caption ? word - firstWord : Infinity}
          />
        ) : <div className="captionRail" key={phase + ":" + answer}>
          <div className="captionTurn" key={firstWord}>
            {paragraph > 0 && (
              <div aria-hidden="true" className="departingCaption"
                data-copy={paragraphs[paragraph - 1]} />
            )}
            <p aria-live="polite">
              {caption ||
                (speaking &&
                  words.map(
                    (w, n) =>
                      n >= firstWord &&
                      n < afterWord && (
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
                      ),
                  ))}
            </p>
          </div>
          {voice && speaking && !caption && paragraphs.length > 1 && (
            <div className="captionQueue" aria-hidden="true" key={"preview-" + paragraph}>
              {paragraphs[paragraph + 1]}
            </div>
          )}
        </div>}
        {waitingForAnswer && read && (done || s.mode === "talk") && (
          <div className="lessonAnswers" role="group" aria-label="Choose an answer">
            {s.answers?.map((choice, i) => (
              <button key={i} disabled={locked} onClick={() => {
                point(-1);
                finish(false);
                block(false);
                selectAnswer(i);
              }}>
                {choice.label}
              </button>
            ))}
          </div>
        )}
        {asking && !locked && (
          <div className={canPlay && promptReady && (s.section || !line.length) ? "movePrompt" : "sr-only"}>
            <span role="status">
              {canPlay ? "Your line" : "Opponent’s reply"}
            </span>
            {canPlay && s.section ? <span>Move as {s.side === "white" ? "White" : "Black"}</span> : canPlay && !line.length && <span>Move a piece</span>}
          </div>
        )}
        {flowing && advancing && (
          <AutoAdvance delay={reaction || feedback ? 1200 : 650} paused={locked} advance={proceed} />
        )}
        {showActions && (
          <div
            className="courseActions"
            data-flow={advancing && !s.section ? "next" : undefined}
            data-paused={locked || undefined}
          >
            {practice && read && !returnsToGame ? <>
              <Invitation muted={muted} paused={locked}/>
              <button className="go" onClick={practice}>Think like Philidor →</button>
              <button onClick={proceed}>Back to path</button>
            </> : <button className="go" onClick={proceed}>
              {end && !returnsToGame ? "Finish lesson"
                : chapterEnd
                  ? "Continue to next chapter" : "Continue"} <span aria-hidden>→</span>
            </button>}
            {analyze && !returnsToGame && read && (
              <button className="reviewLink" onClick={analyze}>
                Analyze positions
              </button>
            )}
            {advancing && !s.section && (
              <AutoAdvance delay={2000} paused={locked} advance={proceed} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Step remounts for a new board. Keep the last spoken paragraph across that
// boundary so the outgoing and incoming words travel the same distance.
type CaptionTrail = { section?: string; identity?: string; history: { scene: number; text: string }[] };

function ChapterText({ scene, section, identity, trail, text, lit, preview, stopReading, paused }: {
  stopReading: () => void;
  paused: boolean;
  section: string;
  scene: number;
  identity: string;
  trail: React.RefObject<CaptionTrail>;
  text: string;
  lit: number;
  preview: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const rail = track.current!;
    const prior = previous.current!;
    const current = active.current!;
    const memory = trail.current;
    if (memory.section !== section) {
      memory.section = section;
      memory.history = [];
      memory.identity = undefined;
    }
    if (!text) return;
    if (memory.identity !== identity || memory.history.at(-1)?.text !== text) {
      memory.history.push({ scene, text });
      memory.identity = identity;
    }
    prior.replaceChildren(...memory.history.slice(0,-1).map(copy => {
      const p = document.createElement("p");
      p.textContent = copy.text;
      return p;
    }));
    const viewport = rail.parentElement!;
    const last = prior.lastElementChild as HTMLElement | null;
    const layout = () => {
      const height = viewport.clientHeight;
      const center = (node: HTMLElement) => (height - node.offsetHeight) / 2 - node.offsetTop;
      viewport.scrollTop = -center(current);
      return last ? center(last) - center(current) : 0;
    };
    const from = layout();
    const observer = new ResizeObserver(layout);
    observer.observe(rail.parentElement!);
    observer.observe(current);
    if (last && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const timing = { duration: 860, easing: "cubic-bezier(.33,0,.2,1)" };
      rail.animate([{ transform: "translateY(" + from + "px)" },
        { transform: "translateY(0)" }], timing);
      last.animate([{ opacity: 1 }, { opacity: .35 }], timing);
      current.animate([{ opacity: .42 }, { opacity: 1 }], timing);
    }
    return () => {
      observer.disconnect();
      rail.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    };
  }, [scene, identity, section, text, trail]);
  useLayoutEffect(() => {
    const rail = track.current!;
    const viewport = rail.parentElement!;
    const p = active.current!;
    if (paused) {
      rail.getAnimations({subtree:true}).forEach(a => a.cancel());
    } else {
      viewport.scrollTop = p.offsetTop - (viewport.clientHeight - p.offsetHeight) / 2;
    }
  }, [paused]);
  return (
    <div className="chapterWindow" tabIndex={0} role="region" aria-label="Chapter transcript"
      onWheel={e => { if (e.deltaY) stopReading(); }}
      onTouchMove={stopReading}
      onPointerDown={e => {if (e.target === e.currentTarget) stopReading();}}
      onKeyDown={e => {if (["ArrowUp","ArrowDown","PageDown","PageUp","Home","End"].includes(e.key)) stopReading();}}
    >
      <div ref={track} className="chapterTrack">
        <div ref={previous} className="chapterHistory" />
        <p ref={active} aria-live="polite">
          {text.split(/\s+/).map((w, n) =>
            <span key={n} className={n > lit ? "unread" : ""}>{w} </span>)}
        </p>
        <p aria-hidden="true">{preview}</p>
      </div>
    </div>
  );
}

function Invitation({ muted, paused }: { muted: boolean; paused: boolean }) {
  const voice = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const clip = voice.current!;
    if (!paused && !muted && !clip.ended) void clip.play().catch(() => {});
    return () => clip.pause();
  }, [muted, paused]);
  return <audio ref={voice} src="/journey/philidor/practice-0.mp3" />;
}
