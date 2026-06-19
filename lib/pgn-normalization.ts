export function normalizePgnForImport(pgn: string): string {
  return pgn
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/(^|\s)e\.p\.(?=\s|$)/gi, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

export function extractPgnHeaders(pgn: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const normalized = normalizePgnForImport(pgn);
  const headerPattern = /^\s*\[([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\]\s*$/gm;
  let match: RegExpExecArray | null;
  while ((match = headerPattern.exec(normalized)) !== null) {
    const key = match[1];
    const value = match[2];
    if (!key || value === undefined) continue;
    headers[key] = value.replace(/\\"/g, "\"").replace(/\\\\/g, "\\").trim();
  }
  return headers;
}
