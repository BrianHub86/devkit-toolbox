import QRCode from "qrcode";
import type { ToolDefinition } from "../types";

export const qrTool: ToolDefinition = {
  id: "qr",
  name: "二维码生成",
  description: "把文本或链接生成可下载的二维码。",
  icon: "▦",
  tint: "olive",
  keywords: "qr qrcode code 二维码 链接 生成 下载 png",
  example: "https://example.com/devkit",
  defaultOption: "256|M",
  options: {
    kind: "buttons",
    separator: "|",
    groups: [
      { label: "图片尺寸", partIndex: 0, values: [["192", "192 px"], ["256", "256 px"], ["384", "384 px"], ["512", "512 px"]] },
      { label: "纠错级别", partIndex: 1, values: [["L", "低 L"], ["M", "中 M"], ["Q", "较高 Q"], ["H", "高 H"]] },
    ],
  },
  process: ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入要生成二维码的文本或链接");
    const [rawSize, rawLevel] = option.split("|");
    const width = [192, 256, 384, 512].includes(Number(rawSize)) ? Number(rawSize) : 256;
    const errorCorrectionLevel = (["L", "M", "Q", "H"].includes(rawLevel) ? rawLevel : "M") as "L" | "M" | "Q" | "H";
    return QRCode.toDataURL(input, { width, margin: 2, errorCorrectionLevel, color: { dark: "#302b26", light: "#fffaf1" } });
  },
};
