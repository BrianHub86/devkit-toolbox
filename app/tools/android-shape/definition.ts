import type { ToolDefinition } from "../types";
import { generateShapeXml } from "./engine";
import { AndroidShapeWorkbench } from "./workbench";

export const androidShapeTool: ToolDefinition = {
  id: "android-shape",
  name: "Android Shape 生成器",
  description: "可视化配置形状、渐变、圆角与描边并生成 Drawable XML。",
  icon: "◉",
  tint: "olive",
  keywords: "android shape drawable xml gradient corner stroke selector 圆角 渐变 描边",
  example: "",
  defaultOption: "shape",
  actionLabel: "生成 XML",
  workbench: AndroidShapeWorkbench,
  process: ({ state }) => generateShapeXml(state),
};
