import type { ToolDefinition } from "../types";

type JsonObject = Record<string, unknown>;
type Definition = { name: string; value: JsonObject };

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pascalCase(value: string) {
  const result = value
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}${part.slice(1)}`)
    .join("");
  return result && /^\d/.test(result) ? `Value${result}` : result || "Value";
}

function camelCase(value: string) {
  const pascal = pascalCase(value);
  return `${pascal[0].toLowerCase()}${pascal.slice(1)}`;
}

function collectDefinitions(root: JsonObject) {
  const definitions: Definition[] = [];
  const seen = new Set<string>();
  const visit = (value: JsonObject, name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    definitions.push({ name, value });
    Object.entries(value).forEach(([key, child]) => {
      const candidate = Array.isArray(child) ? child.find(isObject) : child;
      if (isObject(candidate)) visit(candidate, `${name}${pascalCase(key)}`);
    });
  };
  visit(root, "Root");
  return definitions;
}

function sampleArray(value: unknown[]) {
  return value.find((item) => item !== null);
}

function typescriptType(value: unknown, childName: string): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return `${typescriptType(sampleArray(value), childName)}[]`;
  if (isObject(value)) return childName;
  if (typeof value === "string") return "string";
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  return "unknown";
}

function javaType(value: unknown, childName: string): string {
  if (value === null) return "Object";
  if (Array.isArray(value)) return `List<${javaType(sampleArray(value), childName)}>`;
  if (isObject(value)) return childName;
  if (typeof value === "string") return "String";
  if (typeof value === "number") return Number.isInteger(value) ? "Long" : "Double";
  if (typeof value === "boolean") return "Boolean";
  return "Object";
}

function kotlinType(value: unknown, childName: string): string {
  if (value === null) return "Any?";
  if (Array.isArray(value)) return `List<${kotlinType(sampleArray(value), childName)}>`;
  if (isObject(value)) return childName;
  if (typeof value === "string") return "String";
  if (typeof value === "number") return Number.isInteger(value) ? "Long" : "Double";
  if (typeof value === "boolean") return "Boolean";
  return "Any?";
}

function goType(value: unknown, childName: string): string {
  if (value === null) return "any";
  if (Array.isArray(value)) return `[]${goType(sampleArray(value), childName)}`;
  if (isObject(value)) return childName;
  if (typeof value === "string") return "string";
  if (typeof value === "number") return Number.isInteger(value) ? "int64" : "float64";
  if (typeof value === "boolean") return "bool";
  return "any";
}

function csharpType(value: unknown, childName: string): string {
  if (value === null) return "object?";
  if (Array.isArray(value)) return `List<${csharpType(sampleArray(value), childName)}>`;
  if (isObject(value)) return childName;
  if (typeof value === "string") return "string";
  if (typeof value === "number") return Number.isInteger(value) ? "long" : "double";
  if (typeof value === "boolean") return "bool";
  return "object?";
}

function generateTypescript(definitions: Definition[]) {
  return definitions.map(({ name, value }) => {
    const fields = Object.entries(value).map(([key, child]) => {
      const property = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
      return `  ${property}: ${typescriptType(child, `${name}${pascalCase(key)}`)};`;
    });
    return `export interface ${name} {\n${fields.join("\n")}\n}`;
  }).join("\n\n");
}

function generateJava(definitions: Definition[]) {
  const records = definitions.map(({ name, value }, index) => {
    const fields = Object.entries(value).map(([key, child]) => {
      const field = camelCase(key).replace(/[^A-Za-z0-9_$]/g, "");
      return `    ${javaType(child, `${name}${pascalCase(key)}`)} ${field}`;
    });
    return `${index === 0 ? "public " : ""}record ${name}(\n${fields.join(",\n")}\n) {}`;
  });
  return `import java.util.List;\n\n${records.join("\n\n")}`;
}

function generateKotlin(definitions: Definition[]) {
  return definitions.map(({ name, value }) => {
    const fields = Object.entries(value).map(([key, child]) => {
      const property = /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : `\`${key.replace(/`/g, "")}\``;
      return `    val ${property}: ${kotlinType(child, `${name}${pascalCase(key)}`)}`;
    });
    return `data class ${name}(\n${fields.join(",\n")}\n)`;
  }).join("\n\n");
}

function generateGo(definitions: Definition[]) {
  return `package model\n\n${definitions.map(({ name, value }) => {
    const fields = Object.entries(value).map(([key, child]) => `\t${pascalCase(key)} ${goType(child, `${name}${pascalCase(key)}`)} \`json:"${key}"\``);
    return `type ${name} struct {\n${fields.join("\n")}\n}`;
  }).join("\n\n")}`;
}

function generateCsharp(definitions: Definition[]) {
  return `using System.Collections.Generic;\nusing System.Text.Json.Serialization;\n\n${definitions.map(({ name, value }) => {
    const fields = Object.entries(value).map(([key, child]) => `    [JsonPropertyName("${key.replace(/"/g, '\\"')}")]\n    public ${csharpType(child, `${name}${pascalCase(key)}`)} ${pascalCase(key)} { get; set; }`);
    return `public class ${name}\n{\n${fields.join("\n\n")}\n}`;
  }).join("\n\n")}`;
}

export const jsonTypesTool: ToolDefinition = {
  id: "json-types",
  name: "JSON 转类型",
  description: "根据 JSON 示例生成常用编程语言的数据模型。",
  icon: "T{}",
  tint: "lavender",
  keywords: "json type interface model typescript java kotlin go csharp 类型 模型",
  example: '{"project":"DevKit","version":2,"ready":true,"owner":{"name":"Alice","roles":["admin","developer"]},"tools":[{"id":1,"name":"JSON"}]}',
  defaultOption: "typescript",
  actionLabel: "生成",
  options: {
    kind: "buttons",
    groups: [{
      label: "目标语言",
      values: [["typescript", "TypeScript"], ["java", "Java"], ["kotlin", "Kotlin"], ["go", "Go"], ["csharp", "C#"]],
    }],
  },
  process: ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入 JSON 示例");
    const parsed = JSON.parse(input) as unknown;
    if (!isObject(parsed)) throw new Error("当前版本需要以 JSON 对象作为根节点");
    const definitions = collectDefinitions(parsed);
    if (option === "java") return generateJava(definitions);
    if (option === "kotlin") return generateKotlin(definitions);
    if (option === "go") return generateGo(definitions);
    if (option === "csharp") return generateCsharp(definitions);
    return generateTypescript(definitions);
  },
};
