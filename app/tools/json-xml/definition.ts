import type { ToolDefinition } from "../types";

export const jsonXmlTool: ToolDefinition = {
  id: "json-xml",
  name: "JSON ↔ XML",
  description: "在 JSON 对象与 XML 文档之间双向转换。",
  icon: "JX",
  tint: "olive",
  keywords: "json xml convert attribute text 转换 属性 节点",
  example: '{"service":{"@_name":"DevKit","endpoint":{"@_method":"GET","#text":"/api/tools"},"enabled":true}}',
  defaultOption: "json-to-xml",
  actionLabel: "转换",
  options: {
    kind: "buttons",
    groups: [{
      label: "转换方向",
      values: [["json-to-xml", "JSON → XML"], ["xml-to-json", "XML → JSON"]],
    }],
  },
  process: async ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入 JSON 或 XML 内容");
    const { XMLBuilder, XMLParser, XMLValidator } = await import("fast-xml-parser");
    if (option === "xml-to-json") {
      const validation = XMLValidator.validate(input);
      if (validation !== true) throw new Error(`XML 第 ${validation.err.line} 行、第 ${validation.err.col} 列：${validation.err.msg}`);
      const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text", parseTagValue: true, trimValues: true });
      return JSON.stringify(parser.parse(input), null, 2);
    }
    const parsed = JSON.parse(input) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("JSON 顶层必须是包含根节点的对象");
    if (Object.keys(parsed).length !== 1) throw new Error("XML 只能有一个根节点，请让 JSON 顶层只保留一个属性");
    const builder = new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text", format: true, indentBy: "  ", suppressEmptyNode: false });
    return builder.build(parsed).trim();
  },
};
