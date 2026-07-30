import type { ToolDefinition } from "../types";

function lines(input: string) {
  return input.replace(/\r\n?/g, "\n").split("\n");
}

export const textCleanTool: ToolDefinition = {
  id: "text-clean",
  name: "文本清理",
  description: "去重、排序、清除空行和空白，快速整理逐行文本。",
  icon: "净",
  tint: "lavender",
  keywords: "text clean dedupe sort trim reverse blank line 文本 清理 去重 排序 空行 反转",
  example: "  beta  \n\nalpha\nbeta\n  gamma\nalpha  ",
  defaultOption: "dedupe",
  actionLabel: "清理",
  options: {
    kind: "buttons",
    groups: [{
      label: "处理方式",
      values: [
        ["dedupe", "去重"],
        ["sort-asc", "升序"],
        ["sort-desc", "降序"],
        ["trim", "清除首尾空白"],
        ["blank", "删除空行"],
        ["reverse", "反转行序"],
      ],
    }],
  },
  process: ({ input, option }) => {
    if (!input) throw new Error("请输入需要整理的文本");
    const source = lines(input);
    if (option === "sort-asc") return source.sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true })).join("\n");
    if (option === "sort-desc") return source.sort((left, right) => right.localeCompare(left, "zh-CN", { numeric: true })).join("\n");
    if (option === "trim") return source.map((line) => line.trim()).join("\n").trim();
    if (option === "blank") return source.filter((line) => line.trim()).join("\n");
    if (option === "reverse") return source.reverse().join("\n");
    const seen = new Set<string>();
    return source.filter((line) => {
      const normalizedLine = line.trim();
      if (seen.has(normalizedLine)) return false;
      seen.add(normalizedLine);
      return true;
    }).join("\n");
  },
};
