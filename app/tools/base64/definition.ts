import type { ToolDefinition } from "../types";
import { base64ToText, bytesToBase64 } from "../shared/base64";

export const base64Tool: ToolDefinition = {
  id: "base64",
  name: "Base64 编解码",
  description: "文本与 Base64 内容双向转换。",
  icon: "64",
  tint: "olive",
  keywords: "base64 encode decode 编码 解码",
  example: "DevKit，让开发更顺手。",
  defaultOption: "encode",
  options: { kind: "buttons", groups: [{ label: "转换方向", values: [["encode", "编码"], ["decode", "解码"]] }] },
  process: ({ input, option }) => option === "decode" ? base64ToText(input) : bytesToBase64(input),
};
