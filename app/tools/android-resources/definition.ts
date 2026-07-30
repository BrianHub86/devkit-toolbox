import type { ToolDefinition } from "../types";
import { generateResourcesXml } from "./engine";
import { AndroidResourcesWorkbench } from "./workbench";

export const androidResourcesTool: ToolDefinition = {
  id: "android-resources",
  name: "Android 资源生成器",
  description: "批量生成 colors.xml、dimens.xml 与 strings.xml。",
  icon: "R",
  tint: "lavender",
  keywords: "android resources colors dimens strings xml 资源 颜色 尺寸 文案",
  example: "brand_primary=#6750A4\nbrand_secondary=#9C7BEF\nsurface=#FFFBFE\non_surface=#1C1B1F",
  defaultOption: "colors",
  actionLabel: "生成 XML",
  workbench: AndroidResourcesWorkbench,
  process: ({ input, option }) => generateResourcesXml(input, option),
};
