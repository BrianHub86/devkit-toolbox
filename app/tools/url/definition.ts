import type { ToolDefinition } from "../types";

export const urlTool: ToolDefinition = {
  id: "url",
  name: "URL 编解码",
  description: "快速处理 URL 参数与特殊字符。",
  icon: "%",
  tint: "lavender",
  keywords: "url uri encode decode 参数",
  example: "https://example.com/search?q=开发者工具&sort=new",
  defaultOption: "encode",
  options: { kind: "buttons", groups: [{ label: "转换方向", values: [["encode", "编码"], ["decode", "解码"]] }] },
  process: ({ input, option }) => option === "decode" ? decodeURIComponent(input) : encodeURIComponent(input),
};
