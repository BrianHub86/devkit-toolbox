import type { ToolDefinition } from "../types";

function parseCsv(input: string, delimiter: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[index + 1] === "\n") index++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (quoted) throw new Error("CSV 中存在未闭合的双引号");
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((item) => item.some((cell) => cell.length));
}

function inferValue(value: string): unknown {
  const trimmed = value.trim();
  if (trimmed === "") return "";
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return value;
}

function quoteCsv(value: unknown, delimiter: string) {
  const text = value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const csvTool: ToolDefinition = {
  id: "csv",
  name: "CSV ↔ JSON",
  description: "转换 CSV 表格和 JSON 对象数组，支持常用分隔符。",
  icon: "CSV",
  tint: "olive",
  keywords: "csv json table comma tab tsv 表格 逗号 制表符 转换",
  example: "name,version,active\nDevKit,1.0,true\nToolbox,2.1,false",
  defaultOption: "csv-to-json|comma",
  actionLabel: "转换",
  options: {
    kind: "buttons",
    separator: "|",
    groups: [
      { label: "转换方向", partIndex: 0, values: [["csv-to-json", "CSV → JSON"], ["json-to-csv", "JSON → CSV"]] },
      { label: "分隔符", partIndex: 1, values: [["comma", "逗号"], ["tab", "制表符"], ["semicolon", "分号"]] },
    ],
  },
  process: ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入 CSV 或 JSON 内容");
    const [direction, delimiterOption] = option.split("|");
    const delimiter = delimiterOption === "tab" ? "\t" : delimiterOption === "semicolon" ? ";" : ",";
    if (direction === "csv-to-json") {
      const rows = parseCsv(input, delimiter);
      if (rows.length < 2) throw new Error("CSV 至少需要标题行和一行数据");
      const [headers, ...records] = rows;
      if (new Set(headers).size !== headers.length) throw new Error("CSV 标题存在重复字段");
      return JSON.stringify(records.map((row) => Object.fromEntries(headers.map((header, index) => [header, inferValue(row[index] ?? "")]))), null, 2);
    }
    const records = JSON.parse(input) as unknown;
    if (!Array.isArray(records) || !records.every((item) => typeof item === "object" && item !== null && !Array.isArray(item))) throw new Error("JSON 必须是对象数组");
    const headers = [...new Set(records.flatMap((item) => Object.keys(item as Record<string, unknown>)))];
    if (!headers.length) return "";
    const lines = [headers.map((header) => quoteCsv(header, delimiter)).join(delimiter)];
    records.forEach((record) => lines.push(headers.map((header) => quoteCsv((record as Record<string, unknown>)[header], delimiter)).join(delimiter)));
    return lines.join("\n");
  },
};
