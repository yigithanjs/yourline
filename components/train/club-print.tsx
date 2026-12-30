import { useId } from "react";
type Print = "review" | "games" | "atomic" | "crazyhouse";
export function ClubPrint({ kind }: { kind: Print }) {
  const uid = useId().replaceAll(":", ""),
    ink = "#211c18",
    cream = "#f0debf",
    gold = "#d29d61",
    rust = "#b44d31";
  const fill = (name: string) => "url(#" + uid + name + ")";
  return (
    <svg aria-hidden="true" className="duel" viewBox="0 0 560 360">
      <defs>
        <pattern
          id={uid + "hatch"}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0V5" stroke={ink} opacity=".5" strokeWidth="2" />
        </pattern>
        <pattern
          id={uid + "tile"}
          width="52"
          height="52"
          patternUnits="userSpaceOnUse"
        >
          <path fill={cream} d="M0 0h26v26H0zM26 26h26v26H26z" />
        </pattern>
        <g
          id={uid + "pawn"}
          stroke={ink}
          strokeWidth="4"
          strokeLinejoin="round"
        >
          <path d="M-33 8H33Q9 40 42 78H-42Q-9 40-33 8Z" />
          <circle r="31" cy="-20" />
          <rect x="-39" y="9" width="78" height="12" rx="6" />
          <path d="M-53 94V85Q-53 76-40 76H40Q53 76 53 85V94Z" />
          <path
            d="M0 21H26Q12 46 38 74H-2Q17 42 0 21"
            fill={fill("hatch")}
            stroke="none"
          />
        </g>
        <g
          id={uid + "rook"}
          stroke={ink}
          strokeWidth="4"
          strokeLinejoin="round"
        >
          <path d="M-59-70H-32V-48H-12V-70H12V-48H32V-70H59V-23L39-1L47 73H-47L-39-1L-59-23Z" />
          <path
            d="M4-2H39L46 72H-21Q10 57 4-2M-55-24H56L39-2H-40Z"
            fill={fill("hatch")}
            stroke="none"
          />
          <path d="M-56-23H56M-39-3H39M-45 60H45" />
          <path d="M-65 94V83L-49 71H49L65 83V94Z" />
        </g>
      </defs>
      <circle cx="278" cy="172" r="142" fill={rust} />
      <circle cx="278" cy="172" r="142" fill={fill("hatch")} opacity=".32" />
      <g fill={cream}>
        <path d="M103 45l4 18 12 4-12 4-4 18-4-18-12-4 12-4zM456 133l3 12 10 3-10 3-3 12-3-12-10-3 10-3z" />
      </g>
      <path d="M47 305H514" stroke={gold} strokeWidth="3" />
      <path d="M70 314H490L522 340H38Z" fill={fill("tile")} opacity=".35" />
      {kind === "review" ? (
        <g stroke={ink} strokeWidth="4">
          <g transform="rotate(-10 218 200)">
            <rect x="119" y="78" width="219" height="216" rx="4" fill={gold} />
            <rect x="129" y="64" width="219" height="218" fill={cream} />
            <rect x="140" y="75" width="197" height="196" fill={ink} />
            <rect x="140" y="75" width="197" height="196" fill={fill("tile")} />
          </g>
          <g transform="translate(289 153) rotate(-44)">
            <rect x="-12" y="90" width="24" height="54" fill={gold} />
            <rect x="-21" y="126" width="42" height="127" rx="13" fill={rust} />
            <path d="M-20 142H20M-20 233H20M-10 154V222" stroke={gold} />
          </g>
          <circle cx="289" cy="153" r="108" fill={gold} />
          <circle cx="289" cy="153" r="95" fill={ink} />
          <circle
            cx="289"
            cy="153"
            r="88"
            fill="none"
            stroke={cream}
            strokeWidth="1"
          />
          <use
            href={"#" + uid + "rook"}
            transform="translate(289 141) scale(.84)"
            fill={cream}
          />
          <path
            d="M209 110Q228 69 276 64"
            fill="none"
            stroke={cream}
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      ) : kind === "games" ? (
        <g stroke={ink} strokeWidth="4" strokeLinejoin="round">
          <path
            d="M97 306L75 96Q73 83 87 83H181L213 111H423L431 306Z"
            fill={gold}
          />
          {[-10, 9].map((angle, i) => (
            <g
              key={angle}
              transform={
                "translate(" +
                (i ? 235 : 133) +
                " 50) rotate(" +
                angle +
                " 90 135)"
              }
            >
              <rect width="181" height="237" fill={cream} />
              <path
                d="M16 40H163M16 49H163M89 49V190M16 71H163M16 93H163M16 116H163M16 139H163"
                strokeWidth="1.5"
              />
              <path d="M17 23H95M115 23H160" stroke={rust} />
            </g>
          ))}
          <path d="M97 306L134 159Q136 151 148 151H479L441 306Z" fill={gold} />
          <path
            d="M97 306L134 159H460L250 306Z"
            fill={fill("hatch")}
            stroke="none"
          />
          <path d="M110 297H432L465 160H144Z" strokeWidth="1.4" fill="none" />
          <circle cx="286" cy="227" r="60" fill={ink} />
          <use
            href={"#" + uid + "pawn"}
            transform="translate(286 215) scale(.57)"
            fill={cream}
          />
        </g>
      ) : kind === "atomic" ? (
        <g>
          <path
            d="M280 20L301 100L397 37L365 133L486 95L398 184L495 247L370 229L402 300H150L182 225L72 236L164 179L76 90L195 135L171 44L254 111Z"
            fill={gold}
            stroke={ink}
            strokeWidth="5"
          />
          <use
            href={"#" + uid + "rook"}
            transform="translate(274 191) rotate(13) scale(1.36)"
            fill={cream}
          />
        </g>
      ) : (
        <g>
          <use
            href={"#" + uid + "pawn"}
            transform="translate(142 204) scale(1.05)"
            fill={gold}
          />
          <use
            href={"#" + uid + "pawn"}
            transform="translate(417 204) scale(1.05)"
            fill={gold}
          />
          <use
            href={"#" + uid + "rook"}
            transform="translate(278 161) scale(1.52)"
            fill={cream}
          />
        </g>
      )}
    </svg>
  );
}
