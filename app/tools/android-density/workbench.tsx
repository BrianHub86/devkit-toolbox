"use client";

import { useState } from "react";
import type { ToolWorkbenchProps } from "../types";
import { androidDensityDefaults, calculateDensity, formatDensityResult } from "./engine";

const presets = [
  ["mdpi", "1"],
  ["hdpi", "1.5"],
  ["xhdpi", "2"],
  ["xxhdpi", "3"],
  ["xxxhdpi", "4"],
] as const;

function format(value: number) {
  return Number(value.toFixed(4)).toString();
}

export function AndroidDensityWorkbench({ tab, update, run, panelHeight }: ToolWorkbenchProps) {
  const state = { ...androidDensityDefaults, ...tab.toolState };
  const result = calculateDensity(state);
  const [copied, setCopied] = useState(false);

  function patch(key: string, value: string) {
    update({ toolState: { ...state, [key]: value }, output: "" });
  }

  function selectPreset(name: string, density: string) {
    update({ toolState: { ...state, preset: name, density, scaledDensity: density }, output: "" });
  }

  async function copyResult() {
    await navigator.clipboard.writeText(formatDensityResult(state));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className="android-density-builder" style={{ minHeight: panelHeight }}>
      <section className="android-config-panel">
        <div className="android-panel-title"><span>换算参数</span><small>Density-independent pixels</small></div>
        <div className="android-density-input">
          <input type="number" value={String(state.value)} onChange={(event) => patch("value", event.target.value)} />
          <select value={String(state.sourceUnit)} onChange={(event) => patch("sourceUnit", event.target.value)}><option value="dp">dp</option><option value="sp">sp</option><option value="px">px</option></select>
        </div>
        <div className="android-preset-list">
          {presets.map(([name, density]) => <button className={state.preset === name ? "active" : ""} key={name} onClick={() => selectPreset(name, density)}><b>{name}</b><small>{density}×</small></button>)}
        </div>
        <div className="android-field-grid">
          <label><span>density</span><input type="number" min=".1" step=".1" value={String(state.density)} onChange={(event) => patch("density", event.target.value)} /></label>
          <label><span>scaledDensity</span><input type="number" min=".1" step=".1" value={String(state.scaledDensity)} onChange={(event) => patch("scaledDensity", event.target.value)} /></label>
        </div>
        <p className="android-form-hint">sp 使用 scaledDensity，适合验证用户字体缩放后的实际像素值。</p>
      </section>

      <section className="android-density-results">
        <div className="android-panel-title"><span>实时结果</span><button onClick={copyResult}>{copied ? "已复制" : "复制结果"}</button></div>
        <div className="android-result-cards">
          <ResultCard value={format(result.dp)} unit="dp" note={`px ÷ ${format(result.density)}`} />
          <ResultCard value={format(result.sp)} unit="sp" note={`px ÷ ${format(result.scaledDensity)}`} />
          <ResultCard value={format(result.px)} unit="px" note="实际像素" />
        </div>
        <pre className="android-formula-code">{`val px = ${state.value}f * resources.displayMetrics.${state.sourceUnit === "sp" ? "scaledDensity" : "density"}`}</pre>
        <button className="android-generate-button" onClick={run}>保存换算结果</button>
      </section>
    </div>
  );
}

function ResultCard({ value, unit, note }: { value: string; unit: string; note: string }) {
  return <div><span>{unit}</span><strong>{value}</strong><small>{note}</small></div>;
}
