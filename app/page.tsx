"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { jsonPathAtSelection, parseJsonSourceRanges } from "./json-source-map";
import { TextDiffResult } from "./tools/diff/result-view";
import { defaultOption, examples, jsonCompareExample, jsonMergeExample, jsonRepairExample, processTool, secondaryExamples, toolById, toolDefinitions, toolGroups, tools } from "./tools/registry";
import type { Tool, ToolId, ToolTab } from "./tools/types";

type JsonPathMatch = {
  path: string;
  pointer: string;
  value: unknown;
};


function jsonDisplayPath(parent: string, key: string, array: boolean) {
  if (array && /^\d+$/.test(key)) return `${parent}[${key}]`;
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}

function parseJsonPath(query: string) {
  type Selector = { kind: "child" | "index" | "wildcard" | "recursive"; key?: string; index?: number };
  const value = query.trim();
  if (!value.startsWith("$")) throw new Error("JSONPath 必须以 $ 开头");
  const selectors: Selector[] = [];
  let cursor = 1;

  while (cursor < value.length) {
    if (value[cursor] === ".") {
      const recursive = value[cursor + 1] === ".";
      cursor += recursive ? 2 : 1;
      if (value[cursor] === "*") {
        selectors.push({ kind: recursive ? "recursive" : "wildcard", key: "*" });
        cursor++;
        continue;
      }
      const start = cursor;
      while (cursor < value.length && value[cursor] !== "." && value[cursor] !== "[") cursor++;
      const key = value.slice(start, cursor);
      if (!key) throw new Error(`JSONPath 在第 ${start + 1} 个字符处缺少属性名`);
      selectors.push({ kind: recursive ? "recursive" : "child", key });
      continue;
    }

    if (value[cursor] === "[") {
      const start = cursor++;
      let quote = "";
      let escaped = false;
      while (cursor < value.length) {
        const char = value[cursor];
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (quote && char === quote) quote = "";
        else if (!quote && (char === "\"" || char === "'")) quote = char;
        else if (!quote && char === "]") break;
        cursor++;
      }
      if (value[cursor] !== "]") throw new Error(`JSONPath 在第 ${start + 1} 个字符处缺少 ]`);
      const raw = value.slice(start + 1, cursor).trim();
      cursor++;
      if (raw === "*") selectors.push({ kind: "wildcard" });
      else if (/^-?\d+$/.test(raw)) selectors.push({ kind: "index", index: Number(raw) });
      else if ((raw.startsWith("\"") && raw.endsWith("\"")) || (raw.startsWith("'") && raw.endsWith("'"))) {
        const key = raw.startsWith("\"") ? JSON.parse(raw) as string : raw.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, "\\");
        selectors.push({ kind: "child", key });
      } else {
        throw new Error(`暂不支持 [${raw}]，可使用属性名、数组下标或 *`);
      }
      continue;
    }

    throw new Error(`JSONPath 在第 ${cursor + 1} 个字符处无法识别`);
  }
  return selectors;
}

function queryJsonPath(root: unknown, query: string): JsonPathMatch[] {
  const selectors = parseJsonPath(query);
  let matches: JsonPathMatch[] = [{ path: "$", pointer: "$", value: root }];

  for (const selector of selectors) {
    const next: JsonPathMatch[] = [];
    for (const match of matches) {
      if (selector.kind === "recursive") {
        const visit = (value: unknown, path: string, pointer: string) => {
          if (!isJsonContainer(value)) return;
          Object.entries(value).forEach(([key, child]) => {
            const childPath = jsonDisplayPath(path, key, Array.isArray(value));
            const childPointer = jsonChildPath(pointer, key);
            if (selector.key === "*" || key === selector.key) next.push({ path: childPath, pointer: childPointer, value: child });
            visit(child, childPath, childPointer);
          });
        };
        visit(match.value, match.path, match.pointer);
        continue;
      }
      if (!isJsonContainer(match.value)) continue;
      if (selector.kind === "wildcard") {
        Object.entries(match.value).forEach(([key, child]) => next.push({ path: jsonDisplayPath(match.path, key, Array.isArray(match.value)), pointer: jsonChildPath(match.pointer, key), value: child }));
      } else if (selector.kind === "index" && Array.isArray(match.value)) {
        const index = selector.index! < 0 ? match.value.length + selector.index! : selector.index!;
        if (index >= 0 && index < match.value.length) next.push({ path: `${match.path}[${index}]`, pointer: jsonChildPath(match.pointer, String(index)), value: match.value[index] });
      } else if (selector.kind === "child" && !Array.isArray(match.value) && Object.prototype.hasOwnProperty.call(match.value, selector.key!)) {
        next.push({ path: jsonDisplayPath(match.path, selector.key!, false), pointer: jsonChildPath(match.pointer, selector.key!), value: match.value[selector.key!] });
      }
    }
    matches = next;
  }
  return matches;
}

