"use client";
import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronUp,
  ChevronDown,
  Copy,
  Trash2,
  Plus,
  Play,
} from "lucide-react";
import {
  master,
  masters,
  position,
  blank,
  newLesson,
  parseOpening,
  validate,
  silent,
  marksAt,
  type Lesson,
  type Scene,
  type Branch,
} from "@/lib/course/model";
import philidor from "@/lib/course/philidor.json";
import { BoardThemeProvider } from "@/components/board-theme-provider";
import { ChapterOpening } from "./chapter-opening";
import { Player } from "./player";
import { Board } from "./board";
import "./studio.css";

const endpoint = "/api/course/admin";
async function request(path = "", value?: unknown) {
  const response = await fetch(
    endpoint + path,
    value === undefined
      ? {}
      : value instanceof File
        ? {
            method: "POST",
            headers: { "Content-Type": "audio/mpeg" },
            body: value,
          }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(value),
          },
  );
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Request failed");
  return data;
}
type Account = {
  id: string;
  email: string;
  owner: boolean;
  confirmed: boolean;
  editor: boolean;
  last?: string;
};
function Accounts() {
  const [users, load] = useState<Account[]>([]),
    [page, go] = useState(1),
    [more, morePages] = useState(false),
    [note, status] = useState("Loading accounts…"),
    [refresh, reload] = useState(0);
  useEffect(() => {
    let active = true;
    request("?users=" + page)
      .then((data) => {
        if (active) {
          load(data.users);
          morePages(data.next);
          status("");
        }
      })
      .catch((e) => status(e.message));
    return () => {
      active = false;
    };
  }, [page, refresh]);
  return (
    <div className="accounts">
      <h1>People</h1>
      <p>
        Editors can prepare lessons and upload narration. Only the owner can
        publish or manage access.
      </p>
      {users.map((u) => (
        <div key={u.id}>
          <div>
            {u.email}
            <br />
            <small>
              {u.last
                ? "Last sign-in " + new Date(u.last).toLocaleDateString()
                : "No sign-in yet"}
            </small>
          </div>
          {u.owner ? (
            "Owner"
          ) : !u.confirmed ? (
            "Unconfirmed"
          ) : (
            <button
              onClick={async () => {
                if (
                  !confirm(
                    (u.editor
                      ? "Remove editor access for "
                      : "Grant editor access to ") +
                      u.email +
                      "?",
                  )
                )
                  return;
                try {
                  await request("", {
                    action: "editor",
                    id: u.id,
                    enable: !u.editor,
                  });
                  reload(refresh + 1);
                } catch (e) {
                  status((e as Error).message);
                }
              }}
            >
              {u.editor ? "Remove editor access" : "Make editor"}
            </button>
          )}
        </div>
      ))}
      <p role="status">{note}</p>
      <button disabled={page === 1} onClick={() => go(page - 1)}>
        Previous
      </button>
      {page}
      <button disabled={!more} onClick={() => go(page + 1)}>
        Next
      </button>
    </div>
  );
}
type Access = "local" | "editor" | "owner";
export function Studio({ access }: { access: Access }) {
  const [id, pick] = useState("philidor"),
    [users, people] = useState(false);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("yourline.studio.master");
      if (saved && master(saved)) pick(saved);
    } catch {}
  }, []);

  return (
    <div className="editor">
      <BoardThemeProvider />
      <header>
        <Link href="/dashboard" aria-label="Return to path">
          <ArrowLeft size={19} />
        </Link>
        <h1>Course Studio</h1>
        <select
          aria-label="Master"
          value={id}
          onChange={(e) => {
            pick(e.target.value);
            people(false);
            try {
              sessionStorage.setItem("yourline.studio.master", e.target.value);
            } catch {}
          }}
        >
          {masters.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {access === "owner" && (
          <button onClick={() => people(!users)}>
            {users ? "Lessons" : "People"}
          </button>
        )}
        {access === "local" && <small>Local drafts only</small>}
      </header>
      {users ? <Accounts /> : <Writer key={id} id={id} access={access} />}
    </div>
  );
}
type Versions = {
  draft: Lesson | null;
  live: Lesson | null;
  previous: Lesson | null;
};
function Writer({ id, access }: { id: string; access: Access }) {
  const [data, load] = useState<Versions>(),
    [err, error] = useState("");
  useEffect(() => {
    let active = true;
    const start =
      access === "local"
        ? Promise.resolve({
            draft: null,
            live: id === "philidor" ? validate(philidor) : null,
            previous: null,
          })
        : request("?id=" + id);
    start
      .then((d) => {
        if (active) load(d);
      })
      .catch((e) => error(e.message));
    return () => {
      active = false;
    };
  }, [id, access]);
  if (!data) return <p className="accounts">{err || "Opening lesson…"}</p>;
  return <Edit id={id} versions={data} access={access} />;
}
function Edit({
  id,
  versions,
  access,
}: {
  id: string;
  versions: Versions;
  access: Access;
}) {
  const key = "yourline.studio.v1." + access + "." + id;
  const fallback = versions.draft || versions.live || newLesson(id);
  const [lesson, save] = useState<Lesson>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") || fallback;
    } catch {
      return fallback;
    }
  });
  const [index, go] = useState(0),
    [preview, view] = useState<number | "lesson" | "opening" | null>(null),
    [note, status] = useState(""),
    [busy, wait] = useState(false);
  const [live, release] = useState(versions.live),
    [previous, archive] = useState(versions.previous),
    [draft, remember] = useState(versions.draft);
  const [revision, reset] = useState(0);
  const scenes = lesson.scenes,
    s = scenes[index];
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(lesson));
    } catch {
      status("Could not save in this browser. Export a copy.");
    }
  }, [lesson, key]);
  function update(patch: Partial<Lesson>) {
    status("");
    save({ ...lesson, ...patch });
  }
  function change(patch: Partial<Scene>) {
    update({
      scenes: scenes.map((x, n) => (n === index ? { ...s, ...patch } : x)),
    });
  }
  function replace(next: Lesson) {
    if (next.id !== id) throw Error("Select the matching master first.");
    if (confirm("Replace this browser draft?")) {
      save(next);
      go(0);
      reset(revision + 1);
      status("Loaded into the editor.");
    }
  }
  function insert(scene: Scene) {
    const list = scenes.slice();
    list.splice(index + 1, 0, scene);
    update({ scenes: list });
    go(index + 1);
  }
  function reorder(d: number) {
    const list = scenes.slice();
    list.splice(index, 1);
    list.splice(index + d, 0, s);
    update({ scenes: list });
    go(index + d);
  }
  function check(fn: (v: Lesson) => void) {
    try {
      fn(validate(lesson));
    } catch (e) {
      status((e as Error).message);
    }
  }
  async function send(action: string, item: Lesson) {
    if (
      action !== "draft" &&
      !confirm(
        (action === "publish"
          ? "Publish the current lesson for "
          : "Restore the default path for ") +
          master(id)?.name +
          "?",
      )
    )
      return;
    wait(true);
    try {
      await request("", { action, lesson: item, base: live });
      if (action === "draft") remember(item);
      else {
        archive(live);
        release(
          action === "publish"
            ? item
            : id === "philidor"
              ? validate(philidor)
              : null,
        );
      }
      status(
        action === "draft"
          ? "Saved shared draft."
          : action === "publish"
            ? "Published on the path."
            : "Restored default.",
      );
    } catch (e) {
      status((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (preview === "opening" && lesson.intro) return <OpeningPreview lesson={lesson} close={()=>view(null)}/>;
  if (preview !== null)
    return (
      <div className="previewFull">
        <Player lesson={lesson} start={typeof preview === "number" ? preview : 0} opening={preview === "lesson" ? "full" : "skip"} close={() => view(null)} />
      </div>
    );
  return (
    <>
      <div className="studioBar">
        <input
          aria-label="Lesson title"
          value={lesson.title}
          onChange={(e) => update({ title: e.target.value })}
        />
        <button onClick={() => check(() => view(index))}>
          <Play size={15} />
          From here
        </button>
        <button className="go" onClick={() => check(() => view("lesson"))}>
          Preview
        </button>
        {access !== "local" && (
          <button
            disabled={busy}
            onClick={() => check((v) => send("draft", v))}
          >
            Save shared draft
          </button>
        )}
        {access === "owner" && (
          <button
            disabled={busy}
            onClick={() => check((v) => send("publish", v))}
          >
            Publish
          </button>
        )}
      </div>
      <div className="message" role="status">
        {note || "Changes saved in this browser"}
      </div>
      <div className="studioGrid">
        <aside>
          {lesson.intro && <button onClick={()=>view("opening")}><Play size={15}/> Preview opening</button>}
          <div className="sceneList">
            {scenes.map((item, n) => (
              <button key={n} aria-current={index === n} onClick={() => go(n)}>
                <small>{String(n + 1).padStart(2, "0")}</small>
                {item.label || "Untitled"}
              </button>
            ))}
          </div>
          <button
            onClick={() =>
              insert({
                ...blank(),
                side: s.side,
                fen: position(s.fen, s.line).fen(),
              })
            }
          >
            <Plus size={15} />
            Add scene
          </button>
          <div className="editTools">
            <button
              title="Move up"
              disabled={!index}
              onClick={() => reorder(-1)}
            >
              <ChevronUp />
            </button>
            <button
              title="Move down"
              disabled={index === scenes.length - 1}
              onClick={() => reorder(1)}
            >
              <ChevronDown />
            </button>
            <button
              title="Duplicate"
              onClick={() => insert({ ...s, checkpoint: undefined })}
            >
              <Copy />
            </button>
            <button
              title="Remove scene"
              disabled={scenes.length === 1}
              onClick={() => {
                if (confirm("Remove this scene?")) {
                  update({ scenes: scenes.filter((_, n) => n !== index) });
                  go(Math.max(0, index - 1));
                  reset(revision + 1);
                }
              }}
            >
              <Trash2 />
            </button>
          </div>
          <details>
            <summary>Files & versions</summary>
            <button
              onClick={() => {
                const a = document.createElement("a");
                a.download = id + ".json";
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(lesson, null, 2)], {
                    type: "application/json",
                  }),
                );
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              Export lesson
            </button>
            <label className="file">
              Import lesson
              <input
                hidden
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file)
                    try {
                      replace(validate(JSON.parse(await file.text())));
                    } catch (e) {
                      status((e as Error).message);
                    }
                }}
              />
            </label>
            <label className="file">
              {lesson.intro ? "Replace opening" : "Import opening"}
              <input hidden type="file" accept=".json" onChange={async (event) => {
                const file=event.target.files?.[0];
                event.target.value="";
                if (!file) return;
                try {
                  const data=JSON.parse(await file.text());
                  const intro=parseOpening(data.intro ?? data);
                  update({intro});
                  status("Opening loaded. Preview to watch from the beginning.");
                } catch (e) {
                  status((e as Error).message);
                }
              }}/>
            </label>
            {draft && (
              <button onClick={() => replace(draft)}>Load shared draft</button>
            )}
            {live && (
              <button onClick={() => replace(live)}>Load published</button>
            )}
            {previous && (
              <button onClick={() => replace(previous)}>
                Previous release
              </button>
            )}
            {live && access === "owner" && (
              <button disabled={busy} onClick={() => send("withdraw", live)}>
                Restore default path
              </button>
            )}
            <label>
              Sources
              <textarea
                value={lesson.sources}
                onChange={(e) => update({ sources: e.target.value })}
              />
            </label>
          </details>
        </aside>
        <SceneEditor
          key={revision + "-" + index}
          id={id}
          s={s}
          change={change}
          status={status}
          access={access}
        />
      </div>
    </>
  );
}
function SceneEditor({
  id,
  s,
  change,
  status,
  access,
}: {
  id: string;
  s: Scene;
  change: (patch: Partial<Scene>) => void;
  status: (msg: string) => void;
  access: Access;
}) {
  const [alt, select] = useState(-1),
    [word, cue] = useState(0),
    [ply, seek] = useState(s.line.length),
    [source, input] = useState(""),
    [game, load] = useState<string[]>([]),
    [pos, pick] = useState(0);
  const branch = s.branches[alt],
    item = branch || s,
    line = item.line.slice(0, ply),
    chess = position(s.fen, line);
  const voice = useRef<HTMLAudioElement>(null);
  function patch(delta: Partial<Branch>) {
    if (!branch) change(delta);
    else
      change({
        branches: s.branches.map((b, i) =>
          i === alt ? { ...b, ...delta } : b,
        ),
      });
  }
  function record(m: string) {
    if (s.mode === "talk") change({ mode: "show", line: [m] });
    else patch({ line: [...line, m] });
    seek(line.length + 1);
  }
  function setPosition(fen: string) {
    try {
      const ch = new Chess(fen);
      if (
        (s.line.length || s.branches.length || s.cues.length) &&
        !confirm("Replace the position and clear its lines and drawings?")
      )
        return;
      change({
        fen: ch.fen(),
        side: ch.turn() === "w" ? "white" : "black",
        line: [],
        branches: [],
        cues: [],
        replyBook: undefined,
      });
      select(-1);
      seek(0);
      cue(0);
    } catch {
      status("Invalid position. Paste a full FEN.");
    }
  }
  function parseGame(pgn: string) {
    try {
      const ch = new Chess();
      ch.loadPgn(pgn);
      const moves = ch.history({ verbose: true });
      if (!moves.length) throw Error();
      load([moves[0].before, ...moves.map((m) => m.after)]);
      pick(0);
    } catch {
      status("Could not read this PGN. Paste one game with legal moves.");
    }
  }
  const marks = marksAt(item.cues, word);
  const tokens = item.text.trim().split(/\s+/);
  function draw(next: typeof marks) {
    patch({
      cues: [
        ...item.cues.filter((c) => c.word !== word),
        { word, marks: next },
      ].sort((a, b) => a.word - b.word),
    });
  }
  const last = chess.history({ verbose: true }).at(-1);
  return (
    <>
      <div className="studioBoard">
        <Board
          fen={game.length ? game[pos] : chess.fen()}
          side={s.side}
          last={!game.length && last ? last.from + last.to : undefined}
          marks={game.length ? [] : marks}
          onMove={game.length ? undefined : record}
          onDraw={game.length ? undefined : draw}
        />
        {game.length ? (
          <div>
            <label>
              Half-move {pos} / {game.length - 1}
              <input
                type="range"
                min="0"
                max={game.length - 1}
                value={pos}
                onChange={(e) => pick(+e.target.value)}
              />
            </label>
            <button
              className="go"
              onClick={() => {
                setPosition(game[pos]);
                load([]);
              }}
            >
              Use position
            </button>
            <button onClick={() => load([])}>Cancel</button>
          </div>
        ) : (
          <>
            <div className="lineStrip">
              <button aria-current={ply === 0} onClick={() => seek(0)}>
                Start
              </button>
              {item.line.map((san, n) => (
                <button
                  key={n}
                  aria-current={ply === n + 1}
                  onClick={() => seek(n + 1)}
                >
                  {san}
                </button>
              ))}
              <button
                disabled={!item.line.length}
                onClick={() => {
                  patch({ line: item.line.slice(0, -1) });
                  seek(item.line.length - 1);
                }}
              >
                Undo
              </button>
            </div>
            <small>
              Play both sides to record. Right-drag for an arrow, right-click
              for a circle.
            </small>
            <details>
              <summary>Set position</summary>
              {master(id)!.moves && (
                <button onClick={() => parseGame(master(id)!.moves)}>
                  Browse {master(id)!.game}
                </button>
              )}
              <textarea
                aria-label="FEN or PGN"
                placeholder="Paste a FEN or a game in PGN"
                value={source}
                onChange={(e) => input(e.target.value)}
              />
              <button onClick={() => setPosition(source.trim())}>
                Use FEN
              </button>
              <button onClick={() => parseGame(source)}>Browse PGN</button>
              <button onClick={() => setPosition(new Chess().fen())}>
                Starting position
              </button>
            </details>
          </>
        )}
      </div>
      <div className="authoring">
        <input
          aria-label="Scene title"
          value={s.label}
          onChange={(e) => change({ label: e.target.value })}
        />
        <div className="modeRow">
          {(["talk", "show", "play"] as const).map((mode, i) => (
            <button
              key={mode}
              aria-pressed={s.mode === mode}
              onClick={() => {
                if (s.mode === mode) return;
                if (
                  (s.branches.length || (mode === "talk" && s.line.length)) &&
                  !confirm("Changing type clears incompatible lines. Continue?")
                )
                  return;
                change({
                  mode,
                  branches: [],
                  line: mode === "talk" ? [] : s.line,
                  side:
                    mode === "play"
                      ? new Chess(s.fen).turn() === "w"
                        ? "white"
                        : "black"
                      : s.side,
                });
                select(-1);
                seek(mode === "talk" ? 0 : s.line.length);
                cue(0);
              }}
            >
              {["Explain", "Demonstrate", "Your line"][i]}
            </button>
          ))}
        </div>
        {s.mode === "play" && (
          <>
            <select
              aria-label="Recorded response"
              value={alt}
              onChange={(e) => {
                const n = +e.target.value;
                select(n);
                seek((s.branches[n] || s).line.length);
                cue(0);
              }}
            >
              <option value={-1}>Main line</option>
              {s.branches.map((b, i) => (
                <option key={i} value={i}>
                  Alternative {i + 1} · {b.line.join(" ")}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                const prefix = line.slice(0, ply - (ply % 2));
                change({
                  branches: [
                    ...s.branches,
                    { ...silent(), line: prefix, retry: false },
                  ],
                });
                select(s.branches.length);
                seek(prefix.length);
                cue(0);
              }}
            >
              + Alternative from here
            </button>
            {branch && (
              <>
                <button
                  onClick={() => {
                    change({
                      branches: s.branches.filter((_, n) => n !== alt),
                    });
                    select(-1);
                    seek(s.line.length);
                    cue(0);
                  }}
                >
                  Remove
                </button>
              </>
            )}
          </>
        )}
        <label>
          {branch
            ? "Coach response"
            : s.mode === "play"
              ? "Question"
              : "Narration"}
          <textarea
            value={item.text}
            rows={4}
            onChange={(e) => {
              patch({ text: e.target.value, audio: "", times: [] });
              cue(0);
            }}
          />
        </label>
        {item.audio && (
          <>
            <audio controls ref={voice} src={item.audio} />
            <small>Editing the script detaches this recording.</small>
          </>
        )}
        {access !== "local" && (
          <label className="file">
            Attach MP3
            <input
              hidden
              type="file"
              accept="audio/mpeg"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 4194304)
                  return status("Maximum audio size is 4 MB.");
                try {
                  const result = await request("", file);
                  patch({ audio: result.audio, times: [] });
                } catch (e) {
                  status((e as Error).message);
                }
              }}
            />
          </label>
        )}
        <details>
          <summary>Timed drawings · {item.cues.length}</summary>
          <small>
            Select a word and draw on the board. Each change replaces the
            preceding marks.
          </small>
          <div className="wordStrip">
            {tokens.map((t, n) => (
              <button
                className={item.cues.some((c) => c.word === n) ? "marked" : ""}
                aria-current={word === n}
                key={n}
                onClick={() => {
                  cue(n);
                  const a = voice.current;
                  if (a && Number.isFinite(a.duration)) {
                    a.pause();
                    a.currentTime =
                      item.times[n] ?? (a.duration * n) / tokens.length;
                  }
                }}
              >
                {t || "Start"}
              </button>
            ))}
          </div>
          {item.audio && (
            <button
              onClick={() => {
                const a = voice.current;
                if (!a || !Number.isFinite(a.duration)) return;
                const current = a.currentTime;
                const times = tokens.map(
                  (_, i) => item.times[i] ?? (i * a.duration) / tokens.length,
                );
                times.forEach((t, i) => {
                  times[i] =
                    i === word
                      ? current
                      : i < word
                        ? Math.min(t, current)
                        : Math.max(t, current);
                });
                patch({ times });
              }}
            >
              Sync selected word to audio
            </button>
          )}
          <button onClick={() => draw([])}>Clear here</button>
          <button
            onClick={() =>
              patch({ cues: item.cues.filter((c) => c.word !== word) })
            }
          >
            Delete cue
          </button>
          <button onClick={() => patch({ cues: [] })}>Clear all</button>
        </details>
        {s.mode === "play" && !branch && (
          <label>
            When they match
            <textarea
              rows={2}
              value={s.success}
              onChange={(e) =>
                change({ success: e.target.value, successAudio: undefined })
              }
            />
          </label>
        )}
        {s.mode === "play" && !branch && s.successAudio && (
          <audio controls src={s.successAudio} />
        )}
        {s.mode === "play" && !branch && access !== "local" && (
          <label className="file">
            Attach match MP3
            <input
              hidden
              type="file"
              accept="audio/mpeg"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 4194304)
                  return status("Maximum audio size is 4 MB.");
                try {
                  const result = await request("", file);
                  change({ successAudio: result.audio });
                } catch (e) {
                  status((e as Error).message);
                }
              }}
            />
          </label>
        )}
        <details>
          <summary>Playback</summary>
          <label>
            <input
              type="checkbox"
              checked={s.side === "black"}
              onChange={() =>
                change({ side: s.side === "black" ? "white" : "black" })
              }
            />{" "}
            Black at the bottom
          </label>
          <label>
            <input
              type="checkbox"
              checked={s.variation}
              onChange={() => change({ variation: !s.variation })}
            />{" "}
            Darken as a variation
          </label>

          {s.mode === "show" && (
            <label>
              Seconds per move · {s.pace / 1000}
              <input
                type="range"
                min={500}
                max={8000}
                step={50}
                value={s.pace}
                onChange={(e) => change({ pace: +e.target.value })}
              />
            </label>
          )}
        </details>
      </div>
    </>
  );
}

function OpeningPreview({lesson,close}:{lesson: Lesson; close:()=>void}) {
  const [muted,mute]=useState(false);
  const [paused,pause]=useState(false);
  return <div className="previewFull">
    <ChapterOpening intro={lesson.intro!} id={lesson.id} name={master(lesson.id)!.name} joined={false}
      muted={muted} mute={mute} paused={paused} pause={pause} auto close={close} done={close}/>
  </div>
}
