import { ImageResponse } from "next/og";

export const SOCIAL_IMAGE_ALT =
  "yourline chess decision training: see the position, choose your line";

export const SOCIAL_IMAGE_SIZE = {
  height: 630,
  width: 1200,
} as const;

const featureLabels = ["Mastery Path", "Rating Sparring", "Your Games"];

export function createSocialImage(): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "stretch",
          background: "#080808",
          color: "#ffffff",
          display: "flex",
          height: "100%",
          padding: "58px 64px",
          width: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            paddingRight: 52,
            width: 720,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                alignItems: "center",
                color: "#5ee0ba",
                display: "flex",
                fontSize: 18,
                fontWeight: 800,
              }}
            >
              <span style={{ color: "#ffffff", display: "flex", marginRight: 14 }}>
                yourline
              </span>
              <span style={{ color: "#5ee0ba", display: "flex" }}>
                CHESS DECISION TRAINING
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                fontSize: 72,
                fontWeight: 900,
                lineHeight: 1.02,
                marginTop: 28,
              }}
            >
              <span>See the position.</span>
              <span>Choose your line.</span>
            </div>
            <div
              style={{
                color: "#a8acb5",
                display: "flex",
                fontSize: 27,
                lineHeight: 1.35,
                marginTop: 25,
              }}
            >
              Commit to a continuation, then compare it with the real game.
            </div>
          </div>

          <div style={{ alignItems: "center", display: "flex" }}>
            {featureLabels.map((label, index) => (
              <div
                key={label}
                style={{
                  border: "1px solid #303238",
                  borderRadius: 6,
                  color: index === 0 ? "#5ee0ba" : "#d5d7dc",
                  display: "flex",
                  fontSize: 15,
                  fontWeight: 700,
                  marginRight: 10,
                  padding: "8px 12px",
                }}
              >
                {label}
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            alignItems: "center",
            border: "1px solid #2b2d32",
            borderRadius: 8,
            display: "flex",
            flex: 1,
            justifyContent: "center",
            overflow: "hidden",
            position: "relative",
          }}
        >
          <div
            style={{
              background: "#101113",
              height: "100%",
              left: 0,
              position: "absolute",
              top: 0,
              width: "100%",
            }}
          />
          <div
            style={{
              background: "#25272c",
              height: 8,
              left: 70,
              position: "absolute",
              top: 316,
              transform: "rotate(-46deg)",
              width: 125,
            }}
          />
          <div
            style={{
              background: "#25272c",
              height: 8,
              left: 157,
              position: "absolute",
              top: 316,
              transform: "rotate(46deg)",
              width: 125,
            }}
          />
          <div
            style={{
              background: "#31d6aa",
              height: 160,
              left: 172,
              position: "absolute",
              top: 282,
              width: 8,
            }}
          />
          <div
            style={{
              background: "#17181b",
              border: "2px solid #31d6aa",
              borderRadius: 8,
              display: "flex",
              height: 68,
              left: 142,
              position: "absolute",
              top: 438,
              width: 68,
            }}
          />
          <div
            style={{
              background: "#17181b",
              border: "2px solid #7970f5",
              borderRadius: 8,
              display: "flex",
              height: 68,
              left: 54,
              position: "absolute",
              top: 345,
              width: 68,
            }}
          />
          <div
            style={{
              background: "#17181b",
              border: "2px solid #ffae45",
              borderRadius: 8,
              display: "flex",
              height: 68,
              left: 230,
              position: "absolute",
              top: 345,
              width: 68,
            }}
          />
          <div
            style={{
              background: "#31d6aa",
              border: "6px solid #173c33",
              borderRadius: 999,
              display: "flex",
              height: 38,
              left: 157,
              position: "absolute",
              top: 256,
              width: 38,
            }}
          />
          <div
            style={{
              alignItems: "center",
              background: "#111214",
              border: "2px solid #3a3d43",
              borderRadius: 8,
              display: "flex",
              height: 168,
              justifyContent: "center",
              position: "absolute",
              top: 40,
              width: 168,
            }}
          >
            <svg
              fill="none"
              height="140"
              viewBox="0 0 130 140"
              width="130"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M77 22C66 22 59 28 56 36C54 42 56 49 62 54L49 68C42 76 39 87 40 99H87C80 90 77 82 77 71V58C77 50 83 43 90 40C85 29 82 22 77 22Z"
                stroke="#f5f4f0"
                strokeLinejoin="round"
                strokeWidth="3.2"
              />
              <path
                d="M59 37C64 34 72 34 77 38"
                stroke="#f5f4f0"
                strokeLinecap="round"
                strokeWidth="2.4"
              />
              <circle cx="68" cy="45" fill="#31d6aa" r="3" />
              <path
                d="M54 58C60 59 67 56 72 51"
                stroke="#f5f4f0"
                strokeLinecap="round"
                strokeWidth="2.4"
              />
              <path
                d="M38 99H89"
                stroke="#f5f4f0"
                strokeLinecap="round"
                strokeWidth="3.2"
              />
              <path
                d="M31 110H95"
                stroke="#f5f4f0"
                strokeLinecap="round"
                strokeWidth="3.2"
              />
              <path
                d="M26 121H101"
                stroke="#f5f4f0"
                strokeLinecap="round"
                strokeWidth="3.2"
              />
            </svg>
          </div>
        </div>
      </div>
    ),
    SOCIAL_IMAGE_SIZE,
  );
}
