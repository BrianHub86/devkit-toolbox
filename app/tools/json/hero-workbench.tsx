"use client";

import { useMemo, useRef, useState } from "react";
import type { ToolWorkbenchProps } from "../types";

type JsonContainer = Record<string, unknown> | unknown[];
type Match = { path: string; keyChain: string[] };

function isContainer(value: unknown): value is JsonContainer {
  return typeof value === "object" && value !== null;
}

function childPath(parent: string, key: string, array: boolean) {
  if (array) return `${parent}[${key}]`;
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}

function valueType(value: unknown) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function valueIcon(value: unknown) {
  if (Array.isArray(value)) return "▤";
  if (isContainer(value)) return "◇";
  if (typeof value === "string") return "❝";
  if (typeof value === "number") return "#";
  if (typeof value === "boolean") return "✓";
  if (value === null) return "∅";
  return "·";
}

function valueSummary(value: unknown) {
  if (Array.isArray(value)) return `${value.length} 项`;
  if (isContainer(value)) return `${Object.keys(value).length} 个字段`;
  if (typeof value === "string") return value || '""';
  if (value === null) return "null";
  return String(value);
}

function getValueAt(root: unknown, keys: string[]) {
  return keys.reduce<unknown>((value, key) => isContainer(value) ? value[key as keyof typeof value] : undefined, root);
}

function pathForKeys(root: unknown, keys: string[]) {
  let value = root;
  let path = "$";
  keys.forEach((key) => {
    path = childPath(path, key, Array.isArray(value));
    value = isContainer(value) ? value[key as keyof typeof value] : undefined;
  });
  return path;
}

function findMatches(value: unknown, query: string, path = "$", keyChain: string[] = [], matches: Match[] = []) {
  if (!query) return matches;
  if (path.toLowerCase().includes(query) || (!isContainer(value) && valueSummary(value).toLowerCase().includes(query))) {
    matches.push({ path, keyChain });
  }
  if (!isContainer(value)) return matches;
  Object.entries(value).forEach(([key, child]) => {
    findMatches(child, query, childPath(path, key, Array.isArray(value)), [...keyChain, key], matches);
  });
  return matches;
}

function jsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) {
    return { type: "array", items: value.length ? jsonSchema(value[0]) : {} };
  }
  if (isContainer(value)) {
    return {
      type: "object",
      properties: Object.fromEntries(Object.entries(value).map(([key, child]) => [key, jsonSchema(child)])),
    };
  }
  if (value === null) return { type: "null" };
  return { type: typeof value };
}

