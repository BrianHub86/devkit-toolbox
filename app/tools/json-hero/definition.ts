import type { ToolDefinition } from "../types";
import { JsonHeroWorkbench } from "../json/hero-workbench";

export const jsonHeroTool: ToolDefinition = {
  id: "json-hero",
  name: "JSON Hero",
  description: "以可搜索、可逐级钻取的分栏视图浏览 JSON 数据。",
  icon: "JH",
  tint: "lavender",
  keywords: "json hero viewer tree browse search path 树形 浏览 搜索 路径",
  example: '{"project":"DevKit","ready":true,"owner":{"name":"Kye","role":"developer"},"tools":["JSON","Base64","Hash"],"metrics":{"toolCount":29,"localOnly":true}}',
  defaultOption: "hero",
  workbench: JsonHeroWorkbench,
  process: ({ input }) => input,
};
