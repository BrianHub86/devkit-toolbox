import type { ToolDefinition } from "../types";
import { generateSelectorXml } from "./engine";
import { AndroidSelectorWorkbench } from "./workbench";

export const androidSelectorTool: ToolDefinition = {
  id: "android-selector",
  name: "Android Selector 生成器",
  description: "配置按下、选中、勾选和禁用状态并生成 Selector XML。",
  icon: "SEL",
  tint: "lavender",
  keywords: "android selector state pressed selected checked disabled color drawable 状态",
  example: "",
  defaultOption: "selector",
  actionLabel: "生成 XML",
  workbench: AndroidSelectorWorkbench,
  process: ({ state }) => generateSelectorXml(state),
};
