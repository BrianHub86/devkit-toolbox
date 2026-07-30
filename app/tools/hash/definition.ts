import type { ToolDefinition } from "../types";

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const hashTool: ToolDefinition = {
  id: "hash",
  name: "哈希生成",
  description: "生成 SHA-1、SHA-256 与 SHA-512 摘要。",
  icon: "#",
  tint: "olive",
  keywords: "hash sha digest 哈希 摘要",
  example: "Build useful things.",
  defaultOption: "SHA-256",
  options: { kind: "buttons", groups: [{ label: "算法", values: [["SHA-1", "SHA-1"], ["SHA-256", "SHA-256"], ["SHA-512", "SHA-512"]] }] },
  process: async ({ input, option }) => toHex(await crypto.subtle.digest(option, new TextEncoder().encode(input))),
};
