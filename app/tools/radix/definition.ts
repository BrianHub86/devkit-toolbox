import type { ToolDefinition } from "../types";

export const radixTool: ToolDefinition = {
  id: "radix",
  name: "进制转换",
  description: "二、八、十、十六进制快速换算。",
  icon: "0x",
  tint: "olive",
  keywords: "binary hex oct decimal radix 进制",
  example: "255",
  defaultOption: "10",
  options: { kind: "buttons", groups: [{ label: "输入进制", values: [["2", "二进制"], ["8", "八进制"], ["10", "十进制"], ["16", "十六进制"]] }] },
  process: ({ input, option }) => {
    const value = parseInt(input.trim(), Number(option));
    if (Number.isNaN(value)) throw new Error("输入与所选进制不匹配");
    return `二进制  ${value.toString(2)}\n八进制  ${value.toString(8)}\n十进制  ${value.toString(10)}\n十六进制  ${value.toString(16).toUpperCase()}`;
  },
};
