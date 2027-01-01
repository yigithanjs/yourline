"use client";
import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useLayoutEffect,
  type CSSProperties,
} from "react";
import { useRouter } from "next/navigation";
import { Play, X, ChevronRight, BookOpen, UsersRound } from "lucide-react";
import { Chess } from "chess.js";
import { DashboardFooterLinks } from "../dashboard-footer-links";
import { loadCatalog } from "@/lib/api/course-client";
import { useCourseProgress } from "@/components/course/use-course-progress";
import curriculum from "./curriculum.json";
import pieces from "./pieces.json";
import "./journey.css";

type Era = (typeof curriculum)[number];
type Player = Era["players"][number];
type Opening = Era["openings"][number];
type Panel =
  | { type: "portrait" | "game"; player: Player }
  | { type: "opening"; opening: Opening }
  | { type: "credits" };

function Portrait({ player }: { player: Player }) {
  return (
    <span
      className="portrait"
      style={{
        backgroundImage: `url(/journey/${player.id}.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "50% 20%",
      }}
    />
  );
}
function Thread() {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = ref.current!,
      root = svg.parentElement!;
    function layout() {
      const bounds = root.getBoundingClientRect();
      let d = `M${bounds.width / 2} 0`;
      for (const pin of root.querySelectorAll(".entryButton .pin")) {
        const r = pin.getBoundingClientRect();
        d += ` L${r.left + r.width / 2 - bounds.left} ${r.top + r.height / 2 - bounds.top}`;
      }
      svg.setAttribute("width", String(root.clientWidth));
      svg.setAttribute("height", String(root.clientHeight));
      svg.querySelectorAll("path").forEach((path) => path.setAttribute("d", d));
    }
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  return (
    <svg
      id="road"
      ref={ref}
      aria-hidden="true"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path strokeWidth="4" stroke="#512720" />
      <path strokeWidth="2.7" stroke="#b5533d" />
      <path strokeWidth="1" stroke="#ea9770" strokeDasharray="1 4" />
    </svg>
  );
}

function Diagram({ position, lit = [] }: { position: string; lit?: string[] }) {
  const squares = position
    .replaceAll("/", "")
    .replace(/[1-8]/g, (d) => " ".repeat(+d));
  return (
    <svg
      viewBox="0 0 480 480"
      role="img"
      aria-label="Chess position, White at bottom"
    >
      {[...squares].map((piece, i) => {
        const x = i % 8,
          y = Math.floor(i / 8);
        return (
          <g key={i} transform={`translate(${x * 60} ${y * 60})`}>
            <rect
              width="60"
              height="60"
              fill={
                (x + y) % 2 ? "var(--dark,#a68160)" : "var(--light,#f4e1c4)"
              }
            />
            {lit.includes("abcdefgh"[x] + (8 - y)) && (
              <rect width="60" height="60" fill="#f1b128" opacity=".52" />
            )}
            {piece !== " " && (
              <g
                fill={piece === piece.toUpperCase() ? "#fff9eb" : "#24211c"}
                stroke="#25211c"
                strokeWidth="2.5"
                dangerouslySetInnerHTML={{
                  __html: pieces[piece.toLowerCase() as keyof typeof pieces],
                }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
const record = (id: string) =>
  id === "Philidor"
    ? "https://www.pgnmentor.com/players/Philidor.zip"
    : `https://www.pgnmentor.com/events/${id}.pgn`;
function Replay({ item, back }: { item: Player | Opening; back: () => void }) {
  const opening = "title" in item;
  const frames = useMemo(() => {
    const b = new Chess(),
      line: string[] = [];
    const start = {
      position: b.fen().split(" ")[0],
      caption: "Starting position",
      lit: [] as string[],
    };
    return [
      start,
      ...item.moves.split(" ").map((san, i) => {
        const move = b.move(san);
        line.push((i % 2 ? "" : 1 + Math.floor(i / 2) + ". ") + move.san);
        return {
          position: b.fen().split(" ")[0],
          lit: [move.from, move.to],
          caption: opening
            ? line.join(" ")
            : 1 + Math.floor(i / 2) + (i % 2 ? "… " : ". ") + move.san,
        };
      }),
    ];
  }, [item, opening]);
  const last = frames.length - 1;
  const [step, setStep] = useState(opening ? last : 0),
    [running, run] = useState(!opening);
  useEffect(() => {
    if (!running) return;
    if (step === last) {
      run(false);
      return;
    }
    const t = setTimeout(() => setStep(step + 1), opening ? 1050 : 1350);
    return () => clearTimeout(t);
  }, [running, step, last, opening]);
  function seek(i: number) {
    run(false);
    setStep(i);
  }
  const frame = frames[step];
  const controls = (
    <div className="replay">
      <button
        aria-label="Previous move"
        disabled={!step}
        onClick={() => seek(step - 1)}
      >
        ‹
      </button>
      <button
        id="run"
        onClick={() => {
          if (step === last) setStep(0);
          run(!running);
        }}
      >
        {running ? "Pause" : step === last ? "Replay" : "Play"}
      </button>
      <button
        aria-label="Next move"
        disabled={step === last}
        onClick={() => seek(step + 1)}
      >
        ›
      </button>
    </div>
  );
  return (
    <div className={opening ? "openingPanel" : "score"}>
      {opening ? (
        <h3>{item.title}</h3>
      ) : (
        <div className="head">
          <button aria-label="Back to portrait" onClick={back}>
            ←
          </button>
          <strong>{item.game}</strong>
        </div>
      )}
      <div className="diagram">
        <Diagram position={frame.position} lit={frame.lit} />
      </div>
      {opening ? (
        <>
          {controls}
          <div className="moves">{frame.caption}</div>
          <p>{item.idea}</p>
          <details>
            <summary>{item.game}</summary>
            <footer>
              Example from <a href={record(item.source)}>PGN Mentor ↗</a>. Move
              order may vary.
              <br />
              {item.hits} of {item.total} sampled records reached this position
              within 16 half-moves.
              <br />
              {item.group.map((f) => (
                <a key={f} href={record(f)}>
                  {f}{" "}
                </a>
              ))}
            </footer>
          </details>
        </>
      ) : (
        <>
          <output>{frame.caption}</output>
          <input
            type="range"
            aria-label="Game position"
            min={0}
            max={last}
            value={step}
            onChange={(e) => seek(+e.target.value)}
          />
          {controls}
        </>
      )}
    </div>
  );
}
function Credits() {
  return (
    <>
      <h3>About the archive</h3>
      <p>
        Dates refer to the selected studies. Openings illustrate their era and
        can be older. Some portraits and keepsakes are AI illustrations.
      </p>
      <a href="https://www.pgnmentor.com/files.html">
        PGN Mentor game records ↗
      </a>
      <h3>Photography</h3>
      {[
        [
          "Garry Kasparov",
          "Garri_Kasparow_(18776605665)_(cropped)_2.jpg",
          "Fryta 73 from Strzegom",
        ],
        [
          "Magnus Carlsen",
          "Magnus_Carlsen_Tata_2023_-_71_(cropped_v4).jpg",
          "Frans Peeters Photography",
        ],
      ].map(([name, file, credit]) => (
        <p key={file}>
          <a href={"https://commons.wikimedia.org/wiki/File:" + file}>{name}</a>{" "}
          · {credit} ·{" "}
          <a href="https://creativecommons.org/licenses/by-sa/2.0/">
            CC BY-SA 2.0
          </a>
        </p>
      ))}
      <footer>Cropped Wikimedia Commons thumbnails.</footer>
    </>
  );
}
export function Journey({ showOpenings = false }: { showOpenings?: boolean }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const router = useRouter();
  const [catalog, available] = useState<Record<string, number> | null>(null);
  const live = Object.keys(catalog ?? {philidor: 2});
  const progress = useCourseProgress(catalog);
  function finished(id: string) {
    const row = progress?.rows[id];
    return row && row.reached === row.total;
  }
  useEffect(() => {
    let current: AbortController | undefined;
    const refresh = () => {
      current?.abort();
      const ctrl = new AbortController();
      current = ctrl;
      void loadCatalog(ctrl.signal).then(result => {
        if (!ctrl.signal.aborted) available(result);
      }).catch(() => {
        if (!ctrl.signal.aborted) available(previous => previous ?? {philidor: 2});
      });
    };
    refresh();
    window.addEventListener("online", refresh);
    return () => {
      current?.abort();
      window.removeEventListener("online", refresh);
    };
  }, []);
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (panel) {
      el.showModal();
      el.scrollTop = 0;
    } else el.close();
  }, [panel]);
  const close = () => setPanel(null);
  function portrait(player: Player) {
    setPanel({ type: "portrait", player });
  }
  function openPlayer(player: Player) {
    if (live.includes(player.id)) router.push("/learn/" + player.id);
    else setPanel({ type: "game", player });
  }
  function content() {
    if (!panel) return null;
    switch (panel.type) {
      case "credits":
        return <Credits />;
      case "game":
        return (
          <Replay item={panel.player} back={() => portrait(panel.player)} />
        );
      case "opening":
        return <Replay item={panel.opening} back={close} />;
      case "portrait": {
        const p = panel.player,
          parts = p.name.split(" "),
          surname = parts.pop();
        const partial = live.includes(p.id) && !finished(p.id) ? progress?.rows[p.id] : undefined;
        const extra = p.id === "philidor" && finished(p.id);
        const action = !live.includes(p.id)
          ? "Watch the game"
          : finished(p.id) ? "Play again"
          : partial ? "Continue lesson"
          : p.id === "philidor" ? "Play as Philidor" : "Start lesson";
        return (
          <div
            className={
              "folio " +
              (p.style === "screen"
                ? "recent"
                : p.style === "printEra"
                  ? "mid"
                  : "old")
            }
          >
            <div className="cover">
              {p.vignette !== null ? (
                <span
                  className="print"
                  style={{
                    backgroundPosition:
                      (p.vignette % 2) * 100 +
                      "% " +
                      Math.floor(p.vignette / 2) * 100 +
                      "%",
                  }}
                />
              ) : (
                <span
                  className="art"
                  style={{
                    backgroundPosition:
                      p.id === "carlsen" ? "33.33% 100%" : "66.67% 33.33%",
                  }}
                />
              )}
              <Portrait player={p} />
              <h3>
                <span>{parts.join(" ")}</span>
                {surname}
              </h3>
            </div>
            <div className="invitation">
              {extra ? <div className="afterClass">
                <button onClick={() => router.push("/learn/philidor/practice")}>
                  <BookOpen/><span>Think like Philidor<small>3 positions from his games</small></span><ChevronRight/>
                </button>
                <button onClick={() => router.push("/learn/philidor/practice?mode=maia")}>
                  <UsersRound/><span>Play against Maia<small>The Philidor Defence</small></span><ChevronRight/>
                </button>
                <button className="startOver" onClick={() => router.push("/learn/philidor?start=beginning")}>Replay lesson</button>
              </div> : <>
              <p>{p.bio}</p>
              <div className="choices">
                <div className="lessonEntry">
                  <button className="primary" onClick={() => openPlayer(p)}>
                    <Play aria-hidden />
                    {action}
                  </button>
                  {partial && (
                    <progress
                      aria-label="Lesson progress"
                      value={partial.reached}
                      max={partial.total}
                    />
                  )}
                </div>
                {p.id==="philidor" && live.includes(p.id) && <button className="startOver" onClick={()=>router.push("/learn/philidor/practice")}>Practice</button>}
                {partial && (
                  <button className="startOver" onClick={() => router.push("/learn/" + p.id + "?start=beginning")}>
                    Start over
                  </button>
                )}
              </div>
              </>}
            </div>
          </div>
        );
      }
    }
  }
  return (
    <div className="ylArchive">
      <div className="archiveFrame">
        <div className="timeline">
          <Thread />
          {curriculum.map((era, e) => (
            <section
              key={era.name}
              data-era={e + 1}
              className={era.players[0].style}
            >
              <h2>{era.name}</h2>
              {era.players.map((p, j) => {
                const left = p.x < 50,
                  phil = p.id === "philidor";
                const diagrams = phil
                  ? era.openings
                  : j === 0
                    ? [era.openings[0]]
                    : j === era.players.length - 1
                      ? [era.openings[1]]
                      : [];
                const style = {
                  "--center": p.x + "%",
                  "--a": (left ? -3 : 3) + "deg",
                  "--m": (left ? 32 : 68) + "%",
                  "--z": (left ? 77 : 23) + "%",
                } as CSSProperties;
                return (
                  <div
                    key={p.id}
                    data-player={p.id}
                    className={`stop ${p.style} ${phil ? "play" : ""}`}
                    style={style}
                  >
                    <button
                      className="entryButton"
                      onClick={() => portrait(p)}
                      aria-label={p.name}
                    >
                      {phil && finished(p.id) && <span className="studyStack" aria-hidden><BookOpen/><UsersRound/></span>}
                      <span className="paper">
                        <Portrait player={p} />
                        <b>{p.name}</b>
                      </span>
                      <i className="pin" />
                      {live.includes(p.id) && (
                        <i className="launchStudy">
                          {finished(p.id) ? "✓" : "▶"}
                        </i>
                      )}
                    </button>
                    {showOpenings &&
                      diagrams.map((o, k) => {
                        const right = phil ? k === 1 : left;
                        return (
                          <button
                            key={o.title}
                            className="opening"
                            aria-label={"Explore " + o.title}
                            onClick={() =>
                              setPanel({ type: "opening", opening: o })
                            }
                            style={
                              {
                                "--place": (right ? 85 : 15) + "%",
                                "--art": (right ? 82 : 18) + "%",
                                "--turn": (right ? 3 : -3) + "deg",
                              } as CSSProperties
                            }
                          >
                            <Diagram position={o.position} />
                            <strong>{o.title}</strong>
                          </button>
                        );
                      })}
                    <button
                      className={"postmark " + (left ? "before" : "after")}
                      aria-label={"Study from " + p.year}
                      onClick={() => portrait(p)}
                    >
                      <span>{p.year}</span>
                    </button>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </div>
      <footer className="archiveLinks">
        <DashboardFooterLinks />
        <button id="credits" onClick={() => setPanel({ type: "credits" })}>
          Credits
        </button>
      </footer>
      <dialog
        ref={dialog}
        id="detail"
        aria-label={
          panel && "player" in panel
            ? panel.player.name
            : panel?.type || "Journey"
        }
        onCancel={close}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <button aria-label="Close" className="x" onClick={close}>
          <X size={20} />
        </button>
        {content()}
      </dialog>
    </div>
  );
}
