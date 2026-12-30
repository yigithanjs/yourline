"use client";

import { useEffect, useRef, useState } from "react";
import { Heart, Play, Square, Shuffle } from "lucide-react";
import groups from "@/public/journey/reactions/george.json";
import "./room.css";

const key = "yourline.george.favorites";
const takes = ["a", "b"];
export default function Room() {
  const [category, choose] = useState(0);
  const [active, show] = useState("");
  const [favorites, select] = useState<string[]>([]);
  const [failed, error] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  const last = useRef("");
  const version = useRef(0);
  const group = groups[category];
  const choices = group.lines.flatMap((line) =>
    takes.map((t) => line.id + "-" + t),
  );
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(saved))
        select(saved.filter((v) => typeof v === "string"));
    } catch {}
  }, []);
  function favorite(id: string) {
    const next = favorites.includes(id)
      ? favorites.filter((f) => f !== id)
      : [...favorites, id];
    select(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  function stop() {
    version.current++;
    player.current?.pause();
    show("");
    error(false);
  }
  function play(id: string) {
    stop();
    if (id === active) return;
    const a = player.current!;
    const v = version.current;
    a.src = "/journey/reactions/" + id + ".mp3";
    last.current = id;
    show(id);
    void a.play().catch(() => {
      if (version.current === v) {
        error(true);
        show("");
      }
    });
  }
  function random() {
    const options = choices.filter((id) => id !== last.current);
    play(options[Math.floor(Math.random() * options.length)]);
  }
  return (
    <main className="voiceRoom">
      <audio
        ref={player}
        onEnded={() => show("")}
        onError={() => {
          error(true);
          show("");
        }}
      />
      <section>
        <h1>George</h1>
        <nav aria-label="Teaching moment">
          {groups.map((item, n) => (
            <button
              key={item.title}
              aria-pressed={category === n}
              onClick={() => {
                stop();
                choose(n);
              }}
            >
              {item.title}
            </button>
          ))}
        </nav>
        <div className="voiceNote">
          <p>{group.note}</p>
          <button
            aria-label="Play a different variation"
            title="Play a different variation"
            onClick={random}
          >
            <Shuffle size={18} />
          </button>
        </div>
        {group.lines.map((line) => (
          <div className="lineTake" key={line.id}>
            <p>{line.text}</p>
            <div className="takes">
              {takes.map((t) => {
                const id = line.id + "-" + t;
                const chosen = favorites.includes(id);
                const label = line.text + " Take " + t.toUpperCase();
                return (
                  <div key={id}>
                    <button
                      className="hear"
                      aria-label={(active === id ? "Stop " : "Play ") + label}
                      aria-pressed={active === id}
                      onClick={() => play(id)}
                    >
                      {active === id ? (
                        <Square size={13} fill="currentColor" />
                      ) : (
                        <Play size={13} fill="currentColor" />
                      )}
                      {t.toUpperCase()}
                    </button>
                    <button
                      aria-pressed={chosen}
                      aria-label={"Favorite " + label}
                      onClick={() => favorite(id)}
                    >
                      <Heart
                        size={16}
                        fill={chosen ? "currentColor" : "none"}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {failed && <p role="alert">Couldn’t play this clip. Try again.</p>}
      </section>
    </main>
  );
}
