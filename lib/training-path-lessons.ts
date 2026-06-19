import type { PositionFilters } from "@/lib/position-filters";

export type TrainingPathLessonType = "lesson" | "story" | "boss";
export type TrainingPathLessonStatus = "locked" | "available" | "completed";
export type TrainingPathUnitReleaseState = "launch" | "coming_soon";

export type TrainingPathUnitDetails = {
  story: string;
  starRule?: string;
};

export type TrainingPathLesson = {
  id: string;
  title: string;
  summary: string;
  type: TrainingPathLessonType;
  estimatedMinutes: number;
  targetCount: number;
  defaultStatus: TrainingPathLessonStatus;
  defaultStars?: 0 | 1 | 2 | 3;
  filters: PositionFilters;
};

export type TrainingPathUnit = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  details?: TrainingPathUnitDetails;
  color: string;
  iconEmoji?: string;
  releaseState: TrainingPathUnitReleaseState;
  lessons: TrainingPathLesson[];
};

type LaunchLessonInput = {
  id: string;
  title: string;
  summary: string;
  targetCount: number;
  filters: PositionFilters;
};

const MASTERY_PATH_QUESTIONS_PER_LESSON = 5;

function estimatedMinutesForTargetCount(targetCount: number): number {
  return targetCount <= 6 ? 8 : 10;
}

function createLaunchLesson(input: LaunchLessonInput): TrainingPathLesson {
  const targetCount = MASTERY_PATH_QUESTIONS_PER_LESSON;
  return {
    id: input.id,
    title: input.title,
    summary: input.summary.trim().replace(/[.]+$/, "."),
    type: "lesson",
    estimatedMinutes: estimatedMinutesForTargetCount(targetCount),
    targetCount,
    defaultStatus: "locked",
    filters: {
      ...input.filters,
      phase: "middlegame",
    },
  };
}

type WccLessonDef = {
  id: string;
  event: string;
  title: string;
};

const WCC: WccLessonDef[] = [
  { id: "world-championship-battles-10", event: "World Championship 1st", title: "Steinitz vs Zukertort, 1886 WCC" },
  { id: "world-championship-battles-26", event: "World Championship 3rd", title: "Steinitz vs Gunsberg, 1890 WCC" },
  { id: "world-championship-battles-17", event: "World Championship 5th", title: "Lasker vs Steinitz, 1894 WCC" },
  { id: "world-championship-battles-16", event: "World Championship 12th", title: "Capablanca vs Lasker, 1921 WCC" },
  { id: "world-championship-battles-1", event: "World Championship 13th", title: "Alekhine vs Capablanca, 1927 WCC" },
  { id: "world-championship-battles-18", event: "World Championship 16th", title: "Alekhine vs Euwe, 1935 WCC" },
  { id: "world-championship-battles-13", event: "World Championship 17th", title: "Alekhine vs Euwe, 1937 WCC" },
  { id: "world-championship-battles-3", event: "World Championship 19th", title: "Botvinnik vs Bronstein, 1951 WCC" },
  { id: "world-championship-battles-25", event: "World Championship 20th", title: "Botvinnik vs Smyslov, 1954 WCC" },
  { id: "world-championship-battles-14", event: "World Championship 21th", title: "Botvinnik vs Smyslov, 1957 WCC" },
  { id: "world-championship-battles-7", event: "World Championship 22th", title: "Botvinnik vs Smyslov, 1958 WCC" },
  { id: "world-championship-battles-8", event: "World Championship 23th", title: "Botvinnik vs Tal, 1960 WCC" },
  { id: "world-championship-battles-15", event: "World Championship 24th", title: "Botvinnik vs Tal, 1961 WCC" },
  { id: "world-championship-battles-5", event: "World Championship 25th", title: "Botvinnik vs Petrosian, 1963 WCC" },
  { id: "world-championship-battles-9", event: "World Championship 26th", title: "Petrosian vs Spassky, 1966 WCC" },
  { id: "world-championship-battles-11", event: "World Championship 27th", title: "Petrosian vs Spassky, 1969 WCC" },
  { id: "world-championship-battles-12", event: "World Championship 28th", title: "Fischer vs Spassky, 1972 WCC" },
  { id: "world-championship-battles-4", event: "World Championship 29th", title: "Karpov vs Korchnoi, 1978 WCC" },
  { id: "world-championship-battles-2", event: "World Championship 31th-KK1", title: "Karpov vs Kasparov, 1984 WCC" },
  { id: "world-championship-battles-6", event: "World Championship 35th-KK5", title: "Karpov vs Kasparov, 1990 WCC" },
  { id: "world-championship-battles-23", event: "WCh", title: "Anand vs Kramnik, 2008 WCC" },
  { id: "world-championship-battles-22", event: "WCh 2013", title: "Carlsen vs Anand, 2013 WCC" },
  { id: "world-championship-battles-19", event: "WCh 2016", title: "Carlsen vs Karjakin, 2016 WCC" },
  { id: "world-championship-battles-24", event: "WCh 2021", title: "Carlsen vs Nepomniachtchi, 2021 WCC" },
  { id: "world-championship-battles-21", event: "WCh 2023", title: "Ding Liren vs Nepomniachtchi, 2023 WCC" },
  { id: "world-championship-battles-20", event: "WCh 2024", title: "Ding Liren vs Gukesh, 2024 WCC" },
];

