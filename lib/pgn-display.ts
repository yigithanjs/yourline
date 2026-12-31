import type { Key } from "chessground/types";

const brushes = { G: "green", R: "red", Y: "yellow", B: "blue" };
export function studyComment(raw: string) {
  const shapes: { orig: Key; dest?: Key; brush: string }[] = [];
  const text = raw
    .replace(
      /\[%(cal|csl|clk|emt|eval)\s+([^\]]+)\]/gi,
      (tag, kind: string, data: string) => {
        const type = kind.toLowerCase();
        if (type === "clk" || type === "emt")
          return (type === "clk" ? "Clock " : "Time ") + data;
        if (type === "eval") return "Eval " + data.split(",")[0];
        for (const token of data.split(",")) {
          const match = /^([GRYB])([a-h][1-8])([a-h][1-8])?$/.exec(
            token.trim(),
          );
          if (
            !match ||
            (type === "cal") !== Boolean(match[3]) ||
            shapes.length >= 64
          )
            continue;
          shapes.push({
            orig: match[2] as Key,
            dest: match[3] as Key,
            brush: brushes[match[1] as keyof typeof brushes],
          });
        }
        return "";
      },
    )
    .replace(/\s+/g, " ")
    .trim();
  return { text, shapes };
}

export function analysisFenInput(raw: string) {
  const fields = raw.trim().replaceAll("_", " ").split(/\s+/);
  return fields.length >= 1 && fields.length < 6
    ? [...fields, ...["w", "-", "-", "0", "1"].slice(fields.length - 1)].join(
        " ",
      )
    : fields.join(" ");
}
