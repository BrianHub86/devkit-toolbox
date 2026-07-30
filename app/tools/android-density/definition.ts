import type { ToolDefinition } from "../types";
import { formatDensityResult } from "./engine";
import { AndroidDensityWorkbench } from "./workbench";

export const androidDensityTool: ToolDefinition = {
  id: "android-density",
  name: "Android dp/sp/px 转换",
  description: "按屏幕密度在 dp、sp 与 px 之间实时换算。",
  icon: "DP",
  tint: "olive",
  keywords: "android dp sp px density scaledDensity mdpi hdpi xhdpi 尺寸 密度",
  example: "",
  defaultOption: "density",
  actionLabel: "换算",
  workbench: AndroidDensityWorkbench,
  process: ({ state }) => formatDensityResult(state),
};
