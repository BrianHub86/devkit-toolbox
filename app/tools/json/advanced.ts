function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort((left, right) => left.localeCompare(right, "zh-CN"))
      .map((key) => [key, sortJson(value[key])]),
  );
}

const REMOVE = Symbol("remove");

function cleanJson(value: unknown): unknown | typeof REMOVE {
  if (value === null || value === "") return REMOVE;
  if (Array.isArray(value)) {
    const cleaned = value.map(cleanJson).filter((item) => item !== REMOVE);
    return cleaned.length ? cleaned : REMOVE;
  }
  if (!isRecord(value)) return value;
  const cleaned = Object.entries(value)
    .map(([key, child]) => [key, cleanJson(child)] as const)
    .filter((entry): entry is readonly [string, unknown] => entry[1] !== REMOVE);
  return cleaned.length ? Object.fromEntries(cleaned) : REMOVE;
}

function mergeJson(left: unknown, right: unknown): unknown {
  if (!isRecord(left) || !isRecord(right)) return right;
  const result: Record<string, unknown> = { ...left };
  Object.entries(right).forEach(([key, value]) => {
    result[key] = key in result ? mergeJson(result[key], value) : value;
  });
  return result;
}

function collectPaths(value: unknown, parent = "$", paths: string[] = []) {
  if (!isRecord(value) && !Array.isArray(value)) return paths;
  Object.entries(value).forEach(([key, child]) => {
    const path = Array.isArray(value)
      ? `${parent}[${key}]`
      : /^[A-Za-z_$][\w$]*$/.test(key)
        ? `${parent}.${key}`
        : `${parent}[${JSON.stringify(key)}]`;
    paths.push(path);
    collectPaths(child, path, paths);
  });
  return paths;
}

export function processAdvancedJson(input: string, option: string) {
  const parsed = JSON.parse(input) as unknown;
  if (option === "sort") return JSON.stringify(sortJson(parsed), null, 2);
  if (option === "clean") {
    const cleaned = cleanJson(parsed);
    return JSON.stringify(cleaned === REMOVE ? (Array.isArray(parsed) ? [] : {}) : cleaned, null, 2);
  }
  if (option === "paths") return JSON.stringify(collectPaths(parsed), null, 2);
  if (option === "merge") {
    if (!Array.isArray(parsed) || parsed.length < 2) throw new Error("深度合并需要输入至少包含两个成员的 JSON 数组");
    return JSON.stringify(parsed.reduce(mergeJson), null, 2);
  }
  throw new Error(`不支持的 JSON 高级处理方式：${option}`);
}
