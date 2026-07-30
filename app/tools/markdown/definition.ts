import type { ToolDefinition } from "../types";

export const markdownTool: ToolDefinition = {
  id: "markdown",
  name: "Markdown 预览",
  description: "将 Markdown 转为 HTML，并在隔离区域内预览。",
  icon: "MD",
  tint: "orange",
  keywords: "markdown md html preview 文档 预览 转换",
  example: "# DevKit\n\n一个专注本地处理的开发者工具箱。\n\n## 特性\n\n- 数据不会上传\n- 支持多实例标签\n- 输入输出面板可调节\n\n> 少一点切换，多一点专注。\n\n`npm run dev`",
  defaultOption: "preview",
  actionLabel: "转换",
  outputKind: "markdown-preview",
  options: { kind: "buttons", groups: [{ label: "输出方式", values: [["preview", "预览"], ["html", "HTML 源码"]] }] },
  process: async ({ input }) => {
    if (!input.trim()) throw new Error("请输入 Markdown 内容");
    const { marked } = await import("marked");
    return await marked.parse(input, { async: true, gfm: true });
  },
};
