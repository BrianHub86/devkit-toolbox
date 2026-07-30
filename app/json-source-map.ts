export type JsonSourceRange = {
  keyStart?: number;
  keyEnd?: number;
  valueStart: number;
  valueEnd: number;
};

function childPath(parent: string, key: string) {
  return `${parent}/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`;
}

export function parseJsonSourceRanges(source: string) {
  const ranges = new Map<string, JsonSourceRange>();
  try {
    JSON.parse(source);
  } catch {
    return ranges;
  }

  let cursor = 0;
  const skipSpace = () => {
    while (/\s/.test(source[cursor] ?? "")) cursor++;
  };

  function readString() {
    const start = cursor;
    cursor++;
    while (cursor < source.length) {
      if (source[cursor] === "\\") cursor += 2;
      else if (source[cursor++] === '"') break;
    }
    const end = cursor;
    return { start, end, value: JSON.parse(source.slice(start, end)) as string };
  }

  function readValue(path: string, keyRange?: { start: number; end: number }) {
    skipSpace();
    const valueStart = cursor;

    if (source[cursor] === "{") {
      cursor++;
      skipSpace();
      while (cursor < source.length && source[cursor] !== "}") {
        const key = readString();
        skipSpace();
        cursor++;
        readValue(childPath(path, key.value), { start: key.start, end: key.end });
        skipSpace();
        if (source[cursor] === ",") { cursor++; skipSpace(); }
      }
      cursor++;
    } else if (source[cursor] === "[") {
      cursor++;
      skipSpace();
      let index = 0;
      while (cursor < source.length && source[cursor] !== "]") {
        readValue(childPath(path, String(index++)));
        skipSpace();
        if (source[cursor] === ",") { cursor++; skipSpace(); }
      }
      cursor++;
    } else if (source[cursor] === '"') {
      readString();
    } else {
      while (cursor < source.length && !/[\s,}\]]/.test(source[cursor])) cursor++;
    }

    ranges.set(path, {
      keyStart: keyRange?.start,
      keyEnd: keyRange?.end,
      valueStart,
      valueEnd: cursor,
    });
  }

  skipSpace();
  readValue("$");
  return ranges;
}

export function jsonPathAtSelection(ranges: Map<string, JsonSourceRange>, selectionStart: number, selectionEnd: number) {
  const collapsed = selectionStart === selectionEnd;
  let best: { path: string; size: number } | null = null;

  for (const [path, range] of ranges) {
    const candidates = [
      range.keyStart === undefined || range.keyEnd === undefined ? null : { start: range.keyStart, end: range.keyEnd },
      { start: range.valueStart, end: range.valueEnd },
    ].filter((item): item is { start: number; end: number } => Boolean(item));

    for (const candidate of candidates) {
      const matches = collapsed
        ? selectionStart >= candidate.start && selectionStart < candidate.end
        : selectionStart < candidate.end && selectionEnd > candidate.start;
      const size = candidate.end - candidate.start;
      if (matches && (!best || size < best.size)) best = { path, size };
    }
  }

  return best?.path ?? null;
}
