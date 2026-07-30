import type { ToolDefinition } from "../types";

export const tomlTool: ToolDefinition = {
  id: "toml",
  name: "JSON ↔ TOML",
  description: "在 JSON 与 TOML 配置格式之间双向转换。",
  icon: "TML",
  tint: "olive",
  keywords: "json toml convert config cargo pyproject 配置 转换",
  example: '{"package":{"name":"devkit","version":"1.0.0"},"server":{"port":3000,"features":["format","convert"]}}',
  defaultOption: "json-to-toml",
  actionLabel: "转换",
  options: {
    kind: "buttons",
    groups: [{
      label: "转换方向",
      values: [["json-to-toml", "JSON → TOML"], ["toml-to-json", "TOML → JSON"]],
    }],
  },
  process: async ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入 JSON 或 TOML 内容");
    const { parse, stringify } = await import("smol-toml");
    if (option === "toml-to-json") return JSON.stringify(parse(input), null, 2);
    const parsed = JSON.parse(input) as Record<string, unknown>;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("TOML 顶层必须是 JSON 对象");
    return stringify(parsed);
  },
};
