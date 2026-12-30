import { useState, type CSSProperties } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  type LucideIcon,
} from "lucide-react";
import curriculum from "@/components/dashboard/journey/curriculum.json";
import pieces from "@/components/dashboard/journey/pieces.json";
import type { Style } from "./styles";
import "./archive-menu.css";

const players = curriculum.flatMap((e) => e.players);
const image = (n: number) => "url(/journey/" + players[n].id + ".webp)";
const surname = (n: number) => players[n].name.split(" ").at(-1);
const short = (n: number) =>
  curriculum[n].name
    .replace("Computer and modern era", "Modern").replace(" era", "")
    .replace("World championship rivalries", "Rivalries");
const symbols = ["k", "p", "n", "b", "q", "r", "k"] as const;
type Props = {
  style: Style;
  current: number;
  era: number;
  jump: (n: number) => void;
  items: readonly (readonly [string, LucideIcon, string])[];
  dismiss: () => void;
};
export function ArchiveMenu({
  style,
  current,
  era,
  jump,
  items,
  dismiss,
}: Props) {
  const [group, open] = useState(1);
  const player = players[current];
  function link(i: number) {
    const [label, Icon, href] = items[i];
    return (
      <a
        key={href}
        href={href}
        aria-label={label}
        aria-current={i === 0 ? "page" : undefined}
        onClick={dismiss}
      >
        {style === "notation" ? (
          <svg
            className="figurine"
            viewBox="0 0 60 60"
            aria-hidden
            fill="currentColor"
            stroke="#1e1916"
            strokeWidth="2"
            dangerouslySetInnerHTML={{ __html: pieces[symbols[i]] }}
          />
        ) : (
          <Icon aria-hidden />
        )}
        <span>{label}</span>
      </a>
    );
  }
  function move(direction: number) {
    const next = current + direction;
    return (
      <button
        aria-label={direction === 1 ? "Next master" : "Previous master"}
        disabled={!players[next]}
        onClick={() => jump(next)}
      >
        {direction === 1 ? <ChevronRight /> : <ChevronLeft />}
      </button>
    );
  }
  const controls = (
    <div className="browse">
      {move(-1)}
      <button onClick={() => jump(current)}>{surname(current)}</button>
      {move(1)}
    </div>
  );
  return (
    <>
      {style === "cameo" && (
        <div className="cameoHead">
          <button
            aria-label={player.name}
            onClick={() => jump(current)}
            style={{ backgroundImage: image(current) }}
          />
          <time>{player.year}</time>
          {controls}
        </div>
      )}
      {style === "vista" && (
        <button
          className="windowArt"
          onClick={() => jump(current)}
          style={{
            backgroundPosition:
              (era % 2) * 100 + "% " + (Math.floor(era / 2) % 2) * 100 + "%",
          }}
        >
          <time>{player.year}</time>
          <span>{short(era)}</span>
        </button>
      )}
      {style === "cinema" && (
        <div className="film">
          <div>
            {[-1, 0, 1].map((d) =>
              players[current + d] ? (
                <button
                  key={d}
                  aria-label={players[current + d].name}
                  style={{ backgroundImage: image(current + d) }}
                  onClick={() => jump(current + d)}
                />
              ) : (
                <i key={d} />
              ),
            )}
          </div>
          {controls}
        </div>
      )}
      {style === "deck" && (
        <div className="fan">
          <div>
            {[-2, -1, 0, 1, 2].map((d) => {
              const n = (current + d + players.length) % players.length;
              return (
                <button
                  key={n}
                  aria-label={players[n].name}
                  title={players[n].name}
                  style={
                    {
                      "--angle": d * 9 + "deg",
                      "--offset": d * 16 + "px",
                      zIndex: 3 - Math.abs(d),
                    } as CSSProperties
                  }
                  onClick={() => jump(n)}
                >
                  <i style={{ backgroundImage: image(n) }} />
                  {players[n].year}
                </button>
              );
            })}
          </div>
          {controls}
        </div>
      )}
      {style === "atlas" && (
        <div className="map">
          {curriculum.map((e, n) => (
            <button
              key={e.name}
              aria-label={e.name}
              aria-current={era === n ? "location" : undefined}
              onClick={() => jump(players.indexOf(e.players[0]))}
            >
              <time>{e.players[0].year}</time>
              <i />
              {short(n)}
            </button>
          ))}
        </div>
      )}
      {style === "folio" ? (
        <div className="folders">
          {["Journey", "Practice", "Workspace"].map((title, n) => (
            <section key={title}>
              <button
                aria-expanded={group === n}
                onClick={() => open(group === n ? -1 : n)}
              >
                {title}
                <ChevronDown size={17} />
              </button>
              {group === n && (
                <div>
                  {[[0], [1, 2, 3, 4], [5, 6]][n].map(link)}
                  {n === 0 && (
                    <button
                      className="returnHere"
                      onClick={() => jump(current)}
                    >
                      {surname(current)} · {player.year}
                    </button>
                  )}
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="destinations">{items.map((_, i) => link(i))}</div>
      )}
    </>
  );
}
