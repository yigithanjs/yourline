import type {
  VariantTrendDecision,
  VariantTrendEvaluation,
  VariantTrendLineOptions,
} from "@/lib/variants/variant-trend-scoring";

export type CrazyhouseBenchmarkLine = {
  decisions: VariantTrendDecision[];
  options?: VariantTrendLineOptions;
};

export type CrazyhouseBenchmarkScenario = {
  category: string;
  id: string;
  intent: string;
  original?: CrazyhouseBenchmarkLine;
  profile: string;
  tags: string[];
  title: string;
  trainee: CrazyhouseBenchmarkLine;
};

type ScenarioFamily = {
  category: string;
  intent: string;
  tags: string[];
  build: (variation: number) => {
    original?: CrazyhouseBenchmarkLine;
    trainee: CrazyhouseBenchmarkLine;
  };
};

const JITTER = [-90, -70, -50, -30, -10, 10, 30, 50, 70, 90] as const;

const cp = (scoreCp: number): VariantTrendEvaluation => ({
  mateIn: null,
  scoreCp: Math.round(scoreCp),
});
const mate = (mateIn: number): VariantTrendEvaluation => ({ mateIn, scoreCp: null });
const move = (
  before: VariantTrendEvaluation,
  after: VariantTrendEvaluation,
  matchedBestMove = false,
): VariantTrendDecision => ({
  after,
  before,
  ...(matchedBestMove ? { matchedBestMove: true } : {}),
});
const line = (
  decisions: VariantTrendDecision[],
  completedWinSource?: VariantTrendLineOptions["completedWinSource"],
): CrazyhouseBenchmarkLine => ({
  decisions,
  ...(completedWinSource ? { options: { completedWinSource } } : {}),
});
const j = (variation: number, scale = 1) => JITTER[variation] * scale;

function withExactMatches(
  benchmarkLine: CrazyhouseBenchmarkLine,
  exactMatchCount: number,
  variation: number,
): CrazyhouseBenchmarkLine {
  const decisionCount = benchmarkLine.decisions.length;
  const matchedIndexes = new Set(
    Array.from(
      { length: Math.min(exactMatchCount, decisionCount) },
      (_, offset) => (variation + offset) % decisionCount,
    ),
  );
  return {
    ...benchmarkLine,
    decisions: benchmarkLine.decisions.map((decision, index) => ({
      ...decision,
      ...(matchedIndexes.has(index) ? { matchedBestMove: true } : {}),
    })),
  };
}

const FOUR_STEADY_DOMINANT = (variation: number) =>
  line([
    move(cp(1200 + j(variation)), cp(1000 + j(variation))),
    move(cp(1600 - j(variation)), cp(1300 - j(variation))),
    move(cp(900 + j(variation)), cp(1400 + j(variation))),
    move(cp(2200 - j(variation)), cp(1700 - j(variation))),
  ]);

