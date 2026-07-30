"use client";

import { useState } from "react";
import type { ToolWorkbenchProps } from "../types";
import { androidSelectorDefaults, generateSelectorXml } from "./engine";

const stateRows = [
  { id: "pressed", name: "按下", attribute: "state_pressed" },
  { id: "selected", name: "选中", attribute: "state_selected" },
  { id: "checked", name: "勾选", attribute: "state_checked" },
  { id: "disabled", name: "禁用", attribute: 'state_enabled="false"' },
] as const;

function previewColor(value: unknown) {
  return typeof value === "string" && /^#[0-9a-f]{6,8}$/i.test(value) ? value : "#6750A4";
}

export function AndroidSelectorWorkbench({ tab, update, run, panelHeight }: ToolWorkbenchProps) {
  const state = { ...androidSelectorDefaults, ...tab.toolState };
  const [previewState, setPreviewState] = useState<"default" | "pressed" | "selected" | "checked" | "disabled">("default");
  const [copied, setCopied] = useState(false);
  const generated = generateSelectorXml(state);

  function patch(key: string, value: string | boolean) {
    update({ toolState: { ...state, [key]: value }, output: "" });
  }

  async function copyXml() {
    await navigator.clipboard.writeText(generated);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  const previewKey = `${previewState}${state.mode === "color" ? "Color" : "Drawable"}`;
  const previewValue = state[previewKey as keyof typeof state];

  return (
    <div className="android-builder android-selector-builder" style={{ minHeight: panelHeight }}>
      <section className="android-config-panel">
        <div className="android-panel-title"><span>状态配置</span><small>默认项自动置底</small></div>
        <div className="android-mode-switch">
          <button className={state.mode === "color" ? "active" : ""} onClick={() => patch("mode", "color")}>颜色 Selector</button>
          <button className={state.mode === "drawable" ? "active" : ""} onClick={() => patch("mode", "drawable")}>Drawable Selector</button>
        </div>
        <div className="android-state-list">
          {stateRows.map((row) => {
            const enabledKey = `${row.id}Enabled`;
            const valueKey = `${row.id}${state.mode === "color" ? "Color" : "Drawable"}`;
            return (
              <div className="android-state-row" key={row.id}>
                <label className="android-state-toggle"><input type="checkbox" checked={Boolean(state[enabledKey as keyof typeof state])} onChange={(event) => patch(enabledKey, event.target.checked)} /><span><b>{row.name}</b><small>{row.attribute}</small></span></label>
                {state.mode === "color"
                  ? <ColorValue value={String(state[valueKey as keyof typeof state])} disabled={!state[enabledKey as keyof typeof state]} onChange={(value) => patch(valueKey, value)} />
                  : <input className="android-resource-input" value={String(state[valueKey as keyof typeof state])} disabled={!state[enabledKey as keyof typeof state]} onChange={(event) => patch(valueKey, event.target.value)} spellCheck={false} />}
              </div>
            );
          })}
          <div className="android-state-row default">
            <div className="android-state-toggle"><span><b>默认</b><small>无状态属性 · 始终放在最后</small></span></div>
            {state.mode === "color"
              ? <ColorValue value={String(state.defaultColor)} onChange={(value) => patch("defaultColor", value)} />
              : <input className="android-resource-input" value={String(state.defaultDrawable)} onChange={(event) => patch("defaultDrawable", event.target.value)} spellCheck={false} />}
          </div>
        </div>
      </section>

      <section className="android-preview-panel">
        <div className="android-panel-title"><span>状态预览</span><small>{state.mode === "color" ? String(previewValue) : "资源引用模式"}</small></div>
        <div className="android-preview-stage selector">
          <button className={`android-selector-preview ${previewState}`} style={{ background: state.mode === "color" ? previewColor(previewValue) : "#6750A4", opacity: previewState === "disabled" ? .55 : 1 }}>示例按钮</button>
        </div>
        <div className="android-preview-tabs">
          {(["default", "pressed", "selected", "checked", "disabled"] as const).map((item) => <button className={previewState === item ? "active" : ""} key={item} onClick={() => setPreviewState(item)}>{({ default: "默认", pressed: "按下", selected: "选中", checked: "勾选", disabled: "禁用" })[item]}</button>)}
        </div>
      </section>

      <section className="android-code-panel">
        <div className="android-panel-title"><span>{state.mode === "color" ? "res/color" : "res/drawable"} XML</span><button onClick={copyXml}>{copied ? "已复制" : "复制 XML"}</button></div>
        <pre>{generated}</pre>
        <button className="android-generate-button" onClick={run}>生成并保存到输出</button>
      </section>
    </div>
  );
}

function ColorValue({ value, onChange, disabled = false }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return <div className="android-inline-color"><input type="color" value={previewColor(value).slice(0, 7)} disabled={disabled} onChange={(event) => onChange(event.target.value.toUpperCase())} /><input value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} spellCheck={false} /></div>;
}
