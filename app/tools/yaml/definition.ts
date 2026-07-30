import type { ToolDefinition } from "../types";

export const yamlTool: ToolDefinition = {
  id: "yaml",
  name: "JSON ↔ YAML",
  description: "在 JSON 与 YAML 配置格式之间双向转换。",
  icon: "YML",
  tint: "olive",
  keywords: "json yaml yml convert config 配置 转换",
  example: '{"service":{"name":"devkit","port":3000},"features":["format","preview"],"enabled":true}',
  defaultOption: "json-to-yaml",
  actionLabel: "转换",
  options: { kind: "buttons", groups: [{ label: "转换方向", values: [["json-to-yaml", "JSON → YAML"], ["yaml-to-json", "YAML → JSON"]] }] },
  process: async ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入 JSON 或 YAML 内容");
    const { parse, stringify } = await import("yaml");
    if (option === "yaml-to-json") return JSON.stringify(parse(input), null, 2);
    return stringify(JSON.parse(input), { indent: 2, lineWidth: 0 });
  },
};
