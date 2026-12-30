"use client";
import { useState, useEffect } from "react";
import { Journey } from "@/components/dashboard/journey/journey";
import { ProfileDropdown } from "@/components/profile-dropdown";
import {
  Route,
  Swords,
  ScanSearch,
  Files,
  Grid2X2,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  BookOpen,
  Menu,
  X,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
} from "lucide-react";
import curriculum from "@/components/dashboard/journey/curriculum.json";
import "./preview.css";
const items = [
  ["Mastery Path", Route, "#top"],
  ["Daily Set", Sun, "/train/quick-play"],
  ["Rating Sparring", Swords, "/train/rating-sparring"],
  ["Guess the Move", BookOpen, "/train/guess-the-move"],
  ["Review Lab", ScanSearch, "/review-lab"],
  ["Your Games", Files, "/train/your-games"],
  ["Analysis Board", Grid2X2, "/analysis-board"],
] as const;
import { variants, resolveStyle, type Style } from "./styles";
import "./alternatives.css";
import { ArchiveMenu } from "./archive-menu";
const players = curriculum.flatMap((e) => e.players);
function Dial({
  current,
  jump,
}: {
  current: number;
  jump: (n: number) => void;
}) {
  const player = players[current];
  return (
    <div className="instrument">
      <div className="clock">
        <div
          className="hand"
          style={{ transform: "rotate(" + (-140 + 20 * current) + "deg)" }}
        />
        <div
          className="face"
          style={{ backgroundImage: "url(/journey/" + player.id + ".webp)" }}
        />
        {players.map((p, n) => {
          const a = ((n - 7) * Math.PI) / 9;
          return (
            <button
              key={p.id}
              title={p.name + " · " + p.year}
              aria-label={p.name + " " + p.year}
              aria-current={current === n ? "location" : undefined}
              style={{
                left: 50 + 43 * Math.sin(a) + "%",
                top: 50 - 43 * Math.cos(a) + "%",
              }}
              onClick={() => jump(n)}
            >
              {String(n + 1).padStart(2, "0")}
            </button>
          );
        })}
        <output>{player.year}</output>
      </div>
      <div className="readout">
        <button
          aria-label="Previous master"
          disabled={!current}
          onClick={() => jump(current - 1)}
        >
          <ChevronLeft />
        </button>
        {player.name.split(" ").at(-1)}
        <button
          aria-label="Next master"
          disabled={current === players.length - 1}
          onClick={() => jump(current + 1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
export default function Preview({ initial }: { initial: Style }) {
  const [style, choose] = useState<Style>(initial);
  const [collapsed, collapse] = useState(false),
    [mobile, show] = useState(false);
  const [current, focusPlayer] = useState(0);
  const [shelf, openShelf] = useState(true);
  const index = variants.indexOf(style);
  const compact = railCheck();
  function railCheck() {
    return (style === "studio" || style === "dock") && !mobile && !collapsed;
  }
  function jump(n: number) {
    show(false);
    document
      .querySelector('[data-player="' + players[n].id + '"]')
      ?.scrollIntoView({
        block: "center",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  const [era, highlight] = useState(0);
  const rail = (style === "rail" || collapsed) && !mobile;
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll("[data-era]"));
    const stops = Array.from(document.querySelectorAll("[data-player]"));
    function update() {
      let active = 0;
      stops.forEach((s, n) => {
        if (s.getBoundingClientRect().top < innerHeight * 0.48) active = n;
      });
      if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
        active = players.length - 1;
      }
      focusPlayer(active);
      let current = 0;
      sections.forEach((s, i) => {
        if (s.getBoundingClientRect().top < innerHeight * 0.4) current = i;
      });
      highlight(current);
    }
    update();
    window.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [style, collapsed]);
  useEffect(() => {
    const list = document.querySelector<HTMLElement>(".navStudy .shelf");
    const row = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list || !row) return;
    const offset =
      row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (offset < 0 || offset + row.offsetHeight > list.clientHeight) {
      list.scrollTop += offset - (list.clientHeight - row.offsetHeight) / 2;
    }
  }, [current, style, shelf, rail]);
  function change(v: Style) {
    choose(v);
    collapse(false);
    show(false);
    window.history.replaceState(null, "", "?style=" + v);
  }
  return (
    <div
      id="top"
      className={`navStudy ${index >= 10 && !rail ? "archiveStudy" : ""} ${rail ? "rail" : style === "rail" || (mobile && style === "studio") ? "club" : style} ${mobile ? "expanded" : ""}`}
    >
      <button
        className="smallMenu"
        aria-label="Show menu"
        onClick={() => show(true)}
      >
        <Menu />
      </button>
      {mobile && (
        <button
          className="veil"
          aria-label="Dismiss"
          onClick={() => show(false)}
        />
      )}
      <aside>
        <div className="mast">
          <a href="/dashboard" aria-label="Yourline dashboard">
            <svg
              viewBox="0 0 38 44"
              width="34"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
            >
              <path d="M5 38h28M8 33h23C26 26 39 10 16 6L10 2v8L3 21l5 4 10-6C18 25 9 24 8 33Z" />
              <path d="M19 11q11 4 7 17M11 16l3-2" />
            </svg>
            {!rail && !compact && (
              <>
                yourline<i>.</i>
              </>
            )}
          </a>
          {!rail && !compact && (
            <button
              aria-label="Collapse"
              onClick={() => (mobile ? show(false) : collapse(true))}
            >
              {mobile ? <X /> : <PanelLeftClose />}
            </button>
          )}
        </div>
        <nav aria-label="Main navigation">
          {!rail && style === "chronometer" && (
            <Dial current={current} jump={jump} />
          )}
          {!rail && style === "gallery" && (
            <div
              className="exhibit"
              style={{
                backgroundImage:
                  "linear-gradient(0deg,#171412 2%,transparent 85%),url(/journey/" +
                  players[current].id +
                  ".webp)",
              }}
            >
              <button onClick={() => jump(current)}>
                {players[current].year}
                <strong>{players[current].name.split(" ").at(-1)}</strong>
              </button>
              <div>
                {curriculum.map((e, n) => (
                  <button
                    key={e.name}
                    aria-label={e.name}
                    title={e.name}
                    aria-current={n === era ? "location" : undefined}
                    onClick={() =>
                      jump(players.findIndex((p) => p.id === e.players[0].id))
                    }
                  />
                ))}
              </div>
            </div>
          )}
          {index >= 10 && !rail ? (
            <ArchiveMenu
              key={style}
              style={style}
              current={current}
              era={era}
              jump={jump}
              items={items}
              dismiss={() => show(false)}
            />
          ) : (
            items.map(([label, Icon, href], i) => (
              <div key={href}>
                {i === 1 && !rail && style === "club" && (
                  <small>Practice</small>
                )}
                {i === 5 && !rail && style === "club" && (
                  <small>Workspace</small>
                )}
                <a
                  href={href}
                  aria-label={label}
                  aria-current={i === 0 ? "page" : undefined}
                  onClick={() => show(false)}
                >
                  {style === "ledger" && !rail ? <em>0{i + 1}</em> : <Icon />}
                  {rail ? <span>{label}</span> : label}
                  {!rail && !compact && i === 0 && <ChevronRight />}
                </a>
                {style === "library" && !rail && i === 0 && (
                  <>
                    <button
                      className="shelfTitle"
                      aria-expanded={shelf}
                      onClick={() => openShelf(!shelf)}
                    >
                      Masters <ChevronDown size={16} />
                    </button>
                    {shelf && (
                      <div className="shelf">
                        {players.map((p, n) => (
                          <button
                            key={p.id}
                            aria-current={
                              n === current ? "location" : undefined
                            }
                            onClick={() => jump(n)}
                          >
                            <i
                              style={{
                                backgroundImage:
                                  "url(/journey/" + p.id + ".webp)",
                              }}
                            />
                            {p.name.split(" ").at(-1)}
                            <time>{p.year}</time>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {style === "index" && !rail && i === 0 && (
                  <div className="eras">
                    {curriculum.map((e, n) => (
                      <button
                        key={e.name}
                        aria-current={era === n ? "location" : undefined}
                        onClick={() => {
                          show(false);
                          document
                            .querySelector(`[data-era="${n + 1}"]`)
                            ?.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        <em>0{n + 1}</em>
                        {e.name
                          .replace(" era", "")
                          .replace("World championship rivalries", "Rivalries")}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </nav>
        {rail && (
          <button
            className="growMenu"
            aria-label="Expand sidebar"
            onClick={() =>
              style === "rail" ? change("club") : collapse(false)
            }
          >
            <PanelLeftOpen />
          </button>
        )}
        <div className="account">
          <ProfileDropdown
            isCollapsed={rail || compact}
            textVisible={!rail && !compact}
            onNavigate={() => show(false)}
          />
        </div>
      </aside>
      <main>
        <Journey showOpenings />
      </main>
      <div className="switcher" role="group" aria-label="Sidebar prototypes">
        <button
          aria-label="Previous design"
          onClick={() =>
            change(variants[(index + variants.length - 1) % variants.length])
          }
        >
          <ChevronLeft size={17} />
        </button>
        <select
          value={style}
          aria-label="Sidebar design"
          onChange={(e) => change(resolveStyle(e.target.value))}
        >
          {variants.map((v, i) => (
            <option key={v} value={v}>
              {String(i + 1).padStart(2, "0")} ·{" "}
              {v[0].toUpperCase() + v.slice(1)}
            </option>
          ))}
        </select>
        <button
          aria-label="Next design"
          onClick={() => change(variants[(index + 1) % variants.length])}
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  );
}
