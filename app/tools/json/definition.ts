import { repairJson } from "../../json-repair";
import type { ToolDefinition } from "../types";
import { processAdvancedJson } from "./advanced";

type JsonDiffEntry = {
  type: "added" | "removed" | "changed";
  path: string;
  before?: unknown;
  after?: unknown;
};

export const jsonRepairExample = '{""project"":""DevKit"",""ready"":true,""tools"":[""JSON"",""Base64""]}';
export const jsonCompareExample = '{"project":"DevKit","ready":false,"tools":["JSON","Base64","JWT"],"version":2}';
export const jsonMergeExample = '[{"service":{"name":"DevKit","port":3000},"empty":null},{"service":{"port":8080,"secure":true},"tags":["toolbox"]}]';

function isContainer(value: unknown): value is Record<string, unknown> | unknown[] {
  return typeof value === "object" && value !== null;
}

function displayPath(parent: string, key: string, array: boolean) {
  if (array && /^\d+$/.test(key)) return `${parent}[${key}]`;
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}

function collectDiff(before: unknown, after: unknown, path = "$", entries: JsonDiffEntry[] = []) {
  if (Object.is(before, after)) return entries;
  const beforeObject = isContainer(before);
  const afterObject = isContainer(after);
  if (!beforeObject || !afterObject || Array.isArray(before) !== Array.isArray(after)) {
    entries.push({ type: "changed", path, before, after });
    return entries;
  }
  const beforeRecord = before as Record<string, unknown>;
  const afterRecord = after as Record<string, unknown>;
  const keys = [...Object.keys(beforeRecord), ...Object.keys(afterRecord).filter((key) => !Object.prototype.hasOwnProperty.call(beforeRecord, key))];
  keys.forEach((key) => {
    const childPath = displayPath(path, key, Array.isArray(before));
    if (!Object.prototype.hasOwnProperty.call(afterRecord, key)) entries.push({ type: "removed", path: childPath, before: beforeRecord[key] });
    else if (!Object.prototype.hasOwnProperty.call(beforeRecord, key)) entries.push({ type: "added", path: childPath, after: afterRecord[key] });
    else collectDiff(beforeRecord[key], afterRecord[key], childPath, entries);
  });
  return entries;
}

function compact(value: unknown) {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return String(value);
  return serialized.length > 220 ? `${serialized.slice(0, 217)}…` : serialized;
}

function formatDiff(entries: JsonDiffEntry[]) {
  const added = entries.filter((entry) => entry.type === "added").length;
  const removed = entries.filter((entry) => entry.type === "removed").length;
  const changed = entries.filter((entry) => entry.type === "changed").length;
  const lines = entries.map((entry) => entry.type === "added" ? `+ ${entry.path} = ${compact(entry.after)}` : entry.type === "removed" ? `- ${entry.path} = ${compact(entry.before)}` : `~ ${entry.path}: ${compact(entry.before)} → ${compact(entry.after)}`);
  return `@@ 新增 ${added} · 删除 ${removed} · 修改 ${changed} @@\n${lines.length ? lines.join("\n") : "  JSON 内容语义一致（已忽略格式与对象键顺序）"}`;
}

export const jsonTool: ToolDefinition = {
  id: "json",
  name: "JSON 格式化",
  description: "格式化、修复、比较并完成常用 JSON 高级处理。",
  icon: "{ }",
  tint: "orange",
  keywords: "json format minify validate repair sort merge clean keys path 格式化 修复 排序 合并 清理 字段 路径",
  example: '{"project":"DevKit","ready":true,"tools":["JSON","Base64","Hash"]}',
  defaultOption: "format",
  options: {
    kind: "buttons",
    groups: [
      { label: "基础处理", values: [["format", "格式化"], ["minify", "压缩"], ["repair", "修复并格式化"], ["compare", "语义对比"]] },
      { label: "高级处理", values: [["sort", "键名排序"], ["clean", "清理空值"], ["merge", "深度合并"], ["paths", "提取路径"]] },
    ],
  },
  process: ({ input, option, secondaryInput }) => {
    if (option === "compare") return formatDiff(collectDiff(JSON.parse(input), JSON.parse(secondaryInput)));
    if (["sort", "clean", "merge", "paths"].includes(option)) return processAdvancedJson(input, option);
    const parsed = option === "repair" ? repairJson(input) : JSON.parse(input);
    return option === "minify" ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
  },
};
