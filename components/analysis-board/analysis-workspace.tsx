"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { makePgn } from "chessops/pgn";
import { AnalysisBoardClient } from "./analysis-board-client";
import { VariantBoard } from "./variant-board";
import {
  gameTitle,
  indexGame,
  readBook,
  variantName,
  variants,
  type RecordGame,
} from "@/lib/analysis-book";
import {
  exportAnalysisBoardPgn,
  importAnalysisBoardPgn,
} from "@/lib/analysis-board-pgn";
import type { Study } from "@/lib/course/analysis";
import type { AnalysisSnapshot } from "@/lib/analysis-board-storage";

type Chapter = {
  game: RecordGame;
  study?: Study;
  point?: string;
  orientation?: "white" | "black";
  error?: string;
};
function prepare(chapter: Chapter, index: number) {
  const game = chapter.game;
  const name = variantName(game);
  const { tree } = indexGame(game);
  if (name === "Standard" && !chapter.study) {
    const parsed = importAnalysisBoardPgn({
      rootFen: tree.rootFen,
      pgnText: makePgn(game),
    });
    if (parsed.warnings.length) throw Error("Check this game's variations.");
    chapter.study = {
      ...parsed,
      headers: Object.fromEntries(game.headers),
      title: gameTitle(game, index),
      rootFen: tree.rootFen,
      cursor: { kind: "mainline", ply: parsed.mainlineMoves.length },
      engineEnabled: false,
      orientation:
        game.headers.get("Orientation")?.toLowerCase() === "black"
          ? "black"
          : "white",
    };
  }
}
function download(chapters: Chapter[]) {
  const text = chapters
    .map(({ game, study }) =>
      study ? exportAnalysisBoardPgn(study) : makePgn(game),
    )
    .join("\n\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: "application/x-chess-pgn" }),
  );
  link.download = "yourline-games.pgn";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function AnalysisWorkspace() {
  const query = useSearchParams();
  return <Workspace key={query.toString()} />;
}
function Workspace() {
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [closed, setClosed] = useState(false);
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const previous = useRef<Study | undefined>(undefined);
  const chapter = closed ? undefined : chapters[index];
  const retain = useCallback(
    (study: Study) => {
      if (chapter) chapter.study = study;
      else previous.current = study;
    },
    [chapter],
  );
  const load = useCallback((items: Chapter[]) => {
    prepare(items[0], 0);
    setClosed(false);
    setChapters(items);
    setIndex(0);
    setMessage("");
    setRevision((v) => v + 1);
  }, []);
  const open = useCallback(
    (text: string, force = false) => {
      const games = readBook(text);
      if (!force && games.length === 1 && variantName(games[0]) === "Standard")
        return false;
      load(games.map((game) => ({ game })));
      return true;
    },
    [load],
  );
  const restore = useCallback(
    (saved: AnalysisSnapshot) => {
      if (saved.variantStudy)
        load([
          {
            game: readBook(saved.variantStudy.pgn)[0],
            point: saved.variantStudy.point,
            orientation: saved.orientation,
          },
        ]);
    },
    [load],
  );
  const controls = useMemo(
    () => (
      <div className="bookTools">
        <label>
          Open PGN file
          <input
            type="file"
            accept=".pgn,.txt,application/x-chess-pgn"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 4000000)
                  throw Error("Choose a file under 4 MB.");
                open(await file.text(), true);
              } catch (err) {
                setMessage(String(err));
              }
            }}
          />
        </label>
        <details>
          <summary>New variant board</summary>
          <div>
            {variants.map((v) => (
              <button
                type="button"
                key={v}
                onClick={() => {
                  const fen =
                    v === "Chess960"
                      ? '[FEN "bnnrkrqb/pppppppp/8/8/8/8/PPPPPPPP/BNNRKRQB w FDfd - 0 1"]\n'
                      : "";
                  try {
                    open('[Variant "' + v + '"]\n' + fen + "\n*", true);
                  } catch (err) {
                    setMessage(String(err));
                  }
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </details>
      </div>
    ),
    [open],
  );
  const book = useMemo(
    () => ({ open, controls, restore }),
    [open, controls, restore],
  );
  function choose(i: number) {
    try {
      prepare(chapters[i], i);
      setIndex(i);
      setMessage("");
    } catch (err) {
      setMessage("Game " + (i + 1) + " could not be opened. " + String(err));
    }
  }
  return (
    <>
      {closed && (
        <div className="bookNav">
          <button onClick={() => setClosed(false)}>
            Return to{" "}
            {chapters.length > 1
              ? "collection"
              : gameTitle(chapters[index].game, index)}
          </button>
        </div>
      )}
      {chapter && (
        <div className="bookNav">
          <button
            onClick={() => {
              setClosed(true);
              setMessage("");
              setRevision((v) => v + 1);
            }}
          >
            ← Board
          </button>
          {chapters.length > 1 ? (
            <>
              <button
                aria-label="Previous game"
                disabled={!index}
                onClick={() => choose(index - 1)}
              >
                ‹
              </button>
              <details key={index}>
                <summary>
                  {index + 1} / {chapters.length} ·{" "}
                  {gameTitle(chapter.game, index)}
                </summary>
                <div>
                  {chapters.map(({ game }, i) => (
                    <button key={i} onClick={() => choose(i)}>
                      {i + 1}. {gameTitle(game, i)} ·{" "}
                      {game.headers.get("Variant") || "Standard"}
                    </button>
                  ))}
                </div>
              </details>
              <button
                aria-label="Next game"
                disabled={index === chapters.length - 1}
                onClick={() => choose(index + 1)}
              >
                ›
              </button>
            </>
          ) : (
            <strong>{gameTitle(chapter.game, index)}</strong>
          )}
          <button onClick={() => download(chapters)}>
            {chapters.length > 1 ? "Download all" : "Download PGN"}
          </button>
        </div>
      )}
      {message && (
        <div role="alert" className="bookError">
          {message}
          <button onClick={() => setMessage("")}>Dismiss</button>
        </div>
      )}
      {chapter && !chapter.study ? (
        <VariantBoard
          key={revision + "-" + index}
          chapter={chapter}
          controls={controls}
          open={open}
        />
      ) : (
        <AnalysisBoardClient
          key={revision + "-" + index + "-" + closed}
          initial={chapter?.study ?? (revision ? previous.current : undefined)}
          book={book}
          retain={retain}
        />
      )}
    </>
  );
}
