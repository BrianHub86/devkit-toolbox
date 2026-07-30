import type { ToolDefinition } from "../types";

function words(value: string) {
  return value.trim().replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((word) => word.toLowerCase());
}

export const caseTool: ToolDefinition = {
  id: "case",
  name: "命名转换",
  description: "驼峰、短横线、下划线格式互转。",
  icon: "Aa",
  tint: "orange",
  keywords: "case camel snake kebab 命名 驼峰",
  example: "developer tool kit",
  defaultOption: "camel",
  options: { kind: "buttons", groups: [{ label: "命名格式", values: [["camel", "camelCase"], ["pascal", "PascalCase"], ["snake", "snake_case"], ["kebab", "kebab-case"]] }] },
  process: ({ input, option }) => {
    const parts = words(input);
    if (!parts.length) return "";
    if (option === "snake") return parts.join("_");
    if (option === "kebab") return parts.join("-");
    if (option === "pascal") return parts.map((part) => part[0]?.toUpperCase() + part.slice(1)).join("");
    return parts[0] + parts.slice(1).map((part) => part[0]?.toUpperCase() + part.slice(1)).join("");
  },
};
