import type { ToolDefinition } from "../types";

function compareLines(original: string, revised: string) {
  const left = original.split(/\r?\n/);
  const right = revised.split(/\r?\n/);
  if (left.length * right.length > 1_000_000) throw new Error("文本行数较多，请将两侧内容控制在约 1000 行以内");
  const table = Array.from({ length: left.length + 1 }, () => new Uint32Array(right.length + 1));
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      table[i][j] = left[i] === right[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const lines: string[] = [];
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) { lines.push(`  ${left[i]}`); unchanged++; i++; j++; }
    else if (table[i + 1][j] >= table[i][j + 1]) { lines.push(`- ${left[i++]}`); removed++; }
    else { lines.push(`+ ${right[j++]}`); added++; }
  }
  while (i < left.length) { lines.push(`- ${left[i++]}`); removed++; }
  while (j < right.length) { lines.push(`+ ${right[j++]}`); added++; }
  return `@@ 新增 ${added} 行 · 删除 ${removed} 行 · 未变 ${unchanged} 行 @@\n${lines.join("\n")}`;
}

export const diffTool: ToolDefinition = {
  id: "diff",
  name: "文本比较",
  description: "逐行找出两段文本的新增与删除。",
  icon: "±",
  tint: "orange",
  keywords: "text diff compare patch 文本 比较 差异",
  example: "DevKit 开发者工具箱\n支持 12 个常用工具\n所有数据在本地处理\n无需登录",
  secondaryExample: "DevKit 开发者工作台\n支持 13 个常用工具\n所有数据在浏览器本地处理\n支持多实例标签",
  defaultOption: "default",
  process: ({ input, secondaryInput }) => compareLines(input, secondaryInput),
};
