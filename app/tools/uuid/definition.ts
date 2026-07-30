import type { ToolDefinition } from "../types";

export const uuidTool: ToolDefinition = {
  id: "uuid",
  name: "UUID 生成",
  description: "批量创建可靠的 UUID v4 标识。",
  icon: "ID",
  tint: "orange",
  keywords: "uuid guid random id 标识",
  example: "5",
  defaultOption: "default",
  process: ({ input }) => {
    const count = Math.min(50, Math.max(1, Number(input) || 1));
    return Array.from({ length: count }, () => crypto.randomUUID()).join("\n");
  },
};
