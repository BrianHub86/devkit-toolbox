import { androidDensityTool } from "./android-density/definition";
import { androidResourcesTool } from "./android-resources/definition";
import { androidSelectorTool } from "./android-selector/definition";
import { androidShapeTool } from "./android-shape/definition";
import { base64Tool } from "./base64/definition";
import { caseTool } from "./case/definition";
import { colorTool } from "./color/definition";
import { cronTool } from "./cron/definition";
import { csvTool } from "./csv/definition";
import { diffTool } from "./diff/definition";
import { hashTool } from "./hash/definition";
import { jsonCompareExample, jsonMergeExample, jsonRepairExample, jsonTool } from "./json/definition";
import { jsonHeroTool } from "./json-hero/definition";
import { jsonTypesTool } from "./json-types/definition";
import { jsonXmlTool } from "./json-xml/definition";
import { jwtTool } from "./jwt/definition";
import { markdownTool } from "./markdown/definition";
import { passwordTool } from "./password/definition";
import { qrTool } from "./qr/definition";
import { radixTool } from "./radix/definition";
import { regexTool } from "./regex/definition";
import { sqlTool } from "./sql/definition";
import { textTool } from "./text/definition";
import { textCleanTool } from "./text-clean/definition";
import { timestampTool } from "./timestamp/definition";
import { tomlTool } from "./toml/definition";
import type { Tool, ToolDefinition, ToolId } from "./types";
import { urlTool } from "./url/definition";
import { uuidTool } from "./uuid/definition";
import { xmlTool } from "./xml/definition";
import { yamlTool } from "./yaml/definition";

const definitions: ToolDefinition[] = [jsonTool, jsonHeroTool, yamlTool, jsonXmlTool, tomlTool, jsonTypesTool, csvTool, xmlTool, base64Tool, urlTool, timestampTool, cronTool, sqlTool, hashTool, regexTool, uuidTool, passwordTool, colorTool, jwtTool, caseTool, radixTool, textTool, textCleanTool, diffTool, markdownTool, qrTool, androidShapeTool, androidSelectorTool, androidDensityTool, androidResourcesTool];

export const toolDefinitions = Object.fromEntries(definitions.map((definition) => [definition.id, definition])) as Record<ToolId, ToolDefinition>;

export const tools: Tool[] = definitions.map(({ id, name, description, icon, tint, keywords }) => ({ id, name, description, icon, tint, keywords }));

export const examples = Object.fromEntries(definitions.map((definition) => [definition.id, definition.example])) as Record<ToolId, string>;

export const secondaryExamples = Object.fromEntries(definitions.filter((definition) => definition.secondaryExample !== undefined).map((definition) => [definition.id, definition.secondaryExample])) as Partial<Record<ToolId, string>>;

export const toolGroups = [
  { id: "json", name: "JSON工具", description: "JSON 解析、转换与令牌处理", toolIds: ["json", "json-hero", "yaml", "json-xml", "toml", "json-types", "csv", "jwt"] },
  { id: "format", name: "格式化", description: "代码与结构化数据格式化", toolIds: ["xml", "sql"] },
  { id: "common", name: "常用工具", description: "开发中高频使用的实用工具", toolIds: ["timestamp", "url", "base64", "uuid", "markdown", "regex", "cron", "radix"] },
  { id: "text", name: "文本工具", description: "文本转换、整理与统计", toolIds: ["diff", "case", "text", "text-clean"] },
  { id: "crypto", name: "编码加密", description: "摘要计算与安全内容生成", toolIds: ["hash", "password"] },
  { id: "android", name: "Android 工具", description: "Drawable、资源与屏幕尺寸辅助生成", toolIds: ["android-shape", "android-selector", "android-density", "android-resources"] },
  { id: "image", name: "图片工具", description: "颜色与二维码内容处理", toolIds: ["color", "qr"] },
] satisfies { id: string; name: string; description: string; toolIds: ToolId[] }[];

export function toolById(id: ToolId) {
  return tools.find((tool) => tool.id === id)!;
}

export function defaultOption(id: ToolId) {
  return toolDefinitions[id].defaultOption;
}

export function processTool(id: ToolId, input: string, option: string, secondaryInput = "", state: Record<string, string | number | boolean> = {}) {
  return toolDefinitions[id].process({ input, option, secondaryInput, state });
}

export { jsonCompareExample, jsonMergeExample, jsonRepairExample };
