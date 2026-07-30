"use client";

import { useRef, useState } from "react";
import type { ToolWorkbenchProps } from "../types";
import { colorFormats, contrastRatio, mixColor, parseColor, relativeLuminance } from "./engine";

export function ColorWorkbench({ tab, update, run, panelHeight }: ToolWorkbenchProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const planePointer = useRef<number | null>(null);
  let error = "";
  let parsed: ReturnType<typeof parseColor> | null = null;
  try {
    parsed = parseColor(tab.input);
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "无法识别该颜色";
  }

  const formats = parsed ? colorFormats(parsed) : null;
  const whiteContrast = parsed ? contrastRatio(parsed, "white") : 0;
  const blackContrast = parsed ? contrastRatio(parsed, "black") : 0;
  const bestText = whiteContrast >= blackContrast ? "#FFFFFF" : "#000000";
  const palette = parsed ? [
    mixColor(parsed, 255, .72),
    mixColor(parsed, 255, .38),
    formats!.hex.slice(0, 7),
    mixColor(parsed, 0, .22),
    mixColor(parsed, 0, .46),
  ] : [];

  async function copyValue(key: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied((current) => current === key ? null : current), 1400);
  }

  function chooseWithPicker(value: string) {
    update({ input: value.toUpperCase(), output: "" });
  }

  function selectHsl(h: number, s: number, l: number, a: number) {
    const hue = Math.round((h + 360) % 360);
    const saturation = Math.round(Math.min(100, Math.max(0, s)));
    const lightness = Math.round(Math.min(100, Math.max(0, l)));
    const alpha = Number(Math.min(1, Math.max(0, a)).toFixed(2));
    update({ input: alpha < 1 ? `hsla(${hue}, ${saturation}%, ${lightness}%, ${alpha})` : `hsl(${hue}, ${saturation}%, ${lightness}%)`, output: "" });
  }

  function moveColorPlane(event: React.PointerEvent<HTMLButtonElement>) {
    if (!parsed || planePointer.current !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const saturation = ((event.clientX - bounds.left) / bounds.width) * 100;
    const lightness = (1 - (event.clientY - bounds.top) / bounds.height) * 100;
    selectHsl(parsed.h, saturation, lightness, parsed.a);
  }

  return (
    <div className="color-viewer-workbench" style={{ minHeight: panelHeight }}>
      <section className="color-viewer-main">
        <div className="android-panel-title"><span>颜色查看</span><small>HEX / RGB / HSL</small></div>
        <label className="color-viewer-input">
          <input type="color" value={formats?.hex.slice(0, 7) ?? "#6750A4"} onChange={(event) => chooseWithPicker(event.target.value)} />
          <input value={tab.input} onChange={(event) => update({ input: event.target.value, output: "" })} placeholder="#6750A4、rgb(103, 80, 164)、hsl(256, 35%, 48%)" spellCheck={false} />
        </label>
        {error ? <div className="color-viewer-error">{error}</div> : parsed && formats && (
          <>
            <div className="color-picker-panel">
              <div className="color-picker-heading"><span>颜色选择面板</span><small>拖动选择饱和度与明度</small></div>
              <button
                className="color-sl-plane"
                type="button"
                aria-label="选择颜色饱和度和明度"
                style={{ backgroundColor: `hsl(${parsed.h}, 100%, 50%)` }}
                onPointerDown={(event) => { planePointer.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); moveColorPlane(event); }}
                onPointerMove={moveColorPlane}
                onPointerUp={(event) => { moveColorPlane(event); if (planePointer.current === event.pointerId) planePointer.current = null; }}
                onPointerCancel={() => { planePointer.current = null; }}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                  event.preventDefault();
                  selectHsl(parsed.h, parsed.s + (event.key === "ArrowRight" ? 2 : event.key === "ArrowLeft" ? -2 : 0), parsed.l + (event.key === "ArrowUp" ? 2 : event.key === "ArrowDown" ? -2 : 0), parsed.a);
                }}
              >
                <span className="color-plane-white" />
                <span className="color-plane-black" />
                <i style={{ left: `${parsed.s}%`, top: `${100 - parsed.l}%`, background: formats.css }} />
              </button>
              <label className="color-picker-slider hue"><span>色相</span><input type="range" min="0" max="360" value={Math.round(parsed.h)} onChange={(event) => selectHsl(Number(event.target.value), parsed.s, parsed.l, parsed.a)} /><b>{Math.round(parsed.h)}°</b></label>
              <label className="color-picker-slider alpha"><span>透明度</span><input type="range" min="0" max="100" value={Math.round(parsed.a * 100)} style={{ background: `linear-gradient(to right, transparent, hsl(${parsed.h}, ${parsed.s}%, ${parsed.l}%))` }} onChange={(event) => selectHsl(parsed.h, parsed.s, parsed.l, Number(event.target.value) / 100)} /><b>{Math.round(parsed.a * 100)}%</b></label>
            </div>
            <div className="color-hero-swatch" style={{ background: formats.css, color: bestText }}>
              <span>{formats.hex}</span>
              <strong>{bestText === "#FFFFFF" ? "适合白色文字" : "适合黑色文字"}</strong>
            </div>
            <div className="color-background-comparison">
              <div className="light"><span style={{ background: formats.css }} /><small>浅色背景</small></div>
              <div className="dark"><span style={{ background: formats.css }} /><small>深色背景</small></div>
            </div>
            <div className="color-palette-strip">
              {palette.map((color, index) => <button key={`${color}-${index}`} style={{ background: color }} onClick={() => update({ input: color, output: "" })} title={`使用 ${color}`} aria-label={`使用颜色 ${color}`} />)}
            </div>
          </>
        )}
      </section>

      <section className="color-viewer-details">
        <div className="android-panel-title"><span>颜色信息</span><button onClick={run} disabled={!parsed}>保存转换结果</button></div>
        {parsed && formats ? (
          <>
            <div className="color-format-list">
              {[["HEX", formats.hex], ["RGB", formats.rgb], ["HSL", formats.hsl]].map(([label, value]) => (
                <button key={label} onClick={() => copyValue(label, value)}><span>{label}</span><code>{value}</code><small>{copied === label ? "已复制" : "复制"}</small></button>
              ))}
            </div>
            <div className="color-metric-grid">
              <Metric label="透明度" value={`${Math.round(parsed.a * 100)}%`} />
              <Metric label="相对亮度" value={relativeLuminance(parsed).toFixed(4)} />
              <Metric label="白色对比度" value={`${whiteContrast.toFixed(2)}:1`} />
              <Metric label="黑色对比度" value={`${blackContrast.toFixed(2)}:1`} />
            </div>
            <div className="color-contrast-preview">
              <div style={{ background: formats.css, color: "#FFFFFF" }}><strong>白色文字</strong><small>{whiteContrast >= 4.5 ? "AA 正文通过" : whiteContrast >= 3 ? "适合大文字" : "对比度不足"}</small></div>
              <div style={{ background: formats.css, color: "#000000" }}><strong>黑色文字</strong><small>{blackContrast >= 4.5 ? "AA 正文通过" : blackContrast >= 3 ? "适合大文字" : "对比度不足"}</small></div>
            </div>
          </>
        ) : <div className="color-details-empty">输入有效色值后显示转换结果和对比度。</div>}
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>;
}
