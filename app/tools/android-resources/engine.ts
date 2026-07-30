function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "\\'").replace(/"/g, '\\"');
}

export function parseResourceLines(input: string) {
  return input.split(/\r?\n/).map((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("# ") || trimmed.startsWith("//")) return null;
    const separator = trimmed.indexOf("=");
    if (separator < 1) throw new Error(`第 ${index + 1} 行缺少 name=value`);
    const name = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`第 ${index + 1} 行资源名不合法：${name}`);
    if (!value) throw new Error(`第 ${index + 1} 行资源值为空`);
    return { name, value };
  }).filter((item): item is { name: string; value: string } => Boolean(item));
}

export function generateResourcesXml(input: string, option: string) {
  const resources = parseResourceLines(input);
  if (!resources.length) throw new Error("请输入至少一条资源，格式为 name=value");
  const tag = option === "dimens" ? "dimen" : option === "strings" ? "string" : "color";
  const lines = ['<?xml version="1.0" encoding="utf-8"?>', "<resources>"];
  resources.forEach(({ name, value }) => {
    const outputValue = option === "dimens" && /^-?\d+(?:\.\d+)?$/.test(value) ? `${value}dp` : option === "strings" ? escapeXml(value) : value;
    lines.push(`    <${tag} name="${name}">${outputValue}</${tag}>`);
  });
  lines.push("</resources>");
  return lines.join("\n");
}
