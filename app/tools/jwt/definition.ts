import type { ToolDefinition } from "../types";
import { base64ToText } from "../shared/base64";

export const jwtTool: ToolDefinition = {
  id: "jwt",
  name: "JWT 解析",
  description: "在本地查看 Token 头部与载荷。",
  icon: "JWT",
  tint: "lavender",
  keywords: "jwt token payload decode 令牌",
  example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZXZraXQiLCJyb2xlIjoiZGV2ZWxvcGVyIn0.signature",
  defaultOption: "default",
  process: ({ input }) => {
    const [header, payload] = input.trim().split(".");
    if (!header || !payload) throw new Error("JWT 格式不完整");
    const decode = (part: string) => JSON.parse(base64ToText(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return `HEADER\n${JSON.stringify(decode(header), null, 2)}\n\nPAYLOAD\n${JSON.stringify(decode(payload), null, 2)}\n\n仅解析内容，未验证签名。`;
  },
};
