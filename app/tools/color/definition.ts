import type { ToolDefinition } from "../types";
import { formatColor } from "./engine";
import { ColorWorkbench } from "./workbench";

export const colorTool: ToolDefinition = {
  id: "color",
  name: "颜色转换",
  description: "查看颜色并在 HEX、RGB、HSL 色值之间实时转换。",
  icon: "◐",
  tint: "olive",
  keywords: "color hex rgb rgba hsl hsla preview contrast palette 颜色 查看 对比度",
  example: "#6750A4",
  defaultOption: "default",
  workbench: ColorWorkbench,
  process: ({ input }) => formatColor(input),
};