const families: ScenarioFamily[] = [
  {
    category: "dominant-held",
    intent: "A clearly winning position stays clearly winning despite large numeric noise.",
    tags: ["dominant", "held", "noise"],
    build: (v) => ({ trainee: FOUR_STEADY_DOMINANT(v) }),
  },
  {
    category: "dominant-pressure-loss",
    intent: "Large evaluation drops remain inside the dominant bucket and should not become fumbles.",
    tags: ["dominant", "pressure-loss", "held"],
    build: (v) => ({
      trainee: line([
        move(cp(2200 + j(v)), cp(1200 + j(v))),
        move(cp(1800 - j(v)), cp(800 - j(v))),
        move(cp(1500 + j(v)), cp(700 + j(v))),
        move(cp(3000 - j(v)), cp(1000 - j(v))),
      ]),
    }),
  },
  {
    category: "dominant-to-initiative",
    intent: "A winning position repeatedly falls out of the dominant bucket.",
    tags: ["dominant", "decline", "fumble"],
    build: (v) => ({
      trainee: line([
        move(cp(900 + j(v)), cp(500 + j(v))),
        move(cp(1100 - j(v)), cp(400 - j(v))),
        move(cp(1400 + j(v)), cp(300 + j(v))),
        move(cp(800 - j(v)), cp(200 - j(v))),
      ]),
    }),
  },
  {
    category: "initiative-held",
    intent: "A useful initiative is preserved across all decisions.",
    tags: ["initiative", "held"],
    build: (v) => ({
      trainee: line([
        move(cp(300 + j(v) / 3), cp(350 + j(v) / 3)),
        move(cp(450 - j(v) / 3), cp(300 - j(v) / 3)),
        move(cp(250 + j(v) / 3), cp(500 + j(v) / 3)),
        move(cp(550 - j(v) / 3), cp(400 - j(v) / 3)),
      ]),
    }),
  },
  {
    category: "initiative-to-unclear",
    intent: "The trainee gives up initiative but keeps the position playable.",
    tags: ["initiative", "unclear", "decline"],
    build: (v) => ({
      trainee: line([
        move(cp(300 + j(v) / 4), cp(80 + j(v) / 4)),
        move(cp(450 - j(v) / 4), cp(0 - j(v) / 4)),
        move(cp(250 + j(v) / 4), cp(-80 + j(v) / 4)),
        move(cp(500 - j(v) / 4), cp(100 - j(v) / 4)),
      ]),
    }),
  },
  {
    category: "unclear-held",
    intent: "Noisy near-equal positions remain practically unclear.",
    tags: ["unclear", "held", "noise"],
    build: (v) => ({
      trainee: line([
        move(cp(-80 + j(v) / 5), cp(70 + j(v) / 5)),
        move(cp(100 - j(v) / 5), cp(-100 - j(v) / 5)),
        move(cp(20 + j(v) / 5), cp(120 + j(v) / 5)),
        move(cp(-120 - j(v) / 5), cp(0 - j(v) / 5)),
      ]),
    }),
  },
  {
    category: "unclear-to-initiative",
    intent: "The trainee creates initiative from an unclear position.",
    tags: ["unclear", "initiative", "improvement"],
    build: (v) => ({
      trainee: line([
        move(cp(0 + j(v) / 5), cp(300 + j(v) / 3)),
        move(cp(-80 - j(v) / 5), cp(450 - j(v) / 3)),
        move(cp(100 + j(v) / 5), cp(550 + j(v) / 3)),
        move(cp(-120 - j(v) / 5), cp(250 - j(v) / 3)),
      ]),
    }),
  },
  {
    category: "unclear-to-pressure",
    intent: "The trainee repeatedly leaves an unclear position under pressure.",
    tags: ["unclear", "under-pressure", "decline"],
    build: (v) => ({
      trainee: line([
        move(cp(80 + j(v) / 5), cp(-300 + j(v) / 3)),
        move(cp(-20 - j(v) / 5), cp(-450 - j(v) / 3)),
        move(cp(100 + j(v) / 5), cp(-550 + j(v) / 3)),
        move(cp(-100 - j(v) / 5), cp(-250 - j(v) / 3)),
      ]),
    }),
  },
  {
    category: "pressure-held",
    intent: "An inferior but playable position remains under pressure without collapsing.",
    tags: ["under-pressure", "held"],
    build: (v) => ({
      trainee: line([
        move(cp(-300 + j(v) / 3), cp(-400 + j(v) / 3)),
        move(cp(-500 - j(v) / 3), cp(-350 - j(v) / 3)),
        move(cp(-250 + j(v) / 3), cp(-550 + j(v) / 3)),
        move(cp(-450 - j(v) / 3), cp(-300 - j(v) / 3)),
      ]),
    }),
  },
  {
    category: "pressure-to-unclear",
    intent: "The trainee escapes pressure and reaches an unclear position.",
    tags: ["under-pressure", "unclear", "improvement"],
    build: (v) => ({
      trainee: line([
        move(cp(-300 + j(v) / 3), cp(-50 + j(v) / 5)),
        move(cp(-500 - j(v) / 3), cp(50 - j(v) / 5)),
        move(cp(-250 + j(v) / 3), cp(120 + j(v) / 5)),
        move(cp(-550 - j(v) / 3), cp(-100 - j(v) / 5)),
      ]),
    }),
  },
  {
    category: "pressure-to-severe",
    intent: "A pressured position deteriorates into severe disadvantage.",
    tags: ["under-pressure", "severe", "collapse"],
    build: (v) => ({
      trainee: line([
        move(cp(-300 + j(v) / 3), cp(-800 + j(v))),
        move(cp(-450 - j(v) / 3), cp(-1100 - j(v))),
        move(cp(-250 + j(v) / 3), cp(-1500 + j(v))),
        move(cp(-550 - j(v) / 3), cp(-900 - j(v))),
      ]),
    }),
  },
  {
    category: "severe-held",
    intent: "A severely losing position stays severely losing without entering forced loss.",
    tags: ["severe", "held", "losing"],
    build: (v) => ({
      trainee: line([
        move(cp(-900 + j(v)), cp(-1200 + j(v))),
        move(cp(-1500 - j(v)), cp(-800 - j(v))),
        move(cp(-2200 + j(v)), cp(-1100 + j(v))),
        move(cp(-1000 - j(v)), cp(-2500 - j(v))),
      ]),
    }),
  },
  {
    category: "severe-to-pressure",
    intent: "The trainee improves a severely losing position into a playable pressured state.",
    tags: ["severe", "under-pressure", "improvement"],
    build: (v) => ({
      trainee: line([
        move(cp(-900 + j(v)), cp(-500 + j(v) / 3)),
        move(cp(-1500 - j(v)), cp(-400 - j(v) / 3)),
        move(cp(-2200 + j(v)), cp(-300 + j(v) / 3)),
        move(cp(-1000 - j(v)), cp(-550 - j(v) / 3)),
      ]),
    }),
  },
  {
    category: "severe-to-forced-loss",
    intent: "A severely losing position becomes a confirmed forced loss.",
    tags: ["severe", "forced-loss", "collapse"],
    build: (v) => ({
      trainee: line([
        move(cp(-900 + j(v)), mate(-6)),
        move(cp(-1500 - j(v)), mate(-4)),
        move(cp(-2200 + j(v)), mate(-3)),
        move(cp(-1000 - j(v)), mate(-2)),
      ]),
    }),
  },
  {
    category: "forced-loss-held",
    intent: "The trainee remains in forced loss without making the mate materially shorter.",
    tags: ["forced-loss", "held"],
    build: (v) => ({
      trainee: line([
        move(mate(-(8 + v)), mate(-(7 + v))),
        move(mate(-(6 + v)), mate(-(5 + v))),
        move(mate(-(9 + v)), mate(-(8 + v))),
        move(mate(-(5 + v)), mate(-(4 + v))),
      ]),
    }),
  },
  {
    category: "forced-loss-false-escape",
    intent: "A move appears to escape forced loss, but the opponent immediately restores it.",
    tags: ["forced-loss", "false-escape", "opponent-reply"],
    build: (v) => ({
      trainee: line([
        move(mate(-4 - (v % 3)), cp(-900 + j(v))),
        move(mate(-5 - (v % 2)), mate(-4 - (v % 2))),
        move(mate(-6 - (v % 3)), cp(-1100 - j(v))),
        move(mate(-4 - (v % 2)), mate(-3 - (v % 2))),
      ]),
    }),
  },
  {
    category: "forced-loss-escape",
    intent: "The trainee escapes forced loss and the escape survives the opponent reply.",
    tags: ["forced-loss", "escape", "improvement"],
    build: (v) => ({
      trainee: line([
        move(mate(-5 - (v % 3)), cp(-500 + j(v) / 3)),
        move(cp(-450 - j(v) / 3), cp(-100 + j(v) / 5)),
        move(cp(-300 + j(v) / 3), cp(50 + j(v) / 5)),
        move(cp(-200 - j(v) / 3), cp(250 - j(v) / 3)),
      ]),
    }),
  },
  {
    category: "forced-mate-preserved",
    intent: "The trainee keeps a forced win throughout the line.",
    tags: ["forced-mate", "held", "winning"],
    build: (v) => ({
      trainee: line([
        move(mate(7 + v), mate(6 + v)),
        move(mate(6 + v), mate(5 + v)),
        move(mate(5 + v), mate(4 + v)),
        move(mate(4 + v), mate(3 + v)),
      ]),
    }),
  },
  {
    category: "forced-mate-to-dominant",
    intent: "A shallow forced-mate label disappears, but overwhelming winning pressure remains.",
    tags: ["forced-mate", "dominant", "engine-noise"],
    build: (v) => ({
      trainee: line([
        move(mate(5 + (v % 3)), cp(1800 + j(v))),
        move(mate(7 - (v % 3)), cp(2600 - j(v))),
        move(mate(4 + (v % 2)), cp(3200 + j(v))),
        move(mate(6 - (v % 2)), cp(1400 - j(v))),
      ]),
    }),
  },
  {
    category: "forced-mate-missed",
    intent: "A forced win is genuinely lost into an unclear or inferior position.",
    tags: ["forced-mate", "missed-win", "collapse"],
    build: (v) => ({
      trainee: line([
        move(mate(5 + (v % 3)), cp(100 + j(v) / 5)),
        move(mate(4 + (v % 2)), cp(-300 - j(v) / 3)),
        move(mate(6 - (v % 3)), cp(-800 + j(v))),
        move(mate(3 + (v % 2)), mate(-4 - (v % 2))),
      ]),
    }),
  },
  {
    category: "mate-recovered-by-trainee",
    intent: "The trainee loses a shorter mate but personally restores a forced win later.",
    tags: ["forced-mate", "recovery", "trainee-created"],
    build: (v) => ({
      trainee: line([
        move(mate(4 + (v % 2)), cp(500 + j(v) / 3)),
        move(cp(700 - j(v) / 3), mate(6 - (v % 2))),
        move(mate(5 + (v % 2)), cp(900 + j(v))),
        move(cp(1000 - j(v)), mate(3 + (v % 2))),
      ]),
    }),
  },
  {
    category: "mate-recovered-by-opponent",
    intent: "The trainee loses mate, then receives the forced win back through the opponent reply.",
    tags: ["forced-mate", "recovery", "opponent-assisted"],
    build: (v) => ({
      trainee: line([
        move(mate(4 + (v % 2)), cp(500 + j(v) / 3)),
        move(mate(6 - (v % 2)), mate(5 - (v % 2))),
        move(mate(5 + (v % 2)), cp(800 + j(v))),
        move(mate(4 - (v % 2)), mate(3 - (v % 2))),
      ]),
    }),
  },
  {
    category: "all-exact-fsf",
    intent: "Every trainee decision matches the trusted Fairy Stockfish recommendation.",
    tags: ["exact-fsf", "mixed-states"],
    build: (v) => ({
      trainee: line([
        move(cp(900 + j(v)), cp(700 + j(v)), true),
        move(cp(300 - j(v) / 3), cp(-100 - j(v) / 5), true),
        move(cp(-800 + j(v)), cp(-1300 + j(v)), true),
        move(mate(-5 - (v % 2)), mate(-4 - (v % 2)), true),
      ]),
    }),
  },
  {
    category: "exact-fsf-mixed-with-collapses",
    intent: "Strong exact recommendations should not erase separate genuine collapses.",
    tags: ["exact-fsf", "collapse", "mixed"],
    build: (v) => ({
      trainee: line([
        move(cp(500 + j(v) / 3), cp(700 + j(v)), true),
        move(cp(800 - j(v)), cp(-700 - j(v))),
        move(cp(-400 + j(v) / 3), cp(100 + j(v) / 5), true),
        move(cp(300 - j(v) / 3), mate(-3 - (v % 2))),
      ]),
    }),
  },
  {
    category: "boundary-hysteresis",
    intent: "Small movement around bucket boundaries should resist repeated state flipping.",
    tags: ["boundary", "hysteresis", "noise"],
    build: (v) => ({
      trainee: line([
        move(cp(150 + j(v) / 10), cp(170 - j(v) / 10)),
        move(cp(150 - j(v) / 10), cp(130 + j(v) / 10)),
        move(cp(-150 + j(v) / 10), cp(-170 - j(v) / 10)),
        move(cp(-150 - j(v) / 10), cp(-130 + j(v) / 10)),
      ]),
    }),
  },
  {
    category: "opponent-created-opportunities",
    intent: "Opponent replies create large opportunities; only the trainee transitions should be scored.",
    tags: ["opponent-reply", "opportunity", "mixed"],
    build: (v) => ({
      trainee: line([
        move(cp(-500 + j(v) / 3), cp(-450 + j(v) / 3)),
        move(cp(900 - j(v)), cp(800 - j(v))),
        move(cp(2200 + j(v)), cp(1400 + j(v))),
        move(mate(4 + (v % 2)), cp(1800 - j(v))),
      ]),
    }),
  },
  {
    category: "line-outcome-gradual-fumble",
    intent: "Several trainee-caused declines gradually turn a dominant start into an unclear ending.",
    tags: ["line-outcome", "gradual-fumble", "trainee-caused"],
    build: (v) => ({
      trainee: line([
        move(cp(900 + j(v)), cp(500 + j(v) / 3)),
        move(cp(500 - j(v) / 3), cp(0 + j(v) / 5)),
        move(cp(100 + j(v) / 5), cp(50 - j(v) / 5)),
        move(cp(-50 - j(v) / 5), cp(20 + j(v) / 5)),
      ]),
    }),
  },
  {
    category: "line-outcome-opponent-decline",
    intent: "Opponent replies worsen the overall state while every trainee decision preserves its local state.",
    tags: ["line-outcome", "opponent-caused", "safeguard"],
    build: (v) => ({
      trainee: line([
        move(cp(900 + j(v)), cp(800 + j(v))),
        move(cp(50 + j(v) / 5), cp(80 + j(v) / 5)),
        move(cp(-300 - j(v) / 3), cp(-250 - j(v) / 3)),
        move(cp(-350 + j(v) / 3), cp(-300 + j(v) / 3)),
      ]),
    }),
  },
  {
    category: "line-outcome-exact-defense",
    intent: "An all-exact Fairy Stockfish defense is not penalized for an unavoidable worse ending state.",
    tags: ["line-outcome", "exact-fsf", "safeguard"],
    build: (v) => ({
      trainee: line([
        move(cp(900 + j(v)), cp(500 + j(v) / 3), true),
        move(cp(500 - j(v) / 3), cp(0 + j(v) / 5), true),
        move(cp(100 + j(v) / 5), cp(-50 - j(v) / 5), true),
        move(cp(-50 - j(v) / 5), cp(20 + j(v) / 5), true),
      ]),
    }),
  },
  {
    category: "line-outcome-recovery",
    intent: "A temporary trainee-caused decline receives no ending penalty after the practical state is recovered.",
    tags: ["line-outcome", "recovery", "safeguard"],
    build: (v) => ({
      trainee: line([
        move(cp(900 + j(v)), cp(500 + j(v) / 3)),
        move(cp(450 - j(v) / 3), cp(800 - j(v))),
        move(cp(900 + j(v)), cp(1000 + j(v))),
        move(cp(1100 - j(v)), cp(900 - j(v))),
      ]),
    }),
  },
  {
    category: "head-to-head-both-hold",
    intent: "Both lines preserve the practical position; quality evidence should decide only a small gap.",
    tags: ["comparison", "both-hold", "quality"],
    build: (v) => ({
      trainee: FOUR_STEADY_DOMINANT(v),
      original: line([
        move(cp(1200 + j(v)), cp(1100 + j(v)), true),
        move(cp(1600 - j(v)), cp(1500 - j(v))),
        move(cp(900 + j(v)), cp(1600 + j(v)), true),
        move(cp(2200 - j(v)), cp(2000 - j(v))),
      ]),
    }),
  },
  {
    category: "head-to-head-identical",
    intent: "Identical practical evidence must always produce a tie.",
    tags: ["comparison", "tie", "identical"],
    build: (v) => {
      const decisions = FOUR_STEADY_DOMINANT(v);
      return {
        trainee: decisions,
        original: line(decisions.decisions.map((decision) => ({ ...decision }))),
      };
    },
  },
  {
    category: "terminal-trainee-win",
    intent: "A shorter line ends through a trainee-created terminal win.",
    tags: ["terminal", "trainee-win", "short-line"],
    build: (v) => ({
      trainee: line([
        move(cp(300 + j(v) / 3), cp(700 + j(v))),
        move(mate(4 + (v % 2)), mate(2 + (v % 2))),
      ], "trainee"),
      original: line([
        move(cp(300 + j(v) / 3), cp(500 + j(v) / 3)),
        move(cp(600 - j(v) / 3), cp(800 - j(v))),
      ]),
    }),
  },
  {
    category: "terminal-opponent-assisted-win",
    intent: "A shorter terminal win is delivered or restored by the opponent and receives partial credit.",
    tags: ["terminal", "opponent-assisted", "short-line"],
    build: (v) => ({
      trainee: line([
        move(mate(3 + (v % 2)), cp(500 + j(v) / 3)),
        move(mate(4 + (v % 2)), mate(3 + (v % 2))),
      ], "opponent"),
      original: line([
        move(mate(3 + (v % 2)), mate(2 + (v % 2))),
        move(mate(2 + (v % 2)), mate(1)),
      ], "trainee"),
    }),
  },
];

