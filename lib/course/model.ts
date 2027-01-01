import { Chess, DEFAULT_POSITION } from "chess.js";
import { z } from "zod";
import eras from "@/components/dashboard/journey/curriculum.json";

export const masters = eras.flatMap((e) => e.players);
export const master = (id: string) => masters.find((p) => p.id === id);
const square = z.string().regex(/^[a-h][1-8]$/);
const shape = z.object({
  orig: square,
  piece: z.object({
    color: z.enum(["white", "black"]),
    role: z.enum(["pawn", "knight", "bishop", "rook", "queen", "king"]),
  }).optional(),
  dest: square.optional(),
  brush: z.enum(["green", "red", "blue", "yellow"]),
});
const speech = z.object({
  text: z.string().max(1800),
  audio: z
    .string()
    .regex(
      /^(?:|\/journey\/philidor\/line-\d+\.mp3|\/api\/course\/audio\/[a-f0-9-]{36})$/,
    ),
  times: z.array(z.number().min(0).max(3600)).max(500),
  cues: z
    .array(
      z.object({
        word: z.number().int().min(0).max(499),
        marks: z.array(shape).max(32),
      }),
    )
    .max(60),
});
const moves = z.array(z.string().min(1).max(12)).max(150);
const branch = speech.extend({ line: moves.min(1), retry: z.boolean() });
const scene = speech.extend({
  section: z.string().trim().min(1).max(64).optional(),
  label: z.string().min(1).max(90),
  fen: z.string().max(140),
  side: z.enum(["white", "black"]),
  mode: z.enum(["talk", "show", "play"]),
  variation: z.boolean(),
  line: moves,
  moveWords: z.array(z.number().int().nonnegative()).optional(),
  game: z
    .object({
      moves: z.array(z.string().min(1).max(12)).min(1).max(600),
      root: z.string().max(140).optional(),
      startPly: z.number().int().nonnegative(),
      headers: z.record(z.string(), z.string().max(120)),
    })
    .optional(),
  answers: z.array(speech.extend({
    label: z.string().trim().min(1).max(145),
    correct: z.boolean(),
  })).min(2).max(4).optional(),
  skipOnMatch: z.boolean().optional(),
  historicalChoice: z.boolean().optional(),
  narratedReplay: z.boolean().optional(),
  partial: z.array(speech).max(75).optional(),
  familiar: speech
    .extend({
      prefix: moves.min(1),
      moveWords: z.array(z.number().int().nonnegative()),
    })
    .optional(),
  variationAfter: z.number().int().min(0).optional(),
  reactions: z
    .object({ blunder: speech, compare: speech, other: speech })
    .optional(),
  branches: z.array(branch).max(35),
  success: z.string().max(500),
  successAudio: speech.shape.audio.optional(),
  auto: z.boolean(),
  pace: z.number().min(500).max(8000),
  checkpoint: z.string().max(40).optional(),
  replyBook: z.enum(["bruhl", "atwood"]).optional(),
});
const chapterIntro = z.object({
  year: z.number().int().min(1).max(9999),
  audio: speech.shape.audio.min(1),
  fen: scene.shape.fen,
  side: scene.shape.side,
  joinAt: z.number().int().nonnegative().default(0),
  frames: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(350),
        times: speech.shape.times.min(1),
        view: z.enum([
          "portrait",
          "pawn",
          "knight",
          "bishop",
          "rook",
          "queen",
          "king",
          "all",
        ]),
        cues: speech.shape.cues.optional(),
      }),
    )
    .min(1)
    .max(80),
});
export type ChapterIntro = z.infer<typeof chapterIntro>;
export const schema = z.object({
  intro: chapterIntro.optional(),
  version: z.literal(1),
  id: z.string().refine((id) => !!master(id)),
  title: z.string().trim().min(1).max(100),
  sources: z.string().max(3000),
  scenes: z.array(scene).min(1).max(100),
});
export type Lesson = z.infer<typeof schema>;
export type Scene = z.infer<typeof scene>;
export type Speech = z.infer<typeof speech>;
export type Branch = z.infer<typeof branch>;
export type Mark = z.infer<typeof shape>;
export const silent = (): Speech => ({
  text: "",
  audio: "",
  times: [],
  cues: [],
});
export function blank(): Scene {
  return {
    ...silent(),
    label: "New position",
    fen: DEFAULT_POSITION,
    side: "white",
    mode: "talk",
    line: [],
    branches: [],
    success: "",
    auto: false,
    variation: false,
    pace: 1600,
  };
}
export function newLesson(id: string): Lesson {
  return {
    id,
    version: 1,
    title: master(id)!.name,
    sources: "",
    scenes: [blank()],
  };
}
export function position(fen: string, line: string[] = []) {
  const chess = new Chess(fen);
  for (const san of line) {
    const move = chess.move(san, { strict: true });
    if (move.san !== san) throw Error("Expected " + move.san);
  }
  return chess;
}
function checkOpening(intro: ChapterIntro) {
  const { fen, frames, joinAt } = intro;
  new Chess(fen);
  if (joinAt >= frames.length)
    throw Error("Opening starts past its last caption");
  let previous = -1;
  frames.forEach(({ text, times, cues }, i) => {
    if (cues?.some((c) => c.word >= times.length))
      throw Error("Opening cue past its caption");
    if (times.length !== text.split(/\s+/).length)
      throw Error(
        "Opening caption " + (i + 1) + " needs one timestamp per word",
      );
    for (const time of times) {
      if (time <= previous) throw Error("Opening timestamps must increase");
      previous = time;
    }
  });
}
export function parseOpening(input: unknown) {
  const intro = chapterIntro.parse(input);
  checkOpening(intro);
  return intro;
}
export function validate(input: unknown): Lesson {
  const result = schema.safeParse(input);
  if (!result.success) {
    const e = result.error.issues[0];
    throw Error(e.path.join(".") + " · " + e.message);
  }
  const lesson = result.data;
  if (lesson.intro) checkOpening(lesson.intro);
  lesson.scenes.forEach((s, i) => {
    try {
      const start = new Chess(s.fen);
      if (s.game) {
        const { moves, startPly } = s.game;
        const root = s.game.root ?? DEFAULT_POSITION;
        const game = position(root, moves);
        if (
          s.mode !== "play" ||
          (startPly
            ? game.history({ verbose: true })[startPly - 1]?.after
            : root) !== s.fen ||
          !s.line.every((m, j) => moves[startPly + j] === m)
        )
          throw Error("Game does not match the lesson position and moves");
      }
      if (s.mode === "talk" && s.line.length)
        throw Error("Choose Demonstrate to play moves");
      if (s.mode !== "talk" && !s.line.length)
        throw Error("Record a line on the board");
      if (!s.text.trim() && !s.audio && s.mode === "talk")
        throw Error("Add narration");
      if (
        s.mode === "play" &&
        (s.side === "white" ? "w" : "b") !== start.turn()
      )
        throw Error("Turn the board to the student’s side");
      if (s.mode !== "play" && s.branches.length)
        throw Error("Only playable scenes accept replies");
      if (s.branches.some((b) => !b.text.trim() && !b.audio))
        throw Error("Add a coach response for each alternative");
      if (
        s.moveWords &&
        (s.mode !== "show" ||
          s.moveWords.length !== s.line.length ||
          s.moveWords.some(
            (n, i, a) =>
              n >= s.text.trim().split(/\s+/).length ||
              (i > 0 && n <= a[i - 1]),
          ))
      )
        throw Error("Match each demonstration move to a successive word");
      if (s.familiar) {
        if (
          !s.moveWords ||
          s.familiar.moveWords.length !== s.line.length ||
          s.familiar.moveWords.some(
            (n, i, a) =>
              n >= s.familiar!.text.trim().split(/\s+/).length ||
              (i > 0 && n <= a[i - 1]),
          )
        )
          throw Error("Check alternate narration timing");
      }
      if (s.answers) {
        if (s.mode === "play" || s.answers.filter(a => a.correct).length !== 1)
          throw Error("Use one correct answer on a demonstration or explanation");
        for (const a of s.answers) {
          const count = a.text.trim().split(/\s+/).length;
          if (!a.text.trim() || a.cues.some(c => c.word >= count) ||
              (a.times.length && a.times.length !== count) ||
              a.times.some((v, j) => j > 0 && v < a.times[j - 1]))
            throw Error("Check the answer feedback and its timing");
        }
      }
      const lines = [s, ...s.branches];
      for (const [n, item] of lines.entries()) {
        position(s.fen, item.line);
        if (item.times.some((v, j) => j > 0 && v < item.times[j - 1]))
          throw Error("Word times must increase");
        if (
          item.cues.some(
            (c) => c.word >= Math.max(1, item.text.trim().split(/\s+/).length),
          )
        )
          throw Error("A drawing starts after the last word");
        for (const prev of lines.slice(0, n)) {
          const index = item.line.findIndex((m, j) => prev.line[j] !== m);
          if (index < 0 || index >= prev.line.length || index % 2 !== 0)
            throw Error("Each alternative must diverge on a student move");
        }
      }
    } catch (err) {
      throw Error("Scene " + (i + 1) + " · " + (err as Error).message);
    }
  });
  return lesson;
}
export const follows = (line: string[], prefix: string[]) =>
  prefix.every((m, i) => m === line[i]);
export function resolveLine(s: Scene, played: string[]) {
  const item = [s, ...s.branches].find((x) => follows(x.line, played));
  if (!item) return { kind: "other" } as const;
  if (item.line.length === played.length)
    return item === s
      ? ({ kind: "match" } as const)
      : ({ kind: "branch", branch: item as Branch } as const);
  return played.length % 2
    ? ({ kind: "reply", move: item.line[played.length] } as const)
    : ({ kind: "ask" } as const);
}
export function marksAt(cues: Speech["cues"], word: number) {
  return (
    cues.filter((c) => c.word <= word).sort((a, b) => b.word - a.word)[0]
      ?.marks ?? []
  );
}
