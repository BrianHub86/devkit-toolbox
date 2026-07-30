import type { ToolDefinition } from "../types";

function formatTimestamp(value: string, index?: number) {
  const numeric = /^-?\d+$/.test(value);
  if (numeric) {
    const raw = Number(value);
    const date = new Date(Math.abs(raw) < 1e12 ? raw * 1000 : raw);
    if (!Number.isFinite(raw) || Number.isNaN(date.getTime())) throw new Error("无效时间戳");
    const heading = index === undefined ? "" : `${index}. ${value}\n`;
    return `${heading}本地时间  ${date.toLocaleString()}\nISO  ${date.toISOString()}\n毫秒  ${date.getTime()}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("请输入时间戳或可识别日期");
  const heading = index === undefined ? "" : `${index}. ${value}\n`;
  return `${heading}秒  ${Math.floor(date.getTime() / 1000)}\n毫秒  ${date.getTime()}\nISO  ${date.toISOString()}`;
}

export const timestampTool: ToolDefinition = {
  id: "timestamp",
  name: "时间戳转换",
  description: "Unix 时间戳与本地日期互转。",
  icon: "◷",
  tint: "orange",
  keywords: "time timestamp unix date 时间 日期",
  example: String(Math.floor(Date.now() / 1000)),
  defaultOption: "default",
  process: ({ input }) => {
    const lines = input.split(/[\r\n,，;；]+/).map((line) => line.trim()).filter(Boolean);
    if (!lines.length) throw new Error("请输入时间戳或可识别日期");
    return lines.map((line, index) => {
      try {
        return formatTimestamp(line, lines.length > 1 ? index + 1 : undefined);
      } catch (error) {
        if (lines.length === 1) throw error;
        const message = error instanceof Error ? error.message : "无法识别时间";
        return `${index + 1}. ${line}\n处理失败  ${message}`;
      }
    }).join("\n\n");
  },
};
