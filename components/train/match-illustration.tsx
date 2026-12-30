export function Duel() {
  return (
    <svg className="duel" viewBox="0 0 560 326" aria-hidden="true">
      <defs>
        <pattern
          id="weave"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(34)"
        >
          <path d="M0 0V6" stroke="currentColor" strokeWidth="2" />
        </pattern>
        <pattern
          id="checks"
          width="56"
          height="56"
          patternUnits="userSpaceOnUse"
        >
          <path fill="#dcc4a1" d="M0 0H28V28H0ZM28 28H56V56H28Z" />
        </pattern>
        <g
          id="steed"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path d="M77 254C72 191 61 109 152 76L153 43Q174 48 187 72L212 55L205 92Q224 108 228 132L262 181L247 202L219 194Q217 180 190 177L157 161Q155 179 188 202Q211 216 212 255Z" />
          <path
            fill="url(#weave)"
            d="M79 251Q48 106 153 76Q91 125 115 225L124 251ZM157 161Q140 189 170 216L196 254H212Q213 217 185 201Q155 179 157 161Z"
          />
          <path
            fill="none"
            d="M171 83L162 59M136 115Q99 167 137 236M191 111L205 119M177 143Q184 159 210 160M256 189Q238 182 227 183M152 82Q138 84 128 97"
          />
          <path
            fill="currentColor"
            d="M196 121L211 125Q201 135 196 121M245 174L241 178L246 181Z"
          />
          <path d="M73 249H214Q222 249 220 263H66Q64 249 73 249ZM67 265H219L235 282V291H52V282Z" />
          <path fill="none" d="M63 281H226M74 259H213" />
        </g>
        <filter id="grain">
          <feTurbulence
            baseFrequency=".6"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <clipPath id="cut">
          <circle cx="280" cy="159" r="139" />
        </clipPath>
      </defs>
      <circle cx="280" cy="159" r="139" fill="#aa492e" />
      <g clipPath="url(#cut)" opacity=".24" stroke="#422315">
        {Array.from({ length: 35 }, (_, i) => (
          <path key={i} d={`M110 ${15 + i * 8}h340`} />
        ))}
      </g>
      <path d="M18 291h524M48 297h464" stroke="#987457" />
      <path d="M50 298h460l32 22H18Z" fill="url(#checks)" opacity=".46" />
      <use href="#steed" fill="#f0dfbc" color="#281f19" />
      <use
        href="#steed"
        transform="translate(560 0) scale(-1 1)"
        fill="#241f1c"
        color="#d1aa7a"
      />
      <circle
        cx="280"
        cy="159"
        r="139"
        filter="url(#grain)"
        opacity=".12"
        clipPath="url(#cut)"
      />
      <path d="M280 69l4 18 14 4-14 4-4 18-4-18-14-4 14-4Z" fill="#f7d19b" />
    </svg>
  );
}