const TRAINING_PATH_LAUNCH_UNITS_BASE: TrainingPathUnit[] = [
  {
    id: "origins-of-modern-chess",
    title: "Origins of Modern Chess",
    subtitle: "Launch Unit 1",
    description: "Travel back to the earliest masters whose ideas shaped modern chess literature and opening play.",
    details: {
      story: "Before organized world championship cycles, the foundations of modern chess were built by pioneering thinkers and practical masters. This unit follows that chronology with stronger surviving game coverage: begin with Greco's tactical manuscripts that circulated across Europe, then study Philidor's structural clarity that defined classical principles for generations.",
      starRule: "1★ 60%  2★ 75%  3★ 85%",
    },
    color: "#6e2b9b",
    iconEmoji: "📜",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({
        id: "origins-greco-manuscripts",
        title: "Greco",
        summary: "Italian tactician (circa 1600-circa 1634) who recorded some of the earliest complete games; considered the strongest player of his day and his manuscripts influenced later players.",
        targetCount: 6,
        filters: { masterNameContains: "Greco" },
      }),
      createLaunchLesson({
        id: "origins-philidor-principles",
        title: "Philidor",
        summary: "French master (1726-1795) regarded as the best player of his age; his book Analyse du jeu des Echecs was the standard chess manual for over a century, and several openings/endgame methods bear his name.",
        targetCount: 6,
        filters: { masterNameContains: "Philidor" },
      }),
    ],
  },
  {
    id: "romantic-era",
    title: "Romantic Era",
    subtitle: "Launch Unit 1",
    description: "The smoky cafes of the 1800s were filled with bold sacrifices, daring attacks, and kings under fire. In this age, victory was tied to courage and flair, not caution.",
    details: {
      story: "The 19th century was defined by rapid development, open lines, and fearless attacks. In this period, chess was seen primarily as a tactical race. Pioneers like Paul Morphy and Adolf Anderssen favored bold gambits and prioritized the initiative over material counting. Defensive techniques were still in their infancy, resulting in complex tactical skirmishes and brilliant, forced mating nets where attacking intuition ruled the board.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#9F2A23",
    iconEmoji: "\uD83C\uDFA9",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "romantic-era-morphy-spark", title: "Paul Morphy", summary: "The undisputed prodigy of the 19th century, Morphy became the symbol of speed, clarity, and natural coordination. His reputation is that of a player who made the old romantic chaos look suddenly simple.", targetCount: 6, filters: { year: { max: 1885 }, masterNameContains: "Morphy" } }),
      createLaunchLesson({ id: "romantic-era-anderssen-brilliancies", title: "Adolf Anderssen", summary: "Anderssen is remembered as the great romantic artist of the board, forever tied to the Immortal and Evergreen games. His name still carries the image of fearless imagination from chess's most sacrificial age.", targetCount: 6, filters: { year: { max: 1885 }, masterNameContains: "Anderssen" } }),
      createLaunchLesson({ id: "romantic-era-paulsen-counterplay", title: "Louis Paulsen", summary: "Paulsen was one of the 19th century's most forward-looking defensive minds, respected for bringing patience, resilience, and opening ideas into an era that often worshipped attack above everything else.", targetCount: 6, filters: { year: { max: 1885 }, masterNameContains: "Paulsen" } }),
      createLaunchLesson({ id: "romantic-era-zukertort-initiative", title: "Johannes Zukertort", summary: "Zukertort was a brilliant attacking player and one of the strongest figures before the official World Championship era. His peak was so high that he became Steinitz's first challenger for the crown.", targetCount: 6, filters: { year: { max: 1885 }, masterNameContains: "Zukertort" } }),
      createLaunchLesson({ id: "romantic-era-london-19th-century-battles", title: "London 19th-Century Battles", summary: "London was one of the great centers of 19th-century chess, hosting historic tournaments and matches that helped turn scattered brilliance into organized competitive chess culture.", targetCount: 6, filters: { year: { max: 1885 }, eventContains: "London" } }),
      createLaunchLesson({ id: "romantic-era-vienna-romantic-fights", title: "Vienna Romantic Battles", summary: "Vienna was a major chess capital of the old European coffeehouse world, where ambitious masters, patrons, and analysts helped shape the style and reputation of romantic chess.", targetCount: 6, filters: { year: { max: 1885 }, eventContains: "Vienna" } }),
      createLaunchLesson({ id: "romantic-era-blackburne-practical-attack", title: "The Black Death, Blackburne", summary: "Joseph Henry Blackburne was one of Britain's great attacking personalities, feared for his tactical alertness and practical fighting spirit. His nickname, the Black Death, says a lot about how opponents saw him.", targetCount: 6, filters: { year: { max: 1885 }, masterNameContains: "Blackburne" } }),
      createLaunchLesson({ id: "romantic-era-steinitz-before-the-crown", title: "Wilhelm Steinitz", summary: "Before becoming the first official World Champion and the father of positional chess, Steinitz belonged to the same sharp 19th-century battlefield as his rivals. This is the younger Steinitz, before the full system-builder image took over.", targetCount: 6, filters: { year: { max: 1885 }, masterNameContains: "Steinitz" } }),
    ],
  },
  {
    id: "scientific-era",
    title: "Scientific Era",
    subtitle: "Launch Unit 2",
    description: "The wild party ends, and a new age of logic dawns. Your pawn structure becomes your fortress, and patience becomes your weapon.",
    details: {
      story: "Initiated by Wilhelm Steinitz in the late 19th century, this era established that reckless attacks inevitably fail against sound defense. The focus of the chess world shifted toward positional principles and logic. Games from this period highlight the fight for direct central control with pawns, the importance of healthy pawn structures, and the value of strong outposts. The prevailing strategy became accumulating small, permanent advantages and converting them methodically.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#1D4ED8",
    iconEmoji: "\uD83D\uDCD0",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "scientific-era-steinitz-system-builder", title: "Wilhelm Steinitz", summary: "Steinitz was the first official World Champion and the player most associated with turning chess from romantic adventure into a game of rules, structure, defense, and accumulated advantages.", targetCount: 6, filters: { year: { min: 1886, max: 1919 }, masterNameContains: "Steinitz" } }),
      createLaunchLesson({ id: "scientific-era-lasker-practical-resistance", title: "Emanuel Lasker", summary: "Lasker held the World Championship longer than anyone, and his legend is built on psychology, resilience, and practical resourcefulness. He was rarely just playing the board; he was playing the person across from him.", targetCount: 6, filters: { year: { min: 1886, max: 1919 }, masterNameContains: "Lasker" } }),
      createLaunchLesson({ id: "scientific-era-tarrasch-structure-play", title: "Siegbert Tarrasch", summary: "Tarrasch was the great classical teacher, a doctor, writer, and rival of champions whose principles shaped how generations learned chess. His name stands for clear rules, central control, and disciplined development.", targetCount: 6, filters: { year: { min: 1886, max: 1919 }, masterNameContains: "Tarrasch" } }),
      createLaunchLesson({ id: "scientific-era-capablanca-emergence", title: "Jose Raul Capablanca", summary: "Capablanca, the Chess Machine, became famous for natural simplicity and almost effortless technique. His public image is pure clarity: few moves, little drama, and a position that somehow keeps improving.", targetCount: 6, filters: { year: { min: 1886, max: 1919 }, masterNameContains: "Capablanca" } }),
      createLaunchLesson({ id: "hypermodern-era-euwe-practical-adaptation", title: "Max Euwe", summary: "Euwe was the mathematician who became World Champion, known for discipline, objectivity, and a deeply educational approach to chess. His career sits between amateur respectability and world-class achievement.", targetCount: 6, filters: { year: { min: 1920, max: 1945 }, masterNameContains: "Euwe" } }),
    ],
  },
  {
    id: "hypermodern-era",
    title: "Hypermodern Era",
    subtitle: "Launch Unit 3",
    description: "Classical rules are upended: let your opponent build the center, then ambush it from afar.",
    details: {
      story: "In the 1920s, visionaries like Aron Nimzowitsch and Richard Reti challenged the classical dogma that players must physically occupy the center with pawns in the opening. They proved that the center could be effectively controlled from a distance using pieces. This era introduced fianchettoed bishops and flank openings, relying on the strategy of inviting the opponent to build a large, overextended pawn center, only to systematically undermine and destroy it with targeted pawn breaks.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#0F766E",
    iconEmoji: "\uD83E\uDDF2",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "hypermodern-era-nimzowitsch-control", title: "Aron Nimzowitsch", summary: "Nimzowitsch was the eccentric prophet of hypermodern chess, famous for ideas like blockade, overprotection, prophylaxis, and restraint. Even when people disagreed with him, they had to learn his language.", targetCount: 6, filters: { year: { min: 1920, max: 1945 }, masterNameContains: "Nimzowitsch" } }),
      createLaunchLesson({ id: "hypermodern-era-reti-flexible-center", title: "Richard Reti", summary: "Reti was one of the faces of the hypermodern revolution, a composer, writer, and elite player who helped make indirect central control feel modern. His name still signals flexibility and quiet provocation.", targetCount: 6, filters: { year: { min: 1920, max: 1945 }, masterNameContains: "Reti" } }),
      createLaunchLesson({ id: "hypermodern-era-savielly-tartakower", title: "Savielly Tartakower", summary: "Tartakower was a grandmaster, writer, and master of chess wit whose openings and sayings became part of chess culture. He belongs to the players who made the game feel clever, elastic, and slightly mischievous.", targetCount: 6, filters: { year: { min: 1920, max: 1945 }, masterNameContains: "Tartakower" } }),
    ],
  },
  {
    id: "the-modern-era",
    title: "The Modern Era",
    subtitle: "Launch Unit 4",
    description: "By mid-century the best combine romance, science, and rebellion into a universal style. Be ready for anything.",
    details: {
      story: "Following World War II, elite chess evolved into a universal style, stripping away rigid dogmas. Grandmasters like Mikhail Botvinnik, Mikhail Tal, Bobby Fischer, and Anatoly Karpov demonstrated that champions must master both dynamic attacks and grinding positional play. The hallmark of this era is objective evaluation and concrete calculation. Decisions are driven entirely by the specific needs of the position rather than loyalty to a single stylistic philosophy.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#7E22CE",
    iconEmoji: "\u2699\uFE0F",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "hypermodern-era-alekhine-dynamic-imbalance", title: "Alexander Alekhine", summary: "Alekhine was the fourth World Champion, remembered for imagination, preparation, and tactical storms that seemed to appear from ordinary positions. His name still suggests danger hiding under the surface.", targetCount: 6, filters: { year: { min: 1920, max: 1945 }, masterNameContains: "Alekhine" } }),
      createLaunchLesson({ id: "the-modern-era-botvinnik-legacy", title: "Mikhail Botvinnik", summary: "Botvinnik was the patriarch of the Soviet chess school, a champion-engineer who treated chess as preparation, analysis, and long-term discipline. His influence reached far beyond his own games.", targetCount: 6, filters: { year: { min: 1946 }, masterNameContains: "Botvinnik" } }),
      createLaunchLesson({ id: "the-modern-era-tal-dynamic-assault", title: "Mikhail Tal", summary: "Tal, the Magician from Riga, became chess's great symbol of imagination and risk. People still talk about his games as if calculation and hypnosis somehow met at the same board.", targetCount: 6, filters: { year: { min: 1946 }, masterNameContains: "Tal" } }),
      createLaunchLesson({ id: "the-modern-era-fischer-precision", title: "Bobby Fischer", summary: "Fischer was the lone American genius who broke Soviet dominance and became a global chess icon. His reputation combines brutal clarity, opening obsession, and an almost frightening will to win.", targetCount: 6, filters: { year: { min: 1946 }, masterNameContains: "Fischer" } }),
      createLaunchLesson({ id: "the-modern-era-karpov-squeeze", title: "Anatoly Karpov", summary: "Karpov, often called the Boa Constrictor, became famous for control, quiet pressure, and making opponents suffer without obvious fireworks. His chess image is calm, elegant, and deeply uncomfortable to face.", targetCount: 6, filters: { year: { min: 1946 }, masterNameContains: "Karpov" } }),
      createLaunchLesson({ id: "the-modern-era-kasparov-initiative", title: "Garry Kasparov", summary: "Kasparov was the dominant force of modern chess for two decades, combining opening preparation, calculation, energy, and political presence. For many fans, he is the face of chess as a high-voltage fight.", targetCount: 6, filters: { year: { min: 1946 }, masterNameContains: "Kasparov" } }),
      createLaunchLesson({ id: "the-modern-era-anand-practicality", title: "Viswanathan Anand", summary: "Anand, the Lightning Kid, brought speed, intuition, and calm universality to the world title. His career connects classical over-the-board greatness with the computer-preparation era.", targetCount: 6, filters: { year: { min: 1946 }, masterNameContains: "Anand" } }),
      createLaunchLesson({ id: "the-modern-era-carlsen-endurance", title: "Magnus Carlsen", summary: "Carlsen is the defining champion of the 2010s and beyond, known for endurance, practical pressure, and winning positions other players would agree as harmless. His image is modern chess as constant discomfort.", targetCount: 6, filters: { year: { min: 1946 }, masterNameContains: "Carlsen" } }),
    ],
  },
  {
    id: "facing-the-champion",
    title: "Facing the Champion",
    subtitle: "Launch Unit 5",
    description: "Sit across from history's giants, fend off their onslaughts, and discover how to counterpunch against greatness.",
    details: {
      story: "The dynamic between a reigning World Champion and a challenger is uniquely intense. Dominant champions often apply relentless, suffocating pressure, testing the resilience of their opponents. Historically, successful underdogs have relied on elite defensive techniques: neutralizing dangerous initiatives, willingly entering inferior but holdable endgames, and maintaining extreme patience to seize the brief, fleeting moments of counterplay that arise if a champion overpresses.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#0EA5E9",
    iconEmoji: "\uD83D\uDEE1\uFE0F",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "facing-the-champion-against-steinitz", title: "Against Wilhelm Steinitz", summary: "Steinitz was the first official World Champion and the original symbol of chess as a system. Sitting across from him means facing the player who taught the chess world to respect defense and structure.", targetCount: 7, filters: { opponentNameContains: "Steinitz" } }),
      createLaunchLesson({ id: "facing-the-champion-against-alekhine", title: "Against Alexander Alekhine", summary: "Alekhine carried the aura of a champion who could turn quiet positions into tactical storms. His name still represents danger, imagination, and the feeling that the board may explode at any moment.", targetCount: 7, filters: { opponentNameContains: "Alekhine" } }),
      createLaunchLesson({ id: "facing-the-champion-against-fischer", title: "Against Bobby Fischer", summary: "Fischer was the challenger who became a worldwide phenomenon, feared for clean openings, direct play, and ruthless ambition. Facing Fischer means facing one of chess history's most intense competitive identities.", targetCount: 7, filters: { opponentNameContains: "Fischer" } }),
      createLaunchLesson({ id: "facing-the-champion-against-karpov", title: "Against Anatoly Karpov", summary: "Karpov's public image is pressure without noise: small advantages, no counterplay, and a slow tightening of the position. He became the champion most associated with making strong players feel permanently uncomfortable.", targetCount: 7, filters: { opponentNameContains: "Karpov" } }),
      createLaunchLesson({ id: "facing-the-champion-against-anand", title: "Against Viswanathan Anand", summary: "Anand was a universal champion with legendary speed and calm practical judgment. He belongs to the rare group of players who stayed elite across multiple chess eras and formats.", targetCount: 7, filters: { opponentNameContains: "Anand" } }),
      createLaunchLesson({ id: "facing-the-champion-against-carlsen", title: "Against Magnus Carlsen", summary: "Carlsen is the modern image of relentless practical pressure, famous for turning equal-looking positions into long, uncomfortable tests. His reputation is built as much on endurance as on brilliance.", targetCount: 7, filters: { opponentNameContains: "Carlsen" } }),
    ],
  },
  {
    id: "legendary-tournaments",
    title: "Legendary Tournaments",
    subtitle: "Launch Unit 6",
    description: "Walk onto the grandest stages, where bright lights and world-class opponents mean every half-point is earned the hard way.",
    details: {
      story: "High-stakes round-robin and Swiss tournaments introduce a completely different layer to chess strategy: practical decision-making. Historic super-tournaments like Linares, Wijk aan Zee, and Hastings are defined by the pressure of the standings. In these environments, the objective evaluation of the board intersects with tournament math, knowing when to push aggressively for a win, when to secure a solid draw, and how to manage the clock and fatigue over a grueling schedule.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#0F766E",
    iconEmoji: "\uD83C\uDF0D",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "legendary-tournaments-linares-arena", title: "Linares Arena", summary: "Linares was long treated as the Wimbledon of chess, a Spanish super-tournament where the world's elite gathered and Kasparov built part of his legend. The name still feels like heavyweight chess.", targetCount: 8, filters: { eventContains: "Linares" } }),
      createLaunchLesson({ id: "legendary-tournaments-london-stage", title: "London Stage", summary: "London has been a chess stage for everything from 19th-century tournament history to modern elite events. Its name connects the game's old coffeehouse roots with today's professional circuit.", targetCount: 8, filters: { eventContains: "London" } }),
      createLaunchLesson({ id: "legendary-tournaments-hoogovens-classics", title: "Hoogovens Classics", summary: "Hoogovens was the old name of the great Dutch chess festival in Wijk aan Zee, a tournament known for mixing champions, challengers, and future stars in one long winter tradition.", targetCount: 8, filters: { eventContains: "Hoogovens" } }),
      createLaunchLesson({ id: "legendary-tournaments-corus-battles", title: "Corus Battles", summary: "Corus continued the Wijk aan Zee tradition during the years when computer preparation became impossible to ignore. It sits in chess memory as a bridge between old tournament culture and the modern engine age.", targetCount: 8, filters: { eventContains: "Corus" } }),
      createLaunchLesson({ id: "legendary-tournaments-tata-steel-tests", title: "Tata Steel Tests", summary: "Tata Steel is the modern name of Wijk aan Zee's legendary festival, famous for elite players, ambitious youngsters, and cold January games that often become part of chess culture.", targetCount: 8, filters: { eventContains: "Tata Steel" } }),
      createLaunchLesson({ id: "legendary-tournaments-norway-chess-pressure", title: "Norway Chess Pressure", summary: "Norway Chess is a modern elite event associated with Carlsen's era, unusual formats, and high-pressure pairings. It represents contemporary chess as spectacle, tension, and constant world-class scrutiny.", targetCount: 8, filters: { eventContains: "Norway" } }),
      createLaunchLesson({ id: "legendary-tournaments-sinquefield-fireworks", title: "Sinquefield Fireworks", summary: "The Sinquefield Cup helped make Saint Louis one of modern chess's major centers. Its reputation comes from elite fields, heavy preparation, and the rise of American chess as a global force again.", targetCount: 8, filters: { eventContains: "Sinquefield" } }),
      createLaunchLesson({ id: "legendary-tournaments-zurich-tradition", title: "Zurich Tradition", summary: "Zurich carries one of chess literature's most famous tournament names, especially because of the 1953 Candidates event. It represents deep strategic battles and the kind of games players study for decades.", targetCount: 7, filters: { eventContains: "Zur" } }),
    ],
  },
  {
    id: "world-championship-battles",
    title: "World Championship Battles",
    subtitle: "Launch Unit 7",
    description: "The crown is on the line. One move can carve your name into history or cost you everything.",
    details: {
      story: "A World Championship match is a prolonged psychological and intellectual war against a single, intimately studied opponent. Because the same two players face off repeatedly, opening theory and strategic tension are pushed to their absolute limits. These matches are characterized by deep, targeted preparation, the introduction of shocking opening novelties, and the agonizingly narrow margins that separate the absolute best players in the world.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#1E40AF",
    iconEmoji: "\uD83D\uDC51",
    releaseState: "launch",
    lessons: WCC.map((item) =>
      createLaunchLesson({
        id: item.id,
        title: item.title,
        summary: `${item.event} belongs to the long story of championship chess, where reputations, preparation, nerves, and match strategy all meet under the pressure of the crown.`,
        targetCount: 6,
        filters: { eventContains: item.event },
      }),
    ),
  },
  {
    id: "engine-battles",
    title: "Engine Battles",
    subtitle: "Launch Unit 8",
    description: "Enter a world where emotion disappears and calculation rules, where silicon monsters reveal truths humans never saw.",
    details: {
      story: "Modern chess engines like Stockfish and AlphaZero have fundamentally fractured traditional human heuristics. Operating entirely free of psychological bias or material attachment, engines evaluate positions with cold, mathematical precision. This era is defined by abstract, long-term sacrifices that yield no immediate tactical payoff, and dynamic defensive resources hidden in seemingly lost positions. It represents a shift from human intuition to pure, objective calculation.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#334155",
    iconEmoji: "\uD83E\uDD16",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "engine-battles-stockfish-leads", title: "Stockfish vs Others", summary: "Stockfish is the defining brute-force giant of modern chess engines, open-source, brutally strong, and constantly improved by a global community. Its name has become shorthand for cold objective strength.", targetCount: 6, filters: { masterNameContains: "Stockfish" } }),
      createLaunchLesson({ id: "engine-battles-alphazero-leads", title: "AlphaZero vs Stockfish", summary: "AlphaZero shocked the chess world by teaching itself and then producing games that felt strangely fluid, sacrificial, and human. Its match with Stockfish became one of the most discussed engine moments ever.", targetCount: 6, filters: { eventContains: "Computer Match", masterNameContains: "AlphaZero" } }),
      createLaunchLesson({ id: "engine-battles-leelachesszero-vs-stockfish", title: "LeelaChessZero vs Stockfish", summary: "LeelaChessZero brought the neural-network approach into public engine chess, creating a rivalry with Stockfish that felt like intuition against calculation. The matchup became a symbol of two different machine minds.", targetCount: 6, filters: { masterNameContains: "LCZero", opponentNameContains: "Stockfish" } }),
      createLaunchLesson({ id: "engine-battles-tcec-engine-arena", title: "TCEC Engine Arena", summary: "TCEC is the unofficial championship arena for chess engines, where tireless machines fight through openings, endgames, and long tactical sequences no human would willingly calculate from scratch.", targetCount: 6, filters: { eventContains: "TCEC" } }),
    ],
  },
  {
    id: "from-opening-to-battle",
    title: "From Opening to Battle",
    subtitle: "Launch Unit 9",
    description: "The book lines end and the real fight begins. Opening names become pawn structures, plans, and practical decisions.",
    details: {
      story: "The transition from the opening to the middlegame is a critical phase where memorized theory ends and strategic understanding must take over. This phase is governed by pawn structures, such as the Carlsbad, the Isolated Queen's Pawn, or the Maroczy Bind. Recognizing these structures dictates the correct strategic path, revealing the thematic pawn breaks, proper piece maneuvers, and long-term plans required to navigate the complexities of the middlegame.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#0369A1",
    iconEmoji: "\uD83D\uDCDA",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "from-opening-to-battle-sicilian-to-middlegame", title: "Sicilian to Middlegame", summary: "The Sicilian is chess's great fighting reply to 1.e4, associated with imbalance, counterplay, and a refusal to settle for symmetry. Its reputation is sharp, ambitious, and deeply theoretical.", targetCount: 8, filters: { openingNameContains: "Sicilian" } }),
      createLaunchLesson({ id: "from-opening-to-battle-ruy-lopez-plans", title: "Ruy Lopez Plans", summary: "The Ruy Lopez, or Spanish Opening, is one of chess's oldest and richest battlegrounds. Its reputation comes from long strategic tension, deep theory, and generations of elite-level refinement.", targetCount: 8, filters: { openingNameContains: "Ruy Lopez" } }),
      createLaunchLesson({ id: "from-opening-to-battle-english-structures", title: "English Structures", summary: "The English Opening is known for flexibility, flank control, and positions that can shift from quiet maneuvering to sharp central conflict. It has long appealed to players who dislike being forced into one script.", targetCount: 7, filters: { openingNameContains: "English" } }),
      createLaunchLesson({ id: "from-opening-to-battle-queens-gambit-structures", title: "Queen's Gambit Structures", summary: "Queen's Gambit structures are central to classical chess education, tied to pawn tension, piece activity, and long strategic plans. They form one of the most important families of middlegames in chess history.", targetCount: 7, filters: { openingNameContains: "QGD" } }),
      createLaunchLesson({ id: "from-opening-to-battle-french-tension", title: "French Tension", summary: "The French Defense has a stubborn identity: solid, counterattacking, and often full of locked pawn chains. Players either love its tension or hate the cramped feeling it can create.", targetCount: 5, filters: { openingNameContains: "French" } }),
      createLaunchLesson({ id: "from-opening-to-battle-caro-kann-transitions", title: "Caro-Kann Transitions", summary: "The Caro-Kann is known as one of the most reliable replies to 1.e4, carrying an image of solidity, structure, and patient counterplay. It has a quieter personality than the Sicilian, but no less ambition.", targetCount: 5, filters: { openingNameContains: "Caro-Kann" } }),
      createLaunchLesson({ id: "from-opening-to-battle-indian-defence-battles", title: "Indian Defence Battles", summary: "Indian Defenses represent the hypermodern family of openings where Black often allows White a broad center before challenging it from a distance. The name covers some of chess's most influential modern systems.", targetCount: 7, filters: { openingNameContains: "Indian" } }),
      createLaunchLesson({ id: "from-opening-to-battle-italian-giuoco-flow", title: "Italian/Giuoco Flow", summary: "The Italian Game is one of chess's oldest openings, but it never really disappeared. From classical development to modern slow maneuvering, it remains a familiar doorway into rich middlegame play.", targetCount: 6, filters: { openingNameContains: "Giuoco" } }),
    ],
  },
  {
    id: "unique-chess-minds",
    title: "Unique Chess Minds",
    subtitle: "Launch Unit 10",
    description: "Explore the games of mavericks whose imagination reshaped chess, even without a world crown.",
    details: {
      story: "Some of the most brilliant contributors to chess theory never held the World Champion title, yet they advanced the game through highly distinct, unconventional playstyles. Specialists like Akiba Rubinstein with his flawless rook endgames, Viktor Korchnoi with his indomitable defense and willingness to grab material, or Vasyl Ivanchuk with his unpredictable creativity, prove that deep mastery often involves stepping completely outside standard patterns and conventions.",
      starRule: "1\u2605 60%  2\u2605 75%  3\u2605 85%",
    },
    color: "#4C1D95",
    iconEmoji: "\uD83E\uDDE0",
    releaseState: "launch",
    lessons: [
      createLaunchLesson({ id: "scientific-era-rubinstein-precision", title: "Akiba Rubinstein", summary: "Rubinstein is often called one of the greatest players never to become World Champion. His reputation rests on harmony, endgame mastery, and a kind of quiet perfection that chess players still admire.", targetCount: 6, filters: { year: { min: 1886, max: 1919 }, masterNameContains: "Rubinstein" } }),
      createLaunchLesson({ id: "scientific-era-marshall-initiative", title: "Frank Marshall", summary: "Marshall was the great American tactician and showman, famous for swindles, attacks, and a fearless competitive spirit. His name still carries the smell of danger and practical tricks.", targetCount: 6, filters: { year: { min: 1886, max: 1919 }, masterNameContains: "Marshall" } }),
      createLaunchLesson({ id: "unique-chess-minds-viktor-korchnoi", title: "Viktor Korchnoi", summary: "Korchnoi, Viktor the Terrible, was one of chess history's fiercest fighters: a defector, a challenger, and a player whose career was defined by resistance, suspicion, and unbelievable longevity.", targetCount: 6, filters: { masterNameContains: "Korchnoi" } }),
      createLaunchLesson({ id: "unique-chess-minds-bronsteins-creativity", title: "David Bronstein", summary: "Bronstein was a chess artist, writer, and near World Champion whose games often felt more imaginative than dogmatic. His legacy is creativity, paradox, and a refusal to make chess look mechanical.", targetCount: 6, filters: { masterNameContains: "Bronstein" } }),
      createLaunchLesson({ id: "unique-chess-minds-aronians-practical-chaos", title: "Levon Aronian", summary: "Aronian is one of modern chess's great creative personalities, admired for warmth, originality, and a taste for unusual dynamic ideas. His games helped define elite chess as something joyful as well as serious.", targetCount: 6, filters: { masterNameContains: "Aronian" } }),
      createLaunchLesson({ id: "unique-chess-minds-nakamuras-dynamic-resourcefulness", title: "Hikaru Nakamura", summary: "Nakamura is the blitz king of the streaming era, a player whose identity mixes elite classical strength with speed-chess dominance and online chess culture. Few players made modern chess feel as visible.", targetCount: 6, filters: { masterNameContains: "Nakamura" } }),
      createLaunchLesson({ id: "unique-chess-minds-veselin-topalov", title: "Veselin Topalov", summary: "Topalov was one of the most uncompromising elite players of his generation, associated with energy, risk, and sharp tournament fights. His reputation is full-blooded chess without much interest in quiet half-measures.", targetCount: 6, filters: { masterNameContains: "Topalov" } }),
    ],
  },
];

