import type { ToolDefinition } from "../types";

const characterSets = {
  all: "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=",
  readable: "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789",
  alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  digits: "0123456789",
} as const;

function randomIndex(limit: number) {
  const maximum = Math.floor(0x1_0000_0000 / limit) * limit;
  const values = new Uint32Array(1);
  do crypto.getRandomValues(values); while (values[0] >= maximum);
  return values[0] % limit;
}

export const passwordTool: ToolDefinition = {
  id: "password",
  name: "密码生成",
  description: "使用加密安全随机数批量生成强密码。",
  icon: "***",
  tint: "orange",
  keywords: "password random secure generator 密码 随机 安全 生成",
  example: "5",
  defaultOption: "16|all",
  actionLabel: "生成",
  options: {
    kind: "buttons",
    separator: "|",
    groups: [
      { label: "密码长度", partIndex: 0, values: [["12", "12 位"], ["16", "16 位"], ["20", "20 位"], ["32", "32 位"]] },
      { label: "字符范围", partIndex: 1, values: [["all", "字母数字符号"], ["readable", "易读"], ["alnum", "字母数字"], ["digits", "仅数字"]] },
    ],
  },
  process: ({ input, option }) => {
    const [rawLength, rawSet] = option.split("|");
    const length = [12, 16, 20, 32].includes(Number(rawLength)) ? Number(rawLength) : 16;
    const setName = rawSet in characterSets ? rawSet as keyof typeof characterSets : "all";
    const characters = characterSets[setName];
    const count = Math.min(50, Math.max(1, Number.parseInt(input.trim(), 10) || 1));
    return Array.from({ length: count }, () => Array.from({ length }, () => characters[randomIndex(characters.length)]).join("")).join("\n");
  },
};
