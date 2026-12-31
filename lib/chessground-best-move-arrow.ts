export const STOCKFISH_BEST_MOVE_BRUSH = "stockfishBestMove";
export const QUICK_PLAY_ORIGINAL_FORK_BRUSH = "quickPlayOriginalFork";
export const QUICK_PLAY_USER_LINE_FORK_BRUSH = "quickPlayUserLineFork";

export const STOCKFISH_BEST_MOVE_DRAWABLE = {
  brushes: {
    green: {
      key: "g",
      color: "#15781B",
      opacity: 1,
      lineWidth: 10,
    },
    red: {
      key: "r",
      color: "#882020",
      opacity: 1,
      lineWidth: 10,
    },
    blue: {
      key: "b",
      color: "#003088",
      opacity: 1,
      lineWidth: 10,
    },
    yellow: {
      key: "y",
      color: "#e68f00",
      opacity: 1,
      lineWidth: 10,
    },
    stockfishAlternative: {key:"sfalt",color:"#514943",opacity:0.39,lineWidth:7},
    [STOCKFISH_BEST_MOVE_BRUSH]: {
      key: "sfbest",
      color: "#575757",
      opacity: 0.72,
      lineWidth: 10,
    },
    [QUICK_PLAY_ORIGINAL_FORK_BRUSH]: {
      key: "qporig",
      color: "#f59e0b",
      opacity: 0.7,
      lineWidth: 11,
    },
    [QUICK_PLAY_USER_LINE_FORK_BRUSH]: {
      key: "qpuser",
      color: "#ff0040",
      opacity: 0.8,
      lineWidth: 8,
    },
  },
} as const;