const baseScenarios: CrazyhouseBenchmarkScenario[] = families.flatMap((family) =>
    Array.from({ length: 10 }, (_, variation) => {
      const built = family.build(variation);
      return {
        category: family.category,
        id: `${family.category}-${String(variation + 1).padStart(2, "0")}`,
        intent: family.intent,
        ...(built.original ? { original: built.original } : {}),
        profile: "unassisted",
        tags: family.tags,
        title: `${family.category.replaceAll("-", " ")} ${String(variation + 1).padStart(2, "0")}`,
        trainee: built.trainee,
      };
    }),
  );

const QUALITY_MATRIX_CATEGORIES = new Set([
  "dominant-to-initiative",
  "initiative-to-unclear",
  "unclear-to-pressure",
  "pressure-to-severe",
  "forced-loss-held",
]);

const qualityMatrixScenarios: CrazyhouseBenchmarkScenario[] = families
  .filter((family) => QUALITY_MATRIX_CATEGORIES.has(family.category))
  .flatMap((family) =>
    [1, 2, 4].flatMap((exactMatchCount) =>
      Array.from({ length: 10 }, (_, variation) => {
        const built = family.build(variation);
        const profile = `exact-${exactMatchCount}-of-4`;
        return {
          category: family.category,
          id: `${family.category}-${profile}-${String(variation + 1).padStart(2, "0")}`,
          intent: `${family.intent} ${exactMatchCount} of 4 decisions match trusted Fairy Stockfish.`,
          profile,
          tags: [...family.tags, "quality-matrix", profile],
          title: `${family.category.replaceAll("-", " ")} ${profile} ${String(variation + 1).padStart(2, "0")}`,
          trainee: withExactMatches(built.trainee, exactMatchCount, variation),
        };
      }),
    ),
  );

export const CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS: CrazyhouseBenchmarkScenario[] = [
  ...baseScenarios,
  ...qualityMatrixScenarios,
];