const LAUNCH_UNIT_ORDER: string[] = [
  "origins-of-modern-chess",
  "romantic-era",
  "scientific-era",
  "hypermodern-era",
  "the-modern-era",
  "legendary-tournaments",
  "world-championship-battles",
  "facing-the-champion",
  "engine-battles",
  "from-opening-to-battle",
  "unique-chess-minds",
];

const LAUNCH_UNITS_BY_ID: Map<string, TrainingPathUnit> = new Map(
  TRAINING_PATH_LAUNCH_UNITS_BASE.map((unit) => [unit.id, unit]),
);

export const TRAINING_PATH_LAUNCH_UNITS: TrainingPathUnit[] = LAUNCH_UNIT_ORDER.map((id, index) => {
  const unit = LAUNCH_UNITS_BY_ID.get(id);
  if (!unit) {
    throw new Error(`Unknown launch unit id in LAUNCH_UNIT_ORDER: ${id}`);
  }
  return {
    ...unit,
    subtitle: `Launch Unit ${index + 1}`,
  };
});
export const TRAINING_PATH_COMING_SOON_UNITS: TrainingPathUnit[] = [];
export const TRAINING_PATH_UNITS = [
  ...TRAINING_PATH_LAUNCH_UNITS,
];

export function findTrainingPathLesson(lessonId: string): {
  unit: TrainingPathUnit;
  lesson: TrainingPathLesson;
} | null {
  for (const unit of TRAINING_PATH_LAUNCH_UNITS) {
    const lesson = unit.lessons.find((item) => item.id === lessonId);
    if (lesson) return { unit, lesson };
  }
  return null;
}