function parseKotlinMapQuery(query: string) {
  const match = query.trim().match(/^(\$(?:\.[A-Za-z_$][\w$]*)*|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\.(map|mapNotNull)\s*\{\s*it((?:\.[A-Za-z_$][\w$]*)*)\s*\}\s*(\.distinct\(\))?\s*$/);
  if (!match) throw new Error("Map 查询格式示例：data.map { it.tradeDate }、data.mapNotNull { it.pool } 或在末尾添加 .distinct()。");
  const [, rawBase, operation, projection, distinct] = match;
  const base = rawBase.startsWith("$") ? rawBase : `$.${rawBase}`;
  return {
    jsonPath: `${base}[*]${projection}`,
    mapNotNull: operation === "mapNotNull",
    distinct: Boolean(distinct),
  };
}

function jsonValueIdentity(value: unknown) {
  return `${value === null ? "null" : typeof value}:${JSON.stringify(value)}`;
}

function queryKotlinMap(root: unknown, query: string) {
  const parsed = parseKotlinMapQuery(query);
  const queriedMatches = queryJsonPath(root, parsed.jsonPath);
  const allMatches = parsed.mapNotNull ? queriedMatches.filter((match) => match.value !== null) : queriedMatches;
  let matches = allMatches;
  if (parsed.distinct) {
    const seen = new Set<string>();
    matches = matches.filter((match) => {
      const identity = jsonValueIdentity(match.value);
      if (seen.has(identity)) return false;
      seen.add(identity);
      return true;
    });
  }
  return { ...parsed, allMatches, matches };
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [tabs, setTabs] = useState<ToolTab[]>([]);
  const [activeTab, setActiveTab] = useState("home");
  const [megaOpen, setMegaOpen] = useState(false);
  const [catalogCollapsed, setCatalogCollapsed] = useState(true);
  const [helpCollapsed, setHelpCollapsed] = useState(true);
  const [selectedHomeGroup, setSelectedHomeGroup] = useState(toolGroups[0].id);
  const [copiedTab, setCopiedTab] = useState<string | null>(null);
  const [toolOrder, setToolOrder] = useState<ToolId[]>(tools.map((tool) => tool.id));
  const [draggedTool, setDraggedTool] = useState<ToolId | null>(null);
  const [dragTarget, setDragTarget] = useState<ToolId | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const counters = useRef<Partial<Record<ToolId, number>>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ordered = toolOrder.map((id) => tools.find((tool) => tool.id === id)).filter((tool): tool is Tool => Boolean(tool));
    return q ? ordered.filter((tool) => `${tool.name} ${tool.description} ${tool.keywords}`.toLowerCase().includes(q)) : ordered;
  }, [query, toolOrder]);

  const activeHomeGroup = toolGroups.find((group) => group.id === selectedHomeGroup) ?? toolGroups[0];
  const homeCatalogTools = query.trim()
    ? filtered
    : toolOrder
        .map((id) => tools.find((tool) => tool.id === id))
        .filter((tool): tool is Tool => tool !== undefined)
        .filter((tool) => (activeHomeGroup.toolIds as readonly ToolId[]).includes(tool.id));

  const currentTab = tabs.find((tab) => tab.key === activeTab);

  function openTool(id: ToolId) {
    setCatalogCollapsed(true);
    const instance = (counters.current[id] ?? 0) + 1;
    counters.current[id] = instance;
    const key = `${id}-${instance}-${Date.now()}`;
    setTabs((items) => [...items, { key, toolId: id, instance, input: examples[id], secondaryInput: secondaryExamples[id] ?? "", output: "", option: defaultOption(id), jsonPanelHeight: 600, panelSplitPercent: 50, inputCollapsed: false, jsonInputScrollTop: 0, jsonInputScrollLeft: 0, jsonOutputScrollTop: 0, jsonOutputScrollLeft: 0, jsonSearchQuery: "", jsonSearchResultIndex: 0, jsonResultSplitPercent: 64, jsonAutoFormatTime: true, jsonFormatNumbers: false, jsonAutoLocate: false, jsonRegexSearch: false, jsonCompareInput: jsonCompareExample, toolState: {} }]);
    setActiveTab(key);
    setHelpCollapsed(true);
  }

  function updateTab(key: string, patch: Partial<ToolTab>) {
    setTabs((items) => items.map((tab) => tab.key === key ? { ...tab, ...patch } : tab));
  }

  function closeTab(key: string) {
    setTabs((items) => {
      const index = items.findIndex((tab) => tab.key === key);
      const nextItems = items.filter((tab) => tab.key !== key);
      if (activeTab === key) setActiveTab(nextItems[Math.max(0, index - 1)]?.key ?? "home");
      return nextItems;
    });
  }

  async function runTab(tab: ToolTab) {
    try {
      const secondaryInput = tab.toolId === "json" && tab.option === "compare" ? tab.jsonCompareInput : tab.secondaryInput;
      updateTab(tab.key, { output: await processTool(tab.toolId, tab.input, tab.option, secondaryInput, tab.toolState ?? {}) });
    } catch (error) {
      updateTab(tab.key, { output: `处理失败：${error instanceof Error ? error.message : "请检查输入内容"}` });
    }
  }

  async function copyOutput(tab: ToolTab) {
    if (!tab.output) return;
    await navigator.clipboard.writeText(tab.output);
    setCopiedTab(tab.key);
    window.setTimeout(() => setCopiedTab((key) => key === tab.key ? null : key), 1600);
  }

  useEffect(() => {
    let restored: ToolId[] | null = null;
    try {
      const saved = JSON.parse(localStorage.getItem("devkit-tool-order-v1") ?? "[]") as ToolId[];
      const valid = saved.filter((id, index) => tools.some((tool) => tool.id === id) && saved.indexOf(id) === index);
      restored = [...valid, ...tools.map((tool) => tool.id).filter((id) => !valid.includes(id))];
    } catch {
      localStorage.removeItem("devkit-tool-order-v1");
    }
    if (!restored) return;
    const frame = window.requestAnimationFrame(() => setToolOrder(restored!));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function moveTool(source: ToolId, target: ToolId) {
    if (source === target) return;
    const sourceGroup = toolGroups.find((group) => (group.toolIds as readonly ToolId[]).includes(source));
    const targetGroup = toolGroups.find((group) => (group.toolIds as readonly ToolId[]).includes(target));
    if (!sourceGroup || sourceGroup.id !== targetGroup?.id) return;
    setToolOrder((current) => {
      const next = current.filter((id) => id !== source);
      next.splice(next.indexOf(target), 0, source);
      localStorage.setItem("devkit-tool-order-v1", JSON.stringify(next));
      return next;
    });
  }

  function nudgeTool(id: ToolId, direction: -1 | 1) {
    setToolOrder((current) => {
      const group = toolGroups.find((item) => (item.toolIds as readonly ToolId[]).includes(id));
      if (!group) return current;
      const categoryOrder = current.filter((toolId) => (group.toolIds as readonly ToolId[]).includes(toolId));
      const categoryIndex = categoryOrder.indexOf(id);
      const targetId = categoryOrder[categoryIndex + direction];
      if (categoryIndex < 0 || !targetId) return current;
      const index = current.indexOf(id);
      const target = current.indexOf(targetId);
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      localStorage.setItem("devkit-tool-order-v1", JSON.stringify(next));
      return next;
    });
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setActiveTab("home");
        window.setTimeout(() => searchRef.current?.focus(), 0);
      }
      if ((event.metaKey || event.ctrlKey) && /^[1-9]$/.test(event.key)) {
        const tool = tools[Number(event.key) - 1];
        if (tool) {
          event.preventDefault();
          openTool(tool.id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="devkit-app">
      <header className="site-header" onMouseLeave={() => setMegaOpen(false)}>
        <div className="site-header-inner">
          <button className="brand brand-button" onClick={() => { setActiveTab("home"); setMegaOpen(false); }} aria-label="DevKit 工具首页">
            <span className="brand-mark">D</span>
            <span><b>DevKit</b><small>开发者工具箱</small></span>
          </button>
          <nav className="global-nav" aria-label="全局导航">
            <button className={activeTab === "home" ? "active" : ""} onClick={() => { setActiveTab("home"); setMegaOpen(false); }}>首页</button>
            <button className={megaOpen ? "active" : ""} aria-expanded={megaOpen} aria-haspopup="true" onMouseEnter={() => setMegaOpen(true)} onClick={() => setMegaOpen((open) => !open)}>工具 <span aria-hidden="true">⌄</span></button>
          </nav>
          <label className="search-wrap">
            <span className="search-icon" aria-hidden="true">⌕</span>
            <input ref={searchRef} value={query} onFocus={() => { setActiveTab("home"); setMegaOpen(false); }} onChange={(e) => { setQuery(e.target.value); setActiveTab("home"); setMegaOpen(false); }} placeholder="搜索工具…" aria-label="搜索工具" />
            <kbd>⌘ K</kbd>
          </label>
          <div className="header-actions"><span className="privacy-note"><i />本地处理</span><button type="button" aria-label="界面设置">设置</button></div>
        </div>
        {megaOpen && <MegaMenu openTool={(id) => { openTool(id); setMegaOpen(false); }} />}
      </header>

      <nav className="workspace-tabs" aria-label="已打开的工具">
        <button className={`workspace-tab home-tab ${activeTab === "home" ? "active" : ""}`} onClick={() => setActiveTab("home")} aria-current={activeTab === "home" ? "page" : undefined}>
          <span className="tab-home-mark">⌂</span><span>工具首页</span>
        </button>
        {tabs.map((tab) => {
          const tool = tools.find((item) => item.id === tab.toolId)!;
          return (
            <div className={`workspace-tab ${activeTab === tab.key ? "active" : ""}`} key={tab.key}>
              <button className="tab-select" onClick={() => setActiveTab(tab.key)} aria-current={activeTab === tab.key ? "page" : undefined}>
                <span className={`tab-tool-dot ${tool.tint}`} />
                <span>{tool.name}</span><small>#{tab.instance}</small>
              </button>
              <button className="tab-close" onClick={() => closeTab(tab.key)} aria-label={`关闭 ${tool.name} #${tab.instance}`}>×</button>
            </div>
          );
        })}
      </nav>

      {activeTab === "home" ? (
        <div className="home-page">
          <section className="hero" id="top">
            <div className="hero-title">
              <p className="eyebrow">日常开发，一站处理</p>
              <h1>把常用工具放在<br /><em>一个标签页里</em></h1>
            </div>
            <div className="hero-note">
              <p>汇集 JSON、格式转换、编码、文本和 Android 资源等常用工具。少一点切换，多一点专注；所有数据都在浏览器本地处理。</p>
              <div className="stats"><span>{tools.length} 个工具</span><span>多实例标签</span><span>本地处理</span></div>
            </div>
          </section>

          <section className="tool-section" aria-labelledby="tools-title">
            <div className="home-tool-catalog">
                <aside className="home-category-rail" aria-label="工具分类">
                  <div className="home-category-rail-title"><strong>工具分类</strong><span>{tools.length}</span></div>
                  <nav>
                    {toolGroups.map((group) => (
                      <button
                        className={!query.trim() && activeHomeGroup.id === group.id ? "active" : ""}
                        type="button"
                        key={group.id}
                        onClick={() => { setSelectedHomeGroup(group.id); setQuery(""); }}
                        aria-current={!query.trim() && activeHomeGroup.id === group.id ? "page" : undefined}
                      >
                        <span className={`home-category-icon ${group.id}`}>{toolGroupIcon(group.id)}</span>
                        <strong>{group.name}</strong>
                        <small>{group.toolIds.length}</small>
                      </button>
                    ))}
                  </nav>
                </aside>

                <div className="home-catalog-main">
                  <div className="home-catalog-head">
                    <div>
                      <h2 id="tools-title">{query.trim() ? "搜索结果" : activeHomeGroup.name}</h2>
                      <p>{query.trim() ? `找到 ${filtered.length} 个与“${query.trim()}”相关的工具` : activeHomeGroup.description}</p>
                    </div>
                    <div className="home-catalog-actions">
                      <span>全部工具 <b>{tools.length}</b></span>
                      <label className="home-catalog-search">
                        <span aria-hidden="true">⌕</span>
                        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索工具（支持名称或关键词）" aria-label="在工具目录中搜索" />
                        {query && <button type="button" onClick={() => setQuery("")} aria-label="清除目录搜索">×</button>}
                      </label>
                    </div>
                  </div>

                  <div className="home-tool-list-head" aria-hidden="true"><span>工具名称</span><span>工具描述</span><span>快捷键</span></div>
                  <div className="home-tool-list">
                    {homeCatalogTools.length ? homeCatalogTools.map((tool) => {
                      const shortcutIndex = tools.indexOf(tool) + 1;
                      const category = toolGroups.find((group) => (group.toolIds as readonly ToolId[]).includes(tool.id));
                      const categoryOrder = toolOrder.filter((id) => (category?.toolIds as readonly ToolId[] | undefined)?.includes(id));
                      const categoryIndex = categoryOrder.indexOf(tool.id);
                      const sortable = !query.trim();
                      return (
                        <article
                          className={`home-tool-row tool-${tool.id} ${draggedTool === tool.id ? "dragging" : ""} ${dragTarget === tool.id && draggedTool !== tool.id ? "drag-target" : ""}`}
                          key={tool.id}
                          draggable={sortable}
                          onDragStart={(event) => { if (!sortable) return; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", tool.id); setDraggedTool(tool.id); }}
                          onDragOver={(event) => { if (!sortable) return; event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDragTarget(tool.id); }}
                          onDrop={(event) => { if (!sortable) return; event.preventDefault(); const source = event.dataTransfer.getData("text/plain") as ToolId; if (source) moveTool(source, tool.id); setDraggedTool(null); setDragTarget(null); }}
                          onDragEnd={() => { setDraggedTool(null); setDragTarget(null); }}
                        >
                          <button className="home-tool-row-main" type="button" onClick={() => openTool(tool.id)}>
                            <span className={`tool-icon ${tool.tint}`}>{tool.icon}</span>
                            <strong>{tool.name}</strong>
                            <small>{tool.description}</small>
                          </button>
                          <div className="home-tool-row-meta">
                            {shortcutIndex <= 9 ? <kbd>⌘ {shortcutIndex}</kbd> : <span>—</span>}
                            {sortable && (
                              <div className="home-row-sort-controls">
                                <span className="drag-handle" title="拖拽排序" aria-hidden="true">⠿</span>
                                <button type="button" onClick={() => nudgeTool(tool.id, -1)} disabled={categoryIndex <= 0} aria-label={`将 ${tool.name} 向前移动`}>↑</button>
                                <button type="button" onClick={() => nudgeTool(tool.id, 1)} disabled={categoryIndex < 0 || categoryIndex === categoryOrder.length - 1} aria-label={`将 ${tool.name} 向后移动`}>↓</button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    }) : (
                      <div className="home-catalog-empty" role="status">
                        <span aria-hidden="true">⌕</span>
                        <b>没有找到“{query.trim()}”</b>
                        <p>试试搜索 JSON、颜色、哈希或时间。</p>
                        <button type="button" onClick={() => setQuery("")}>清除搜索</button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
          </section>
          <footer><span>DEVKIT / 2026</span><p>每个标签独立工作，你的数据不会离开浏览器。</p><a href="#top">回到顶部 ↑</a></footer>
        </div>
      ) : currentTab ? (
        <div className={`tool-page-layout ${catalogCollapsed ? "catalog-collapsed" : ""}`}>
          <ToolCatalog activeTool={currentTab.toolId} collapsed={catalogCollapsed} setCollapsed={setCatalogCollapsed} openTool={openTool} />
          <div className="tool-page-main">
            <ToolWorkspace
              key={currentTab.key}
              tab={currentTab}
              tool={tools.find((item) => item.id === currentTab.toolId)!}
              copied={copiedTab === currentTab.key}
              update={(patch) => updateTab(currentTab.key, patch)}
              run={() => void runTab(currentTab)}
              copy={() => void copyOutput(currentTab)}
              duplicate={() => openTool(currentTab.toolId)}
              openHelp={() => setHelpCollapsed(false)}
            />
          </div>
          <ToolHelp tool={toolById(currentTab.toolId)} collapsed={helpCollapsed} setCollapsed={setHelpCollapsed} />
        </div>
      ) : null}
    </main>
  );
}

function MegaMenu({ openTool }: { openTool: (id: ToolId) => void }) {
  const columns = [["json", "format"], ["common"], ["android", "text", "crypto", "image"]];
  return (
    <div className="mega-menu" role="menu" aria-label="全部工具">
      <div className="mega-menu-inner">
        {columns.map((groupIds, columnIndex) => (
          <div className="mega-column" key={columnIndex}>
            {groupIds.map((groupId) => {
              const group = toolGroups.find((item) => item.id === groupId);
              if (!group) return null;
              return (
                <section className={`mega-group mega-group-${group.id}`} key={group.id}>
                  <div className="mega-group-head"><span>{toolGroupIcon(group.id)}</span><div><strong>{group.name}</strong><small>{group.description}</small></div></div>
                  <div className="mega-tool-list">
                    {group.toolIds.map((id) => {
                      const tool = toolById(id);
                      return <button role="menuitem" key={id} onClick={() => openTool(id)}><span className={`mini-tool-icon ${tool.tint}`}>{tool.icon}</span><span><b>{tool.name}</b><small>{tool.description}</small></span></button>;
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function toolGroupIcon(groupId: string) {
  return groupId === "json" ? "{ }" : groupId === "format" ? "</>" : groupId === "common" ? "⌘" : groupId === "text" ? "T" : groupId === "crypto" ? "#" : groupId === "android" ? "A" : "▦";
}

function ToolCatalog({ activeTool, collapsed, setCollapsed, openTool }: { activeTool: ToolId; collapsed: boolean; setCollapsed: (value: boolean) => void; openTool: (id: ToolId) => void }) {
  return (
    <aside className="tool-catalog" aria-label="工具目录">
      <div className="catalog-head"><span>工具目录</span><button onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "展开工具目录" : "收起工具目录"}>{collapsed ? "›" : "‹"}</button></div>
      {!collapsed && <div className="catalog-scroll">
        {toolGroups.map((group) => (
          <section key={group.id}>
            <h2>{group.name}</h2>
            {group.toolIds.map((id) => {
              const tool = toolById(id);
              return <button className={activeTool === id ? "active" : ""} key={id} onClick={() => openTool(id)}><span className={`mini-tool-icon ${tool.tint}`}>{tool.icon}</span><span>{tool.name}</span></button>;
            })}
          </section>
        ))}
      </div>}
    </aside>
  );
}

function ToolHelp({ tool, collapsed, setCollapsed }: { tool: Tool; collapsed: boolean; setCollapsed: (value: boolean) => void }) {
  useEffect(() => {
    if (collapsed) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setCollapsed(true); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [collapsed, setCollapsed]);

  if (collapsed) return null;

  return (
    <>
      <button className="help-backdrop" onClick={() => setCollapsed(true)} aria-label="关闭帮助" />
      <aside className="tool-help" aria-label={`${tool.name} 使用帮助`}>
        <div className="tool-help-head"><div><span>帮助中心</span><strong>{tool.name}</strong></div><button className="help-collapse" onClick={() => setCollapsed(true)} aria-label="收起帮助">×</button></div>
        <div className="help-content">
        <section><span className="help-kicker">使用说明</span><h2>{tool.name}</h2><p>{tool.description}</p><ul><li>内容只在当前浏览器中处理</li><li>输入与选项按标签独立保存</li><li>可同时打开多个工具实例</li></ul></section>
        <section><span className="help-kicker">快捷操作</span><dl><div><dt>搜索工具</dt><dd>⌘ K</dd></div><div><dt>运行处理</dt><dd>点击运行</dd></div><div><dt>调整面板</dt><dd>拖动分隔线</dd></div></dl></section>
        </div>
      </aside>
    </>
  );
}

function ToolWorkspace({ tab, tool, copied, update, run, copy, duplicate, openHelp }: {
  tab: ToolTab;
  tool: Tool;
  copied: boolean;
  update: (patch: Partial<ToolTab>) => void;
  run: () => void;
  copy: () => void;
  duplicate: () => void;
  openHelp: () => void;
}) {
  const jsonInputRef = useRef<HTMLTextAreaElement>(null);
  const jsonResizeRef = useRef<{ pointerId: number; startY: number; startHeight: number } | null>(null);
  const panelHeight = tab.jsonPanelHeight ?? 600;
  const panelSplitPercent = tab.panelSplitPercent ?? 50;
  const inputCollapsed = tab.inputCollapsed ?? false;
  const workbenchStyle = workbenchGridStyle(panelSplitPercent, inputCollapsed);
  const definition = toolDefinitions[tool.id];
  const CustomWorkbench = definition.workbench;
  const initialJsonInputScroll = useRef({ top: tab.jsonInputScrollTop ?? 0, left: tab.jsonInputScrollLeft ?? 0, enabled: tool.id === "json" });
  const [activeJsonPath, setActiveJsonPath] = useState<string | null>(null);
  const [jsonSyncVersion, setJsonSyncVersion] = useState(0);
  const [jsonSourceRanges, setJsonSourceRanges] = useState(() => tool.id === "json" ? parseJsonSourceRanges(tab.input) : new Map());
  const jsonSourceRangesInput = useRef(tab.input);

  useEffect(() => {
    if (tool.id !== "json" || jsonSourceRangesInput.current === tab.input) return;
    const timer = window.setTimeout(() => {
      const ranges = parseJsonSourceRanges(tab.input);
      jsonSourceRangesInput.current = tab.input;
      setJsonSourceRanges(ranges);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [tab.input, tool.id]);

  useEffect(() => {
    if (!initialJsonInputScroll.current.enabled) return;
    const frame = window.requestAnimationFrame(() => {
      if (!jsonInputRef.current) return;
      jsonInputRef.current.scrollTop = initialJsonInputScroll.current.top;
      jsonInputRef.current.scrollLeft = initialJsonInputScroll.current.left;
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function syncJsonFromInput() {
    if (!(tab.jsonAutoLocate ?? false)) return;
    const textarea = jsonInputRef.current;
    if (!textarea) return;
    let ranges = jsonSourceRanges;
    if (jsonSourceRangesInput.current !== tab.input) {
      ranges = parseJsonSourceRanges(tab.input);
      jsonSourceRangesInput.current = tab.input;
      setJsonSourceRanges(ranges);
    }
    setActiveJsonPath(jsonPathAtSelection(ranges, textarea.selectionStart, textarea.selectionEnd));
    setJsonSyncVersion((version) => version + 1);
  }

  function startJsonResize(event: React.PointerEvent<HTMLButtonElement>) {
    jsonResizeRef.current = { pointerId: event.pointerId, startY: event.clientY, startHeight: panelHeight };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveJsonResize(event: React.PointerEvent<HTMLButtonElement>) {
    const resize = jsonResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    update({ jsonPanelHeight: Math.min(900, Math.max(220, Math.round(resize.startHeight + event.clientY - resize.startY))) });
  }

  function stopJsonResize(event: React.PointerEvent<HTMLButtonElement>) {
    if (jsonResizeRef.current?.pointerId === event.pointerId) jsonResizeRef.current = null;
  }

  return (
    <section className="workspace-shell" aria-labelledby="workspace-title">
      <div className="workspace-head">
        <div className="workspace-identity">
          <span className={`tool-icon ${tool.tint}`}>{tool.icon}</span>
          <div><small>TOOL INSTANCE / {String(tab.instance).padStart(2, "0")}</small><h1 id="workspace-title">{tool.name}</h1><p>{tool.description}</p></div>
        </div>
        <div className="workspace-head-actions"><button className="help-button" onClick={openHelp}>帮助</button><button className="duplicate-button" onClick={duplicate}><span>＋</span>再开一个</button></div>
      </div>
      <ToolOptions id={tool.id} option={tab.option} setOption={(option) => update({ option, output: "" })} />
      {tool.id === "json" && tab.option === "repair" && <p className="option-help">可处理被重复包裹、反斜杠转义或写成成对双引号的 JSON，修复后自动格式化。</p>}
      {tool.id === "json" && tab.option === "compare" && <p className="option-help">比较 JSON 的实际结构和值，自动忽略缩进、换行以及对象属性顺序；数组顺序仍参与比较。</p>}
      {tool.id === "timestamp" && <CurrentTimePanel />}
      {CustomWorkbench ? (
        <CustomWorkbench tab={tab} copied={copied} update={update} run={run} copy={copy} panelHeight={panelHeight} />
      ) : tool.id === "timestamp" ? (
        <TimestampWorkbench tab={tab} copied={copied} update={update} run={run} copy={copy} />
      ) : tool.id === "qr" ? (
        <QrWorkbench tab={tab} update={update} run={run} />
      ) : definition.outputKind === "markdown-preview" ? (
        <MarkdownWorkbench tab={tab} copied={copied} update={update} run={run} copy={copy} panelHeight={panelHeight} />
      ) : tool.id === "json" && tab.option === "compare" ? (
        <JsonCompareWorkbench tab={tab} copied={copied} update={update} run={run} copy={copy} panelHeight={panelHeight} />
      ) : tool.id === "diff" ? (
        <div className={`compare-workbench text-compare-workbench ${inputCollapsed ? "input-collapsed" : ""}`} style={workbenchStyle}>
          {tab.output ? (
            <TextDiffResult
              output={tab.output}
              panelHeight={panelHeight}
              copied={copied}
              onEdit={() => update({ output: "" })}
              onCopy={copy}
              action={<WorkbenchAction label="重新比较" run={run} splitPercent={panelSplitPercent} setSplitPercent={(value) => update({ panelSplitPercent: value })} inputCollapsed={inputCollapsed} setInputCollapsed={(value) => update({ inputCollapsed: value })} />}
            />
          ) : (
            <>
              <label><span>原文本</span><button onClick={() => update({ input: examples.diff, secondaryInput: secondaryExamples.diff ?? "", output: "" })}>载入示例</button><textarea value={tab.input} style={{ height: panelHeight, resize: "none" }} onChange={(e) => update({ input: e.target.value, output: "" })} spellCheck={false} /></label>
              <WorkbenchAction label="比较" run={run} splitPercent={panelSplitPercent} setSplitPercent={(value) => update({ panelSplitPercent: value })} inputCollapsed={inputCollapsed} setInputCollapsed={(value) => update({ inputCollapsed: value })} />
              <label><span>新文本</span><textarea value={tab.secondaryInput} style={{ height: panelHeight, resize: "none" }} onChange={(e) => update({ secondaryInput: e.target.value, output: "" })} spellCheck={false} /></label>
            </>
          )}
        </div>
      ) : (
        <div className={`workbench ${tool.id === "json" ? "json-workbench" : ""} ${inputCollapsed ? "input-collapsed" : ""}`} style={workbenchStyle}>
          <label><span>输入</span><button onClick={() => { update({ input: tool.id === "json" && tab.option === "repair" ? jsonRepairExample : tool.id === "json" && tab.option === "merge" ? jsonMergeExample : examples[tool.id], output: "", jsonInputScrollTop: 0, jsonInputScrollLeft: 0, jsonOutputScrollTop: 0, jsonOutputScrollLeft: 0 }); setActiveJsonPath(null); }}>载入示例</button><textarea ref={tool.id === "json" ? jsonInputRef : undefined} value={tab.input} style={{ height: panelHeight, resize: "none" }} onChange={(e) => { update({ input: e.target.value }); if (tool.id === "json") setActiveJsonPath(null); }} onScroll={tool.id === "json" ? (event) => update({ jsonInputScrollTop: event.currentTarget.scrollTop, jsonInputScrollLeft: event.currentTarget.scrollLeft }) : undefined} onClick={tool.id === "json" ? syncJsonFromInput : undefined} onSelect={tool.id === "json" ? syncJsonFromInput : undefined} spellCheck={false} /></label>
          <WorkbenchAction label={tool.id === "json" && tab.option === "repair" ? "修复" : definition.actionLabel ?? "运行"} run={() => { if (tool.id === "json") update({ jsonOutputScrollTop: 0, jsonOutputScrollLeft: 0 }); run(); }} splitPercent={panelSplitPercent} setSplitPercent={(value) => update({ panelSplitPercent: value })} inputCollapsed={inputCollapsed} setInputCollapsed={(value) => update({ inputCollapsed: value })} />
          {tool.id === "json" ? (
            <JsonOutputPanel key={tab.output} output={tab.output} copied={copied} copy={copy} activePath={(tab.jsonAutoLocate ?? false) ? activeJsonPath : null} syncVersion={jsonSyncVersion} panelHeight={panelHeight} initialScrollTop={tab.jsonOutputScrollTop ?? 0} initialScrollLeft={tab.jsonOutputScrollLeft ?? 0} searchQuery={tab.jsonSearchQuery ?? ""} searchResultIndex={tab.jsonSearchResultIndex ?? 0} resultSplitPercent={tab.jsonResultSplitPercent ?? 64} autoFormatTime={tab.jsonAutoFormatTime ?? false} formatNumbers={tab.jsonFormatNumbers ?? false} autoLocate={tab.jsonAutoLocate ?? false} regexSearch={tab.jsonRegexSearch ?? false} saveSearchQuery={(query) => update({ jsonSearchQuery: query, jsonSearchResultIndex: 0 })} saveSearchResultIndex={(index) => update({ jsonSearchResultIndex: index })} setResultSplitPercent={(value) => update({ jsonResultSplitPercent: value })} setAutoFormatTime={(enabled) => update({ jsonAutoFormatTime: enabled })} setFormatNumbers={(enabled) => update({ jsonFormatNumbers: enabled })} setAutoLocate={(enabled) => { update({ jsonAutoLocate: enabled }); if (!enabled) setActiveJsonPath(null); }} setRegexSearch={(enabled) => update({ jsonRegexSearch: enabled, jsonSearchResultIndex: 0 })} saveScroll={(top, left) => update({ jsonOutputScrollTop: top, jsonOutputScrollLeft: left })} clearSync={() => setActiveJsonPath(null)} />
          ) : (
            <label><span>输出</span><button onClick={copy}>{copied ? "已复制" : "复制结果"}</button><textarea value={tab.output} style={{ height: panelHeight, resize: "none" }} readOnly placeholder="结果会显示在这里" /></label>
          )}
        </div>
      )}
      {tool.id !== "json-hero" && <button className="workspace-resize-handle" type="button" role="separator" aria-label="调整输入输出区域高度" aria-orientation="horizontal" aria-valuemin={220} aria-valuemax={900} aria-valuenow={panelHeight} onPointerDown={startJsonResize} onPointerMove={moveJsonResize} onPointerUp={stopJsonResize} onPointerCancel={stopJsonResize} onKeyDown={(event) => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); update({ jsonPanelHeight: Math.min(900, Math.max(220, panelHeight + (event.key === "ArrowDown" ? 24 : -24))) }); } }}><span /><small>拖动调整高度 · {panelHeight}px</small></button>}
      <div className="panel-foot"><span><i />仅在本地运行</span><span>此标签的输入与选项独立保存</span></div>
    </section>
  );
}

function markdownPreviewDocument(content: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:28px;color:#263048;background:#fff;font:15px/1.7 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}h1,h2,h3{line-height:1.25;color:#172038}h1{padding-bottom:10px;border-bottom:1px solid #e5e8ef}h2{margin-top:28px}a{color:#5b47e8}code{padding:2px 5px;color:#4b3cbc;background:#f1efff;border-radius:4px;font:13px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace}pre{overflow:auto;padding:14px;background:#f6f7fa;border:1px solid #e5e8ef;border-radius:8px}pre code{padding:0;background:transparent}blockquote{margin-left:0;padding:2px 16px;color:#687289;border-left:4px solid #8b7bf0}table{width:100%;border-collapse:collapse}th,td{padding:8px 10px;border:1px solid #dfe3ec;text-align:left}img{max-width:100%}</style></head><body>${content}</body></html>`;
}

function MarkdownWorkbench({ tab, copied, update, run, copy, panelHeight }: { tab: ToolTab; copied: boolean; update: (patch: Partial<ToolTab>) => void; run: () => void; copy: () => void; panelHeight: number }) {
  const splitPercent = tab.panelSplitPercent ?? 50;
  const inputCollapsed = tab.inputCollapsed ?? false;
  const failed = tab.output.startsWith("处理失败：");
  return (
    <div className={`workbench markdown-workbench ${inputCollapsed ? "input-collapsed" : ""}`} style={workbenchGridStyle(splitPercent, inputCollapsed)}>
      <label><span>Markdown</span><button onClick={() => update({ input: examples.markdown, output: "" })}>载入示例</button><textarea value={tab.input} style={{ height: panelHeight, resize: "none" }} onChange={(event) => update({ input: event.target.value, output: "" })} spellCheck={false} /></label>
      <WorkbenchAction label="转换" run={run} splitPercent={splitPercent} setSplitPercent={(value) => update({ panelSplitPercent: value })} inputCollapsed={inputCollapsed} setInputCollapsed={(value) => update({ inputCollapsed: value })} />
      <section className="markdown-output-panel" aria-label="Markdown 输出">
        <div className="markdown-output-heading"><strong>{tab.option === "html" ? "HTML 源码" : "预览"}</strong><button onClick={copy}>{copied ? "已复制" : "复制 HTML"}</button></div>
        {failed ? <div className="markdown-preview-placeholder error" style={{ height: panelHeight }}>{tab.output}</div> : tab.option === "html" ? <textarea value={tab.output} style={{ height: panelHeight, resize: "none" }} readOnly placeholder="转换后的 HTML 会显示在这里" /> : tab.output ? <iframe title="Markdown 隔离预览" sandbox="" srcDoc={markdownPreviewDocument(tab.output)} style={{ height: panelHeight }} /> : <div className="markdown-preview-placeholder" style={{ height: panelHeight }}>点击“转换”查看 Markdown 预览</div>}
      </section>
    </div>
  );
}

function workbenchGridStyle(splitPercent: number, inputCollapsed: boolean) {
  return { gridTemplateColumns: inputCollapsed ? "0px 74px minmax(0, 1fr)" : `${splitPercent}fr 74px ${100 - splitPercent}fr` };
}

function WorkbenchAction({ label, run, splitPercent, setSplitPercent, inputCollapsed, setInputCollapsed, className = "run-column" }: { label: string; run: () => void; splitPercent: number; setSplitPercent: (value: number) => void; inputCollapsed: boolean; setInputCollapsed: (value: boolean) => void; className?: string }) {
  const pointerRef = useRef<number | null>(null);

  function moveSplit(event: React.PointerEvent<HTMLButtonElement>) {
    if (pointerRef.current !== event.pointerId) return;
    const grid = event.currentTarget.parentElement?.parentElement;
    if (!grid) return;
    const rect = grid.getBoundingClientRect();
    const percent = ((event.clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.min(75, Math.max(25, Math.round(percent))));
  }

  return (
    <div className={className}>
      <button className="workspace-split-handle" type="button" role="separator" aria-label="调整左右区域宽度" aria-orientation="vertical" aria-valuemin={25} aria-valuemax={75} aria-valuenow={splitPercent} onPointerDown={(event) => { if (inputCollapsed) setInputCollapsed(false); pointerRef.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault(); }} onPointerMove={moveSplit} onPointerUp={(event) => { if (pointerRef.current === event.pointerId) pointerRef.current = null; }} onPointerCancel={() => { pointerRef.current = null; }} onKeyDown={(event) => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); if (inputCollapsed) setInputCollapsed(false); setSplitPercent(Math.min(75, Math.max(25, splitPercent + (event.key === "ArrowRight" ? 2 : -2)))); } }}><span /></button>
      <button className="workspace-collapse-button" type="button" onClick={() => setInputCollapsed(!inputCollapsed)} aria-label={inputCollapsed ? "展开输入区" : "收起输入区"} title={inputCollapsed ? "展开输入区" : "收起输入区"}><span aria-hidden="true">{inputCollapsed ? "›" : "‹"}</span></button>
      <button className="run-button" onClick={run}>{label} <span>→</span></button>
    </div>
  );
}

function QrWorkbench({ tab, update, run }: {
  tab: ToolTab;
  update: (patch: Partial<ToolTab>) => void;
  run: () => void;
}) {
  const failed = tab.output.startsWith("处理失败：");
  const size = Number(tab.option.split("|")[0]) || 256;
  const panelHeight = tab.jsonPanelHeight ?? 600;
  const splitPercent = tab.panelSplitPercent ?? 50;
  const inputCollapsed = tab.inputCollapsed ?? false;
  return (
    <div className={`qr-workbench ${inputCollapsed ? "input-collapsed" : ""}`} style={workbenchGridStyle(splitPercent, inputCollapsed)}>
      <label className="qr-input-panel">
        <span>文本或链接</span>
        <button onClick={() => update({ input: examples.qr, output: "" })}>载入示例</button>
        <textarea value={tab.input} style={{ height: panelHeight, resize: "none", flex: "none" }} onChange={(event) => update({ input: event.target.value, output: "" })} placeholder="输入网址、文字、联系方式等内容" spellCheck={false} />
        <small>{new TextEncoder().encode(tab.input).length} 字节 · 内容仅在浏览器本地处理</small>
      </label>
      <WorkbenchAction label="生成" run={run} splitPercent={splitPercent} setSplitPercent={(value) => update({ panelSplitPercent: value })} inputCollapsed={inputCollapsed} setInputCollapsed={(value) => update({ inputCollapsed: value })} className="qr-action-column" />
      <section className="qr-preview-panel" aria-label="二维码预览">
        <div className="qr-preview-heading"><span>预览</span>{tab.output && !failed && <a href={tab.output} download="devkit-qrcode.png">下载 PNG</a>}</div>
        <div className="qr-preview-canvas" style={{ height: panelHeight, minHeight: 128, flex: "none" }}>
          {failed ? <p className="qr-error">{tab.output}</p> : tab.output ? <Image src={tab.output} width={size} height={size} unoptimized alt="根据输入内容生成的二维码" /> : <div className="qr-placeholder"><span>▦</span><p>点击“生成”查看二维码</p></div>}
        </div>
      </section>
    </div>
  );
}

function JsonCompareWorkbench({ tab, copied, update, run, copy, panelHeight }: {
  tab: ToolTab;
  copied: boolean;
  update: (patch: Partial<ToolTab>) => void;
  run: () => void;
  copy: () => void;
  panelHeight: number;
}) {
  const beforeRef = useRef<HTMLTextAreaElement>(null);
  const afterRef = useRef<HTMLTextAreaElement>(null);
  const splitPercent = tab.panelSplitPercent ?? 50;
  const inputCollapsed = tab.inputCollapsed ?? false;
  const initialCompareScroll = useRef({ beforeTop: tab.jsonInputScrollTop ?? 0, beforeLeft: tab.jsonInputScrollLeft ?? 0, afterTop: tab.jsonOutputScrollTop ?? 0, afterLeft: tab.jsonOutputScrollLeft ?? 0 });

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (beforeRef.current) {
        beforeRef.current.scrollTop = initialCompareScroll.current.beforeTop;
        beforeRef.current.scrollLeft = initialCompareScroll.current.beforeLeft;
      }
      if (afterRef.current) {
        afterRef.current.scrollTop = initialCompareScroll.current.afterTop;
        afterRef.current.scrollLeft = initialCompareScroll.current.afterLeft;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      <div className={`compare-workbench json-compare-workbench ${inputCollapsed ? "input-collapsed" : ""}`} style={workbenchGridStyle(splitPercent, inputCollapsed)}>
        <label><span>原 JSON</span><button onClick={() => update({ input: examples.json, jsonCompareInput: jsonCompareExample, output: "" })}>载入示例</button><textarea ref={beforeRef} value={tab.input} style={{ height: panelHeight, resize: "none" }} onChange={(event) => update({ input: event.target.value, output: "" })} onScroll={(event) => update({ jsonInputScrollTop: event.currentTarget.scrollTop, jsonInputScrollLeft: event.currentTarget.scrollLeft })} spellCheck={false} /></label>
        <WorkbenchAction label="比较" run={run} splitPercent={splitPercent} setSplitPercent={(value) => update({ panelSplitPercent: value })} inputCollapsed={inputCollapsed} setInputCollapsed={(value) => update({ inputCollapsed: value })} />
        <label><span>新 JSON</span><textarea ref={afterRef} value={tab.jsonCompareInput} style={{ height: panelHeight, resize: "none" }} onChange={(event) => update({ jsonCompareInput: event.target.value, output: "" })} onScroll={(event) => update({ jsonOutputScrollTop: event.currentTarget.scrollTop, jsonOutputScrollLeft: event.currentTarget.scrollLeft })} spellCheck={false} /></label>
      </div>
      <div className="diff-result json-diff-result">
        <div><span>语义比较结果</span><button onClick={copy}>{copied ? "已复制" : "复制结果"}</button></div>
        {tab.output ? <pre>{tab.output.split("\n").map((line, index) => <span className={line.startsWith("+ ") ? "added" : line.startsWith("- ") ? "removed" : line.startsWith("~ ") ? "changed" : line.startsWith("@@") ? "summary" : "same"} key={`${index}-${line}`}>{line || " "}</span>)}</pre> : <p>点击“比较”，查看字段级的新增、删除和修改。</p>}
      </div>
    </>
  );
}

function timestampInputSegments(input: string) {
  return Array.from(input.matchAll(/[^\r\n,，;；]+/g)).map((match) => {
    const raw = match[0];
    const leading = raw.length - raw.trimStart().length;
    const value = raw.trim();
    const start = (match.index ?? 0) + leading;
    return { value, start, end: start + value.length };
  }).filter((segment) => segment.value);
}

function TimestampWorkbench({ tab, copied, update, run, copy }: {
  tab: ToolTab;
  copied: boolean;
  update: (patch: Partial<ToolTab>) => void;
  run: () => void;
  copy: () => void;
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const outputRefs = useRef(new Map<number, HTMLDivElement>());
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const panelHeight = tab.jsonPanelHeight ?? 600;
  const splitPercent = tab.panelSplitPercent ?? 50;
  const inputCollapsed = tab.inputCollapsed ?? false;
  const segments = useMemo(() => timestampInputSegments(tab.input), [tab.input]);
  const outputItems = useMemo(() => tab.output ? tab.output.split("\n\n") : [], [tab.output]);

  useEffect(() => {
    if (activeIndex !== null) outputRefs.current.get(activeIndex)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function highlightFromInput() {
    const cursor = inputRef.current?.selectionStart ?? 0;
    let index = segments.findIndex((segment) => cursor >= segment.start && cursor <= segment.end);
    if (index < 0) index = segments.findIndex((segment) => segment.start > cursor);
    if (index < 0 && segments.length) index = segments.length - 1;
    setActiveIndex(index < 0 ? null : index);
  }

  function clearOutputAssociation() {
    setActiveIndex(null);
  }

  return (
    <div className={`workbench timestamp-workbench ${inputCollapsed ? "input-collapsed" : ""}`} style={workbenchGridStyle(splitPercent, inputCollapsed)}>
      <label>
        <span>输入（支持换行、逗号或分号分隔）</span>
        <button onClick={() => { update({ input: examples.timestamp, output: "" }); setActiveIndex(null); }}>载入示例</button>
        <textarea
          ref={inputRef}
          value={tab.input}
          style={{ height: panelHeight, resize: "none" }}
          onChange={(event) => { update({ input: event.target.value }); setActiveIndex(null); }}
          onClick={highlightFromInput}
          onKeyUp={highlightFromInput}
          onMouseUp={highlightFromInput}
          onSelect={highlightFromInput}
          placeholder="输入 Unix 时间戳或日期，使用换行、逗号或分号分隔"
          spellCheck={false}
        />
      </label>
      <WorkbenchAction label="运行" run={run} splitPercent={splitPercent} setSplitPercent={(value) => update({ panelSplitPercent: value })} inputCollapsed={inputCollapsed} setInputCollapsed={(value) => update({ inputCollapsed: value })} />
      <section className="timestamp-output-pane" aria-label="时间戳输出">
        <div className="timestamp-output-heading"><strong>输出</strong><button onClick={copy}>{copied ? "已复制" : "复制结果"}</button></div>
        <div className="timestamp-output-list" style={{ height: panelHeight, minHeight: 128, maxHeight: panelHeight }} onMouseDown={clearOutputAssociation} onTouchStart={clearOutputAssociation}>
          {outputItems.length ? outputItems.map((item, index) => (
            <div ref={(node) => { if (node) outputRefs.current.set(index, node); else outputRefs.current.delete(index); }} className={`timestamp-output-item ${activeIndex === index ? "selected" : ""}`} key={`${index}-${item}`}>
              <span>{String(index + 1).padStart(2, "0")}</span><pre>{item}</pre>
            </div>
          )) : <p>结果会显示在这里</p>}
        </div>
      </section>
    </div>
  );
}

function CurrentTimePanel() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const refresh = () => setNow(new Date());
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <aside className="current-time-panel" aria-label="当前时间">
      <div><span>当前时间戳</span><strong>{now ? Math.floor(now.getTime() / 1000) : "—"}</strong><small>Unix 秒</small></div>
      <div><span>当前格式化时间</span><strong>{now ? now.toLocaleString() : "—"}</strong><small>本地时区</small></div>
    </aside>
  );
}

function JsonOutputPanel({ output, copied, copy, activePath, syncVersion, panelHeight, initialScrollTop, initialScrollLeft, searchQuery, searchResultIndex, resultSplitPercent, autoFormatTime, formatNumbers, autoLocate, regexSearch, saveSearchQuery, saveSearchResultIndex, setResultSplitPercent, setAutoFormatTime, setFormatNumbers, setAutoLocate, setRegexSearch, saveScroll, clearSync }: { output: string; copied: boolean; copy: () => void; activePath: string | null; syncVersion: number; panelHeight: number; initialScrollTop: number; initialScrollLeft: number; searchQuery: string; searchResultIndex: number; resultSplitPercent: number; autoFormatTime: boolean; formatNumbers: boolean; autoLocate: boolean; regexSearch: boolean; saveSearchQuery: (query: string) => void; saveSearchResultIndex: (index: number) => void; setResultSplitPercent: (value: number) => void; setAutoFormatTime: (enabled: boolean) => void; setFormatNumbers: (enabled: boolean) => void; setAutoLocate: (enabled: boolean) => void; setRegexSearch: (enabled: boolean) => void; saveScroll: (top: number, left: number) => void; clearSync: () => void }) {
  const [resolvedQuery, setResolvedQuery] = useState(searchQuery);
  const [copiedQueryResult, setCopiedQueryResult] = useState<"values" | "paths" | null>(null);
  const [viewportScrollTop, setViewportScrollTop] = useState(initialScrollTop);
  const treeRef = useRef<HTMLDivElement>(null);
  const resultSplitPointerRef = useRef<number | null>(null);
  const displaySettingsRef = useRef<HTMLDetailsElement>(null);
  const initialScroll = useRef({ top: initialScrollTop, left: initialScrollLeft });
  const pendingScroll = useRef({ top: initialScrollTop, left: initialScrollLeft });
  const scrollFrame = useRef<number | null>(null);
  const saveScrollTimer = useRef<number | null>(null);
  const saveScrollRef = useRef(saveScroll);
  const parsed = useMemo(() => {
    if (!output) return { valid: false as const, value: null };
    try {
      return { valid: true as const, value: JSON.parse(output) as unknown };
    } catch {
      return { valid: false as const, value: null };
    }
  }, [output]);
  const expandablePaths = useMemo(() => parsed.valid ? collectExpandablePaths(parsed.value) : new Set<string>(), [parsed]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(expandablePaths));
  const [queryLocateVersion, setQueryLocateVersion] = useState(0);
  const searchState = useMemo(() => parsed.valid ? analyzeJsonTreeQuery(parsed.value, resolvedQuery, regexSearch) : analyzeJsonTreeQuery(null, "", regexSearch), [parsed, regexSearch, resolvedQuery]);
  const structuredQuery = searchState.mode === "jsonpath" || searchState.mode === "map";
  const queryPanelVisible = Boolean(resolvedQuery.trim());
  const queryResultValue = useMemo(() => {
    if (!parsed.valid || searchState.mode === "error") return null;
    if (structuredQuery) return searchState.matches.map((match) => match.value);
    const filtered = filterJsonSearchResult(parsed.value, searchState.matchedPaths);
    return filtered === JSON_SEARCH_MISS ? null : filtered;
  }, [parsed, searchState, structuredQuery]);
  const currentResultIndex = searchState.matches.length ? Math.min(searchResultIndex, searchState.matches.length - 1) : 0;
  const currentQueryMatch = searchState.matches[currentResultIndex];
  const locatedPath = currentQueryMatch?.pointer ?? activePath;
  const selectionPaths = useMemo(() => jsonPathAncestors(activePath), [activePath]);
  const visibleExpanded = useMemo(() => new Set([...expanded, ...searchState.paths, ...selectionPaths]), [expanded, searchState.paths, selectionPaths]);
  const rows = useMemo(() => parsed.valid ? flattenJsonTree(parsed.value, visibleExpanded) : [], [parsed, visibleExpanded]);
  const rowIndexes = useMemo(() => {
    const indexes = new Map<string, number>();
    rows.forEach((row, index) => { if (row.kind === "node" && !indexes.has(row.path)) indexes.set(row.path, index); });
    return indexes;
  }, [rows]);
  const treeHeight = Math.max(160, panelHeight - 49);
  const firstVisibleRow = Math.max(0, Math.floor(viewportScrollTop / JSON_TREE_ROW_HEIGHT) - JSON_TREE_OVERSCAN);
  const lastVisibleRow = Math.min(rows.length, Math.ceil((viewportScrollTop + treeHeight) / JSON_TREE_ROW_HEIGHT) + JSON_TREE_OVERSCAN);
  const renderedRows = rows.slice(firstVisibleRow, lastVisibleRow);
  const activeDisplayOptions = Number(autoFormatTime) + Number(formatNumbers) + Number(autoLocate) + Number(regexSearch);

  useEffect(() => {
    saveScrollRef.current = saveScroll;
  }, [saveScroll]);

  useEffect(() => {
    const timer = window.setTimeout(() => setResolvedQuery(searchQuery), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    function closeDisplaySettings(event: PointerEvent) {
      const settings = displaySettingsRef.current;
      if (settings?.open && !settings.contains(event.target as Node)) settings.removeAttribute("open");
    }

    function closeDisplaySettingsWithKeyboard(event: KeyboardEvent) {
      if (event.key === "Escape" && displaySettingsRef.current?.open) {
        displaySettingsRef.current.removeAttribute("open");
        displaySettingsRef.current.querySelector("summary")?.focus();
      }
    }

    document.addEventListener("pointerdown", closeDisplaySettings);
    document.addEventListener("keydown", closeDisplaySettingsWithKeyboard);
    return () => {
      document.removeEventListener("pointerdown", closeDisplaySettings);
      document.removeEventListener("keydown", closeDisplaySettingsWithKeyboard);
    };
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (!treeRef.current) return;
      treeRef.current.scrollTop = initialScroll.current.top;
      treeRef.current.scrollLeft = initialScroll.current.left;
      setViewportScrollTop(initialScroll.current.top);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!locatedPath) return;
    const frame = window.requestAnimationFrame(() => {
      const tree = treeRef.current;
      const rowIndex = rowIndexes.get(locatedPath);
      if (!tree || rowIndex === undefined) return;
      const top = rowIndex * JSON_TREE_ROW_HEIGHT - tree.clientHeight / 2 + JSON_TREE_ROW_HEIGHT / 2;
      tree.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [locatedPath, queryLocateVersion, rowIndexes, syncVersion]);

  useEffect(() => () => {
    if (scrollFrame.current !== null) window.cancelAnimationFrame(scrollFrame.current);
    if (saveScrollTimer.current !== null) window.clearTimeout(saveScrollTimer.current);
    saveScrollRef.current(pendingScroll.current.top, pendingScroll.current.left);
  }, []);

  function handleTreeScroll(event: React.UIEvent<HTMLDivElement>) {
    pendingScroll.current = { top: event.currentTarget.scrollTop, left: event.currentTarget.scrollLeft };
    if (scrollFrame.current === null) {
      scrollFrame.current = window.requestAnimationFrame(() => {
        setViewportScrollTop(pendingScroll.current.top);
        scrollFrame.current = null;
      });
    }
    if (saveScrollTimer.current !== null) window.clearTimeout(saveScrollTimer.current);
    saveScrollTimer.current = window.setTimeout(() => {
      saveScrollRef.current(pendingScroll.current.top, pendingScroll.current.left);
      saveScrollTimer.current = null;
    }, 140);
  }

  function moveResultSplit(event: React.PointerEvent<HTMLButtonElement>) {
    if (resultSplitPointerRef.current !== event.pointerId) return;
    const container = event.currentTarget.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const percent = ((event.clientX - rect.left) / rect.width) * 100;
    setResultSplitPercent(Math.min(80, Math.max(35, Math.round(percent))));
  }

  function toggle(path: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (resolvedQuery !== searchQuery) {
      setResolvedQuery(searchQuery);
      saveSearchResultIndex(0);
      return;
    }
    const count = searchState.matches.length;
    if (!count) return;
    saveSearchResultIndex(event.shiftKey ? (currentResultIndex - 1 + count) % count : (currentResultIndex + 1) % count);
  }

  async function copyQueryResult(kind: "values" | "paths") {
    const content = kind === "values" ? queryResultValue : searchState.matches.map((match) => match.path);
    await navigator.clipboard.writeText(JSON.stringify(content, null, 2));
    setCopiedQueryResult(kind);
    window.setTimeout(() => setCopiedQueryResult((current) => current === kind ? null : current), 1500);
  }

  function locateQueryMatch(index: number) {
    saveSearchResultIndex(index);
    setQueryLocateVersion((version) => version + 1);
  }

  return (
    <section className="json-output-pane" aria-label="JSON 输出" onPointerDown={clearSync}>
      <div className="json-output-heading"><strong>输出</strong><button onClick={copy}>{copied ? "已复制" : "复制结果"}</button></div>
      {parsed.valid ? (
        <>
          <div className="json-tree-toolbar">
            <label className="json-tree-search">
              <span aria-hidden="true">⌕</span>
              <input value={searchQuery} onChange={(event) => saveSearchQuery(event.target.value)} onKeyDown={handleSearchKeyDown} placeholder="搜索键/值，或输入 JSONPath / map 查询…" aria-label="搜索或查询 JSON 输出" title="Enter 下一项，Shift + Enter 上一项；支持 $.data[*].tradeDate 或 data.map { it.tradeDate }" spellCheck={false} />
              {searchQuery && <b className={`json-query-mode ${searchState.mode}`}>{searchState.label}</b>}
              {searchQuery && searchState.mode !== "error" && <small>{searchState.count} 项</small>}
              {searchQuery && <button onClick={() => { saveSearchQuery(""); setResolvedQuery(""); }} aria-label="清除 JSON 搜索">×</button>}
            </label>
            <div className="json-tree-actions">
              <details className="json-display-settings" ref={displaySettingsRef}>
                <summary className={activeDisplayOptions ? "active" : ""}>功能设置{activeDisplayOptions > 0 && <span>{activeDisplayOptions}</span>}</summary>
                <div className="json-display-popover">
                  <div className="json-display-popover-head"><strong>JSON 功能</strong><small>控制搜索、显示和联动方式</small></div>
                  <label title="将普通搜索内容作为正则表达式匹配键和值"><span><b>正则搜索</b><small>例如 upRatePool|upRate</small></span><input type="checkbox" checked={regexSearch} onChange={(event) => { setRegexSearch(event.target.checked); displaySettingsRef.current?.removeAttribute("open"); }} /></label>
                  <label title="识别常见时间字段及 ISO 日期，并在原值后显示本地时间"><span><b>日期时间</b><small>显示为本地日期和时间</small></span><input type="checkbox" checked={autoFormatTime} onChange={(event) => { setAutoFormatTime(event.target.checked); displaySettingsRef.current?.removeAttribute("open"); }} /></label>
                  <label title="为数值增加本地化千分位预览"><span><b>数字千分位</b><small>例如 365290549 → 365,290,549</small></span><input type="checkbox" checked={formatNumbers} onChange={(event) => { setFormatNumbers(event.target.checked); displaySettingsRef.current?.removeAttribute("open"); }} /></label>
                  <label title="根据左侧输入框的光标或选区，自动滚动并高亮右侧对应节点"><span><b>联动定位</b><small>左侧选择时定位右侧节点</small></span><input type="checkbox" checked={autoLocate} onChange={(event) => { setAutoLocate(event.target.checked); displaySettingsRef.current?.removeAttribute("open"); }} /></label>
                </div>
              </details>
              <button onClick={() => setExpanded(expandablePaths)}>全部展开</button>
              <button onClick={() => setExpanded(new Set())}>全部收起</button>
            </div>
          </div>
          <div className={`json-output-content ${queryPanelVisible ? "with-query-results" : ""}`} style={{ height: treeHeight, gridTemplateColumns: queryPanelVisible ? `minmax(0, ${resultSplitPercent}fr) minmax(0, ${100 - resultSplitPercent}fr)` : undefined }}>
            <div className="json-tree" role="tree" ref={treeRef} onScroll={handleTreeScroll}>
              <div className="json-tree-virtual" style={{ height: rows.length * JSON_TREE_ROW_HEIGHT }}>
                {renderedRows.map((row, offset) => <JsonVirtualTreeRow row={row} query={searchState.textQuery} regexSearch={searchState.mode === "regex"} matchedPaths={searchState.matchedPaths} activePath={locatedPath} autoFormatTime={autoFormatTime} formatNumbers={formatNumbers} toggle={toggle} top={(firstVisibleRow + offset) * JSON_TREE_ROW_HEIGHT} key={row.id} />)}
              </div>
            </div>
            {queryPanelVisible && <button className="json-result-split-handle" type="button" role="separator" aria-label="调整 JSON 与搜索结果宽度" aria-orientation="vertical" aria-valuemin={35} aria-valuemax={80} aria-valuenow={resultSplitPercent} style={{ left: `${resultSplitPercent}%` }} onPointerDown={(event) => { resultSplitPointerRef.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault(); }} onPointerMove={moveResultSplit} onPointerUp={(event) => { if (resultSplitPointerRef.current === event.pointerId) resultSplitPointerRef.current = null; }} onPointerCancel={() => { resultSplitPointerRef.current = null; }} onKeyDown={(event) => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); setResultSplitPercent(Math.min(80, Math.max(35, resultSplitPercent + (event.key === "ArrowRight" ? 2 : -2)))); } }}><span /></button>}
            {queryPanelVisible && (
              <aside className={`json-query-results ${searchState.mode === "error" ? "error" : ""}`} aria-label="JSON 搜索结果">
                {searchState.error ? <p>{searchState.error}</p> : (
                  <>
                    <div className="json-query-result-head">
                      <span><b>{structuredQuery ? `${searchState.label} 结果集合` : "搜索结果"}</b><small>{searchState.translatedPath && searchState.mode === "map" ? ` → ${searchState.translatedPath}` : "双击值定位"}</small></span>
                      <div>
                        <button disabled={!searchState.matches.length || currentResultIndex === 0} onClick={() => saveSearchResultIndex(Math.max(0, currentResultIndex - 1))}>‹</button>
                        <em>{searchState.matches.length ? `${currentResultIndex + 1} / ${searchState.matches.length}` : "0 / 0"}</em>
                        <button disabled={!searchState.matches.length || currentResultIndex >= searchState.matches.length - 1} onClick={() => saveSearchResultIndex(Math.min(searchState.matches.length - 1, currentResultIndex + 1))}>›</button>
                        <button disabled={!searchState.matches.length} onClick={() => void copyQueryResult("values")}>{copiedQueryResult === "values" ? "已复制" : "复制结果"}</button>
                        <button disabled={!searchState.matches.length} onClick={() => void copyQueryResult("paths")}>{copiedQueryResult === "paths" ? "已复制" : "复制路径"}</button>
                      </div>
                    </div>
                    <pre className="json-query-code" onDoubleClick={(event) => { const target = (event.target as HTMLElement).closest<HTMLElement>("[data-match-index]"); const index = Number(target?.dataset.matchIndex); if (target && Number.isInteger(index)) locateQueryMatch(index); }}>{searchState.matches.length ? <JsonQueryResultCode source={parsed.value} matches={searchState.matches} matchedPaths={searchState.matchedPaths} includedPaths={searchState.paths} structured={structuredQuery} autoFormatTime={autoFormatTime} formatNumbers={formatNumbers} locate={locateQueryMatch} /> : "没有匹配结果"}</pre>
                  </>
                )}
              </aside>
            )}
          </div>
        </>
      ) : (
        <textarea value={output} readOnly placeholder="结果会显示在这里" style={{ height: panelHeight }} />
      )}
    </section>
  );
}

function jsonPathAncestors(path: string | null) {
  const paths = new Set<string>();
  if (!path) return paths;
  const parts = path.split("/");
  for (let index = 1; index <= parts.length; index++) paths.add(parts.slice(0, index).join("/"));
  return paths;
}

function isJsonContainer(value: unknown): value is Record<string, unknown> | unknown[] {
  return value !== null && typeof value === "object";
}

const JSON_SEARCH_MISS = Symbol("json-search-miss");

function filterJsonSearchResult(value: unknown, matchedPaths: Set<string>, path = "$"): unknown | typeof JSON_SEARCH_MISS {
  if (matchedPaths.has(path)) return value;
  if (Array.isArray(value)) {
    const matches = value
      .map((child, index) => filterJsonSearchResult(child, matchedPaths, jsonChildPath(path, String(index))))
      .filter((child) => child !== JSON_SEARCH_MISS);
    return matches.length ? matches : JSON_SEARCH_MISS;
  }
  if (isJsonContainer(value)) {
    const matches = Object.entries(value).flatMap(([key, child]) => {
      const result = filterJsonSearchResult(child, matchedPaths, jsonChildPath(path, key));
      return result === JSON_SEARCH_MISS ? [] : [[key, result] as const];
    });
    return matches.length ? Object.fromEntries(matches) : JSON_SEARCH_MISS;
  }
  return JSON_SEARCH_MISS;
}

function JsonQueryResultCode({ source, matches, matchedPaths, includedPaths, structured, autoFormatTime, formatNumbers, locate }: { source: unknown; matches: JsonPathMatch[]; matchedPaths: Set<string>; includedPaths: Set<string>; structured: boolean; autoFormatTime: boolean; formatNumbers: boolean; locate: (index: number) => void }) {
  const matchIndexes = new Map(matches.map((match, index) => [match.pointer, index]));
  if (structured) {
    return <>
      <span className="json-punctuation">[</span>{matches.length ? "\n" : ""}
      {matches.map((match, index) => <span className="json-query-hit" title={`双击定位到 ${match.path}`} onDoubleClick={(event) => { event.stopPropagation(); locate(index); }} key={`${match.pointer}-${index}`}>{"  "}{renderJsonQueryCodeValue(match.value, 1, match.pointer, matchIndexes, includedPaths, true, undefined, autoFormatTime, formatNumbers)}{index < matches.length - 1 ? <span className="json-punctuation">,</span> : null}{"\n"}</span>)}
      <span className="json-punctuation">]</span>
    </>;
  }
  return renderJsonQueryCodeValue(source, 0, "$", matchIndexes, includedPaths, false, matchedPaths, autoFormatTime, formatNumbers) ?? "没有匹配结果";
}

function renderJsonQueryCodeValue(value: unknown, level: number, path: string, matchIndexes: Map<string, number>, includedPaths: Set<string>, includeAll: boolean, matchedPaths: Set<string> | undefined, autoFormatTime: boolean, formatNumbers: boolean): ReactNode | null {
  const matchIndex = matchIndexes.get(path);
  const directlyMatched = matchIndex !== undefined || matchedPaths?.has(path) === true;
  if (!includeAll && !directlyMatched && !includedPaths.has(path)) return null;
  const includeChildren = includeAll || directlyMatched;
  const indent = "  ".repeat(level);
  const childIndent = "  ".repeat(level + 1);
  let content: ReactNode;

  if (Array.isArray(value)) {
    const children = value.flatMap((child, index) => {
      const childPath = jsonChildPath(path, String(index));
      const rendered = renderJsonQueryCodeValue(child, level + 1, childPath, matchIndexes, includedPaths, includeChildren, matchedPaths, autoFormatTime, formatNumbers);
      return rendered === null ? [] : [{ key: childPath, rendered }];
    });
    content = <><span className="json-punctuation">[</span>{children.length ? "\n" : ""}{children.map(({ key, rendered }, index) => <span key={key}>{childIndent}{rendered}{index < children.length - 1 ? <span className="json-punctuation">,</span> : null}{"\n"}</span>)}{children.length ? indent : ""}<span className="json-punctuation">]</span></>;
  } else if (isJsonContainer(value)) {
    const children = Object.entries(value).flatMap(([key, child]) => {
      const childPath = jsonChildPath(path, key);
      const rendered = renderJsonQueryCodeValue(child, level + 1, childPath, matchIndexes, includedPaths, includeChildren, matchedPaths, autoFormatTime, formatNumbers);
      return rendered === null ? [] : [{ key, path: childPath, rendered }];
    });
    content = <><span className="json-punctuation">{"{"}</span>{children.length ? "\n" : ""}{children.map(({ key, path: childPath, rendered }, index) => <span key={childPath}>{childIndent}<span className="json-key">{JSON.stringify(key)}</span><span className="json-punctuation">: </span>{rendered}{index < children.length - 1 ? <span className="json-punctuation">,</span> : null}{"\n"}</span>)}{children.length ? indent : ""}<span className="json-punctuation">{"}"}</span></>;
  } else {
    const serialized = typeof value === "string" ? JSON.stringify(value) : value === null ? "null" : String(value);
    const valueClass = value === null ? "null" : typeof value;
    const nodeKey = jsonPointerNodeKey(path);
    const formattedTime = autoFormatTime ? formatJsonTime(value, nodeKey) : null;
    const formattedNumber = formatNumbers && typeof value === "number" && Number.isFinite(value) ? new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 20 }).format(value) : null;
    content = <><span className={`json-value ${valueClass}`}>{serialized}</span>{formattedTime && <span className="json-value-enhancement time" title={`ISO：${formattedTime.iso}`}>时间 · {formattedTime.local}</span>}{formattedNumber && formattedNumber !== serialized && <span className="json-value-enhancement number">数字 · {formattedNumber}</span>}</>;
  }

  if (matchIndex === undefined || includeAll) return content;
  return <span className="json-query-hit" title={`双击定位到 ${path}`} data-match-index={matchIndex}>{content}</span>;
}

function jsonPointerNodeKey(path: string) {
  if (path === "$") return undefined;
  return path.slice(path.lastIndexOf("/") + 1).replace(/~1/g, "/").replace(/~0/g, "~");
}

function jsonChildPath(parent: string, key: string) {
  return `${parent}/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`;
}

function collectExpandablePaths(value: unknown, path = "$", paths = new Set<string>()) {
  if (!isJsonContainer(value)) return paths;
  paths.add(path);
  Object.entries(value).forEach(([key, child]) => collectExpandablePaths(child, jsonChildPath(path, key), paths));
  return paths;
}

function collectJsonMatches(value: unknown, query: string, regexSearch = false) {
  const normalized = query.trim().toLocaleLowerCase();
  const pattern = regexSearch ? new RegExp(query.trim(), "i") : null;
  const paths = new Set<string>();
  const matchedPaths = new Set<string>();
  const matches: JsonPathMatch[] = [];
  if (!normalized) return { paths, matchedPaths, matches, count: 0 };

  function visit(current: unknown, path: string, displayPath: string, key?: string): boolean {
    const ownText = `${key ?? ""} ${isJsonContainer(current) ? "" : String(current)}`;
    let matched = pattern ? pattern.test(ownText) : ownText.toLocaleLowerCase().includes(normalized);
    if (matched) {
      matchedPaths.add(path);
      matches.push({ path: displayPath, pointer: path, value: current });
    }

    if (isJsonContainer(current)) {
      Object.entries(current).forEach(([childKey, child]) => {
        if (visit(child, jsonChildPath(path, childKey), jsonDisplayPath(displayPath, childKey, Array.isArray(current)), childKey)) matched = true;
      });
    }
    if (matched && isJsonContainer(current)) paths.add(path);
    return matched;
  }

  visit(value, "$", "$");
  return { paths, matchedPaths, matches, count: matches.length };
}

function jsonMatchPaths(matches: JsonPathMatch[]) {
  const paths = new Set<string>();
  matches.forEach((match) => jsonPathAncestors(match.pointer).forEach((path) => paths.add(path)));
  return paths;
}

function analyzeJsonTreeQuery(value: unknown, query: string, regexSearch = false) {
  const trimmed = query.trim();
  if (!trimmed) return { mode: "empty" as const, label: "", paths: new Set<string>(), matchedPaths: new Set<string>(), matches: [] as JsonPathMatch[], count: 0, error: "", textQuery: "", translatedPath: "" };

  if (trimmed.startsWith("$") && !/\.map(?:NotNull)?\b/.test(trimmed)) {
    try {
      const matches = queryJsonPath(value, trimmed);
      const matchedPaths = new Set(matches.map((match) => match.pointer));
      return { mode: "jsonpath" as const, label: "JSONPath", paths: jsonMatchPaths(matches), matchedPaths, matches, count: matches.length, error: "", textQuery: "", translatedPath: trimmed };
    } catch (error) {
      return { mode: "error" as const, label: "JSONPath", paths: new Set<string>(), matchedPaths: new Set<string>(), matches: [] as JsonPathMatch[], count: 0, error: error instanceof Error ? error.message : "JSONPath 无法解析", textQuery: "", translatedPath: trimmed };
    }
  }

  if (/\.map(?:NotNull)?\b/.test(trimmed)) {
    try {
      const result = queryKotlinMap(value, trimmed);
      return { mode: "map" as const, label: "Map", paths: jsonMatchPaths(result.allMatches), matchedPaths: new Set(result.allMatches.map((match) => match.pointer)), matches: result.matches, count: result.matches.length, error: "", textQuery: "", translatedPath: result.jsonPath };
    } catch (error) {
      return { mode: "error" as const, label: "Map", paths: new Set<string>(), matchedPaths: new Set<string>(), matches: [] as JsonPathMatch[], count: 0, error: error instanceof Error ? error.message : "Map 查询无法解析", textQuery: "", translatedPath: "" };
    }
  }

  try {
    const result = collectJsonMatches(value, trimmed, regexSearch);
    return { mode: regexSearch ? "regex" as const : "text" as const, label: regexSearch ? "正则" : "文本", ...result, error: "", textQuery: trimmed, translatedPath: "" };
  } catch (error) {
    return { mode: "error" as const, label: "正则", paths: new Set<string>(), matchedPaths: new Set<string>(), matches: [] as JsonPathMatch[], count: 0, error: error instanceof Error ? `正则表达式无效：${error.message}` : "正则表达式无效", textQuery: "", translatedPath: "" };
  }
}

function HighlightJsonText({ text, query, regexSearch }: { text: string; query: string; regexSearch: boolean }) {
  if (regexSearch) {
    const matches: Array<{ index: number; value: string }> = [];
    try {
      const pattern = new RegExp(query, "gi");
      let match = pattern.exec(text);
      while (match) {
        if (match[0]) matches.push({ index: match.index, value: match[0] });
        if (!match[0]) pattern.lastIndex += 1;
        match = pattern.exec(text);
      }
    } catch {
      return text;
    }
    if (!matches.length) return text;
    const parts: ReactNode[] = [];
    let cursor = 0;
    matches.forEach((match) => {
      if (match.index > cursor) parts.push(text.slice(cursor, match.index));
      parts.push(<mark key={`${match.index}-${match.value}`}>{match.value}</mark>);
      cursor = match.index + match.value.length;
    });
    if (cursor < text.length) parts.push(text.slice(cursor));
    return <>{parts}</>;
  }
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return text;
  const parts: ReactNode[] = [];
  const lower = text.toLocaleLowerCase();
  let cursor = 0;
  let index = lower.indexOf(normalized);
  while (index >= 0) {
    if (index > cursor) parts.push(text.slice(cursor, index));
    parts.push(<mark key={`${index}-${text.slice(index, index + normalized.length)}`}>{text.slice(index, index + normalized.length)}</mark>);
    cursor = index + normalized.length;
    index = lower.indexOf(normalized, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

const JSON_TREE_ROW_HEIGHT = 23;
const JSON_TREE_OVERSCAN = 18;

type JsonTreeRow = {
  id: string;
  kind: "node" | "close";
  path: string;
  level: number;
  nodeKey?: string;
  value?: unknown;
  container?: boolean;
  open?: boolean;
  count?: number;
  opening?: string;
  closing: string;
};

function flattenJsonTree(value: unknown, expanded: Set<string>) {
  const rows: JsonTreeRow[] = [];

  function visit(current: unknown, path: string, level: number, nodeKey?: string) {
    const container = isJsonContainer(current);
    const open = container && expanded.has(path);
    const entries = container ? Object.entries(current) : [];
    const array = Array.isArray(current);
    const closing = array ? "]" : "}";
    rows.push({ id: path, kind: "node", path, level, nodeKey, value: current, container, open, count: entries.length, opening: array ? "[" : "{", closing });
    if (!open) return;
    entries.forEach(([key, child]) => visit(child, jsonChildPath(path, key), level + 1, key));
    rows.push({ id: `${path}:close`, kind: "close", path, level: level + 1, closing });
  }

  visit(value, "$", 0);
  return rows;
}

function isTimeFieldName(key: string | undefined) {
  if (!key) return false;
  const lower = key.toLocaleLowerCase();
  if (["time", "date", "datetime", "timestamp", "created", "updated", "modified", "expired", "expires"].includes(lower)) return true;
  if (/(?:^|[_-])(?:time|date|datetime|timestamp|created|updated|modified|expired|expires|started|ended)(?:$|[_-])/.test(lower)) return true;
  return /(?:Time|Date|DateTime|Timestamp|CreatedAt|UpdatedAt|ModifiedAt|ExpiredAt|ExpiresAt|StartedAt|EndedAt)$/.test(key);
}

function formatJsonTime(value: unknown, key: string | undefined) {
  let milliseconds: number | null = null;
  const numericTimestamp = typeof value === "number" || (typeof value === "string" && /^-?\d{10}(?:\d{3})?$/.test(value));
  const timeContext = isTimeFieldName(key) || key === undefined || arrayIndex(key);
  if (numericTimestamp && timeContext) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) milliseconds = Math.abs(numeric) < 100_000_000_000 ? numeric * 1000 : numeric;
  } else if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(value)) {
    milliseconds = Date.parse(value);
  }
  if (milliseconds === null || !Number.isFinite(milliseconds)) return null;
  const date = new Date(milliseconds);
  const year = date.getFullYear();
  if (year < 2000 || year > 2100) return null;
  const pad = (part: number) => String(part).padStart(2, "0");
  return {
    local: `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
    iso: date.toISOString(),
  };
}

function JsonVirtualTreeRow({ row, query, regexSearch, matchedPaths, activePath, autoFormatTime, formatNumbers, toggle, top }: {
  row: JsonTreeRow;
  query: string;
  regexSearch: boolean;
  matchedPaths: Set<string>;
  activePath: string | null;
  autoFormatTime: boolean;
  formatNumbers: boolean;
  toggle: (path: string) => void;
  top: number;
}) {
  if (row.kind === "close") return <div className="json-tree-row json-tree-close json-tree-virtual-row" style={{ top, paddingLeft: (row.level + 1) * 18 }}>{row.closing}</div>;

  const keyLabel = row.nodeKey === undefined ? null : arrayIndex(row.nodeKey) ? <span className="json-index">{row.nodeKey}</span> : <span className="json-key">&quot;<HighlightJsonText text={row.nodeKey} query={query} regexSearch={regexSearch} />&quot;</span>;
  const rowClass = `json-tree-row json-tree-virtual-row ${matchedPaths.has(row.path) ? "query-matched" : ""} ${activePath === row.path ? "sync-selected" : ""}`;
  if (!row.container) {
    const serialized = typeof row.value === "string" ? `"${row.value}"` : row.value === null ? "null" : String(row.value);
    const valueClass = row.value === null ? "null" : typeof row.value;
    const formattedTime = autoFormatTime ? formatJsonTime(row.value, row.nodeKey) : null;
    const formattedNumber = formatNumbers && typeof row.value === "number" && Number.isFinite(row.value) ? new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 20 }).format(row.value) : null;
    return <div className={rowClass} style={{ top, paddingLeft: (row.level + 1) * 18 }} role="treeitem" aria-level={row.level + 1} aria-selected={activePath === row.path}>{keyLabel}{keyLabel && <span className="json-punctuation">: </span>}<span className={`json-value ${valueClass}`}><HighlightJsonText text={serialized} query={query} regexSearch={regexSearch} /></span>{formattedTime && <span className="json-value-enhancement time" title={`ISO：${formattedTime.iso}`}>时间 · {formattedTime.local}</span>}{formattedNumber && formattedNumber !== serialized && <span className="json-value-enhancement number">数字 · {formattedNumber}</span>}</div>;
  }

  return (
    <div className={rowClass} style={{ top, paddingLeft: (row.level + 1) * 18 }} role="treeitem" aria-level={row.level + 1} aria-expanded={row.open} aria-selected={activePath === row.path}>
      <button className={`json-tree-toggle ${row.open ? "open" : ""}`} onClick={() => toggle(row.path)} aria-label={`${row.open ? "收起" : "展开"} ${row.nodeKey ?? "JSON 根节点"}`}>›</button>
      {keyLabel}{keyLabel && <span className="json-punctuation">: </span>}<span className="json-punctuation">{row.opening}</span>
      {!row.open && <button className="json-tree-summary" onClick={() => toggle(row.path)}>{row.count} 项 {row.closing}</button>}
    </div>
  );
}

function arrayIndex(value: string) {
  return /^\d+$/.test(value);
}

function ToolOptions({ id, option, setOption }: { id: ToolId; option: string; setOption: (value: string) => void }) {
  const definition = toolDefinitions[id].options;
  if (!definition) return null;
  if (definition.kind === "text") return <label className="single-option"><span>{definition.label}</span><input value={option} onChange={(event) => setOption(event.target.value)} spellCheck={false} /></label>;

  const parts = definition.separator ? option.split(definition.separator) : [];
  const groups = definition.groups.map((group) => {
    const selected = definition.separator && group.partIndex !== undefined ? (parts[group.partIndex] ?? "") : option;
    return (
      <div className="options" key={group.label}>
        <span>{group.label}</span>
        {group.values.map(([value, label]) => <button className={selected === value ? "selected" : ""} onClick={() => {
          if (definition.separator && group.partIndex !== undefined) {
            const next = [...parts];
            next[group.partIndex] = value;
            setOption(next.join(definition.separator));
          } else {
            setOption(value);
          }
        }} key={value}>{label}</button>)}
      </div>
    );
  });
  return groups.length > 1 ? <div className="qr-options">{groups}</div> : groups[0];
}
