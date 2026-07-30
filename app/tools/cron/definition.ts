import type { ToolDefinition } from "../types";

export const cronTool: ToolDefinition = {
  id: "cron",
  name: "Cron 表达式",
  description: "把 Cron 调度规则转换为易读的执行说明。",
  icon: "CRON",
  tint: "olive",
  keywords: "cron crontab schedule timer 定时 调度 表达式",
  example: "0 9 * * 1-5",
  defaultOption: "zh_CN",
  actionLabel: "解析",
  options: { kind: "buttons", groups: [{ label: "说明语言", values: [["zh_CN", "中文"], ["en", "English"]] }] },
  process: async ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入 Cron 表达式");
    const { default: cronstrue } = await import("cronstrue/i18n.js");
    return cronstrue.toString(input.trim(), { locale: option === "en" ? "en" : "zh_CN", use24HourTimeFormat: true, verbose: true, throwExceptionOnParseError: true });
  },
};
