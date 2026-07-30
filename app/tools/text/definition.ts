import type { ToolDefinition } from "../types";

export const textTool: ToolDefinition = {
  id: "text",
  name: "文本统计",
  description: "统计字符、单词、行数与字节数。",
  icon: "¶",
  tint: "lavender",
  keywords: "text count word line byte 文本 统计",
  example: "少一点切换，多一点专注。\n把常用工具放在一个标签页里。",
  defaultOption: "default",
  process: ({ input }) => {
    const chars = Array.from(input).length;
    const wordCount = (input.match(/[\p{L}\p{N}]+/gu) || []).length;
    return `字符  ${chars}\n字数/单词  ${wordCount}\n行数  ${input ? input.split(/\r?\n/).length : 0}\n字节  ${new TextEncoder().encode(input).length}`;
  },
};
