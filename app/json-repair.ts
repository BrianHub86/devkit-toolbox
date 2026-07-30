function stripCodeFence(value: string) {
  const match = value.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : value.trim();
}

function parseNestedJson(value: string) {
  let parsed: unknown = JSON.parse(value);

  for (let depth = 0; depth < 8 && typeof parsed === "string"; depth++) {
    const nested = parsed.trim();
    if (!nested) break;
    try {
      parsed = JSON.parse(nested);
    } catch {
      break;
    }
  }

  return parsed;
}

export function repairJson(input: string) {
  const initial = stripCodeFence(input.replace(/^\uFEFF/, ""));
  if (!initial) throw new Error("请输入需要修复的 JSON 内容");

  const queue: Array<{ value: string; depth: number }> = [{ value: initial, depth: 0 }];
  const visited = new Set<string>();

  while (queue.length) {
    const current = queue.shift()!;
    const candidate = current.value.trim();
    if (!candidate || visited.has(candidate)) continue;
    visited.add(candidate);

    try {
      return parseNestedJson(candidate);
    } catch {
      // Continue with conservative quote-repair candidates below.
    }

    if (current.depth >= 8 || visited.size > 120) continue;

    const next = new Set<string>();
    const unescapedQuotes = candidate.replace(/\\"/g, '"');
    const collapsedQuotes = candidate.replace(/""/g, '"');

    if (unescapedQuotes !== candidate) next.add(unescapedQuotes);
    if (collapsedQuotes !== candidate) next.add(collapsedQuotes);

    if (candidate.length >= 2 && candidate.startsWith('"') && candidate.endsWith('"')) {
      const inner = candidate.slice(1, -1);
      next.add(inner);
      next.add(inner.replace(/\\"/g, '"').replace(/\\\\/g, "\\"));
      next.add(inner.replace(/""/g, '"'));
    }

    for (const value of next) queue.push({ value, depth: current.depth + 1 });
  }

  throw new Error("无法自动修复，请确认内容主体是 JSON，并检查是否缺少括号、逗号或引号");
}
