import type { ToolDefinition } from "../types";

export const regexTool: ToolDefinition = {
  id: "regex",
  name: "正则测试",
  description: "实时验证表达式与捕获分组。",
  icon: ".*",
  tint: "lavender",
  keywords: "regex regexp regular expression 正则",
  example: "dev-101\ndesign-204\ndev-305",
  defaultOption: "dev-(\\d+)",
  options: { kind: "text", label: "正则表达式" },
  process: ({ input, option }) => {
    const expression = new RegExp(option, "g");
    const matches = Array.from(input.matchAll(expression));
    return matches.length ? matches.map((match, i) => `${i + 1}. ${match[0]}${match[1] ? `  →  分组: ${match.slice(1).join(", ")}` : ""}`).join("\n") : "没有匹配结果";
  },
};