export function JsonHeroWorkbench({ tab, update, panelHeight }: ToolWorkbenchProps) {
  const [editing, setEditing] = useState(true);
  const [draft, setDraft] = useState(tab.input);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [detailTab, setDetailTab] = useState<"json" | "schema">("json");
  const [copied, setCopied] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => {
    try {
      return { value: JSON.parse(tab.input) as unknown, error: "" };
    } catch (error) {
      return { value: undefined, error: error instanceof Error ? error.message : "JSON 内容无法解析" };
    }
  }, [tab.input]);
  const matches = useMemo(() => findMatches(parsed.value, query.trim().toLowerCase()), [parsed.value, query]);
  const selectedValue = getValueAt(parsed.value, selectedKeys);
  const selectedPath = pathForKeys(parsed.value, selectedKeys);
  const columns = useMemo(() => {
    const result: { label: string; path: string; value: JsonContainer; depth: number }[] = [];
    let value = parsed.value;
    let path = "$";
    if (!isContainer(value)) return result;
    result.push({ label: "root", path, value, depth: 0 });
    selectedKeys.forEach((key, index) => {
      if (!isContainer(value)) return;
      path = childPath(path, key, Array.isArray(value));
      value = value[key as keyof typeof value];
      if (isContainer(value)) result.push({ label: Array.isArray(value) ? `[${key}]` : key, path, value, depth: index + 1 });
    });
    return result;
  }, [parsed.value, selectedKeys]);

  async function copy(value: string, id: string) {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    window.setTimeout(() => setCopied((current) => current === id ? "" : current), 1400);
  }

  function selectMatch(match: Match, index: number) {
    setSelectedKeys(match.keyChain);
    setMatchIndex(index);
    window.requestAnimationFrame(() => {
      document.querySelector(".json-hero-columns")?.scrollTo({ left: 99999, behavior: "smooth" });
    });
  }

  if (editing) {
    return (
      <div className="json-hero-workbench json-hero-edit-mode">
        <div className="json-hero-editor">
          <div><strong>编辑 JSON</strong><span>应用后进入分栏浏览</span></div>
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} autoFocus />
          <footer>
            <button onClick={() => setEditing(false)}>取消</button>
            <button className="primary" onClick={() => {
              update({ input: draft, output: "" });
              setSelectedKeys([]);
              setEditing(false);
            }}>应用</button>
          </footer>
        </div>
      </div>
    );
  }

  if (parsed.error) {
    return (
      <div className="json-hero-error">
        <strong>JSON 解析失败</strong>
        <p>{parsed.error}</p>
        <button onClick={() => { setDraft(tab.input); setEditing(true); }}>返回编辑</button>
      </div>
    );
  }

  const detailText = JSON.stringify(detailTab === "json" ? selectedValue : jsonSchema(selectedValue), null, 2) ?? String(selectedValue);

  return (
    <div className="json-hero-workbench" style={{ minHeight: Math.max(480, panelHeight) }}>
      <div className="json-hero-toolbar">
        <div className="json-hero-breadcrumbs">
          <button onClick={() => setSelectedKeys([])}>◇ root</button>
          {selectedKeys.map((key, index) => (
            <span key={`${key}-${index}`}>
              <i>›</i>
              <button onClick={() => setSelectedKeys(selectedKeys.slice(0, index + 1))}>{key}</button>
            </span>
          ))}
        </div>
        <div className="json-hero-search">
          <span>⌕</span>
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQuery(nextQuery);
              const nextMatches = findMatches(parsed.value, nextQuery.trim().toLowerCase());
              if (nextMatches.length) selectMatch(nextMatches[0], 0);
              else setMatchIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !matches.length) return;
              const nextIndex = event.shiftKey ? (matchIndex - 1 + matches.length) % matches.length : (matchIndex + 1) % matches.length;
              selectMatch(matches[nextIndex], nextIndex);
            }}
            placeholder="搜索键、值或路径"
          />
          {query && <small>{matches.length ? `${matchIndex + 1} / ${matches.length}` : "无结果"}</small>}
          {query && <button onClick={() => { setQuery(""); searchRef.current?.focus(); }}>×</button>}
        </div>
        <button className="json-hero-edit-button" onClick={() => { setDraft(tab.input); setEditing(true); }}>✎ 编辑</button>
      </div>
      <div className="json-hero-browser">
        <div className="json-hero-columns">
          {columns.map((column) => (
            <section className="json-hero-column" key={column.path}>
              <header><span>◇</span><strong>{column.label}</strong><small>{valueType(column.value)}</small></header>
              <div>
                {Object.entries(column.value).map(([key, value]) => {
                  const active = selectedKeys[column.depth] === key;
                  return (
                    <button
                      key={key}
                      className={active ? "active" : ""}
                      onClick={() => {
                        setSelectedKeys([...selectedKeys.slice(0, column.depth), key]);
                        window.requestAnimationFrame(() => document.querySelector(".json-hero-columns")?.scrollTo({ left: 99999, behavior: "smooth" }));
                      }}
                    >
                      <span className={`json-hero-kind ${valueType(value)}`}>{valueIcon(value)}</span>
                      <strong>{Array.isArray(column.value) ? `[${key}]` : key}</strong>
                      <small>{valueSummary(value)}</small>
                      {isContainer(value) && <i>›</i>}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <aside className="json-hero-inspector">
          <header>
            <div><strong>{selectedKeys.at(-1) ?? "root"}</strong><small>{valueType(selectedValue)}</small></div>
            <span>{valueIcon(selectedValue)}</span>
          </header>
          <nav>
            <button className={detailTab === "json" ? "active" : ""} onClick={() => setDetailTab("json")}>JSON</button>
            <button className={detailTab === "schema" ? "active" : ""} onClick={() => setDetailTab("schema")}>Schema</button>
          </nav>
          <pre>{detailText}</pre>
          <footer>
            <code>{selectedPath}</code>
            <button onClick={() => copy(selectedPath, "path")}>{copied === "path" ? "已复制" : "复制路径"}</button>
            <button onClick={() => copy(detailText, "value")}>{copied === "value" ? "已复制" : "复制节点"}</button>
          </footer>
        </aside>
      </div>
    </div>
  );
}
