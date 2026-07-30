import type { ToolDefinition } from "../types";

async function transformXml(input: string, format: boolean) {
  const { XMLBuilder, XMLParser, XMLValidator } = await import("fast-xml-parser");
  const validation = XMLValidator.validate(input);
  if (validation !== true) throw new Error(`XML 第 ${validation.err.line} 行、第 ${validation.err.col} 列：${validation.err.msg}`);
  const parser = new XMLParser({ ignoreAttributes: false, preserveOrder: true, processEntities: false, trimValues: false });
  const builder = new XMLBuilder({ ignoreAttributes: false, preserveOrder: true, format, indentBy: "  ", suppressEmptyNode: false, processEntities: false });
  return builder.build(parser.parse(input)).trim();
}

export const xmlTool: ToolDefinition = {
  id: "xml",
  name: "XML 格式化",
  description: "校验、格式化或压缩 XML 文档。",
  icon: "</>",
  tint: "lavender",
  keywords: "xml format minify validate 格式化 压缩 校验",
  example: '<?xml version="1.0" encoding="UTF-8"?><service name="devkit"><endpoint method="GET">/api/tools</endpoint><enabled>true</enabled></service>',
  defaultOption: "format",
  actionLabel: "处理",
  options: { kind: "buttons", groups: [{ label: "处理方式", values: [["format", "格式化"], ["minify", "压缩"]] }] },
  process: async ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入 XML 内容");
    return await transformXml(input, option !== "minify");
  },
};
