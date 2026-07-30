"use client";

import { useState } from "react";
import type { ToolWorkbenchProps } from "../types";
import { androidShapeDefaults, generateShapeXml } from "./engine";

function valueOf(state: Record<string, string | number | boolean>, key: keyof typeof androidShapeDefaults) {
  return state[key] ?? androidShapeDefaults[key];
}

function colorPreview(value: string) {
  return /^#[0-9a-f]{6,8}$/i.test(value) ? value : "#6750A4";
}

export function AndroidShapeWorkbench({ tab, update, run, panelHeight }: ToolWorkbenchProps) {
  const state = { ...androidShapeDefaults, ...tab.toolState };
  const [copied, setCopied] = useState(false);
  const generated = generateShapeXml(state);

  function patch(key: string, value: string | boolean) {
    update({ toolState: { ...state, [key]: value }, output: "" });
  }

  async function copyXml() {
    await navigator.clipboard.writeText(generated);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  const angle = Number(valueOf(state, "angle"));
  const cssAngle = `${(90 - angle + 360) % 360}deg`;
  const fill = state.fillMode === "gradient"
    ? state.gradientType === "radial"
      ? `radial-gradient(circle, ${colorPreview(String(state.startColor))}, ${colorPreview(String(state.endColor))})`
      : `linear-gradient(${cssAngle}, ${colorPreview(String(state.startColor))}, ${colorPreview(String(state.endColor))})`
    : colorPreview(String(state.solidColor));
  const radius = state.shape === "oval" ? "999px" : state.separateCorners
    ? `${state.topLeftRadius}px ${state.topRightRadius}px ${state.bottomRightRadius}px ${state.bottomLeftRadius}px`
    : `${state.radius}px`;

  return (
    <div className="android-builder android-shape-builder" style={{ minHeight: panelHeight }}>
      <section className="android-config-panel">
        <div className="android-panel-title"><span>属性设置</span><small>Drawable / Shape</small></div>
        <div className="android-field-grid">
          <label><span>形状</span><select value={String(state.shape)} onChange={(event) => patch("shape", event.target.value)}><option value="rectangle">矩形</option><option value="oval">圆形 / 椭圆</option><option value="line">直线</option><option value="ring">圆环</option></select></label>
          <label><span>填充</span><select value={String(state.fillMode)} onChange={(event) => patch("fillMode", event.target.value)}><option value="solid">纯色</option><option value="gradient">渐变</option></select></label>
        </div>

        {state.fillMode === "solid" ? (
          <ColorField label="填充颜色" value={String(state.solidColor)} onChange={(value) => patch("solidColor", value)} />
        ) : (
          <>
            <div className="android-field-grid">
              <label><span>渐变类型</span><select value={String(state.gradientType)} onChange={(event) => patch("gradientType", event.target.value)}><option value="linear">线性</option><option value="radial">径向</option><option value="sweep">扫描</option></select></label>
              <label><span>方向</span><select value={String(state.angle)} onChange={(event) => patch("angle", event.target.value)} disabled={state.gradientType !== "linear"}><option value="0">左 → 右</option><option value="45">左下 → 右上</option><option value="90">下 → 上</option><option value="135">右下 → 左上</option><option value="180">右 → 左</option><option value="225">右上 → 左下</option><option value="270">上 → 下</option><option value="315">左上 → 右下</option></select></label>
            </div>
            <ColorField label="起始颜色" value={String(state.startColor)} onChange={(value) => patch("startColor", value)} />
            <ColorField label="结束颜色" value={String(state.endColor)} onChange={(value) => patch("endColor", value)} />
          </>
        )}

        {state.shape === "rectangle" && (
          <fieldset className="android-fieldset">
            <legend>圆角</legend>
            <label className="android-switch-row"><span>分别设置四角</span><input type="checkbox" checked={Boolean(state.separateCorners)} onChange={(event) => patch("separateCorners", event.target.checked)} /></label>
            {state.separateCorners ? (
              <div className="android-number-grid">{(["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"] as const).map((key, index) => <NumberField key={key} label={["左上", "右上", "左下", "右下"][index]} value={String(state[key])} onChange={(value) => patch(key, value)} />)}</div>
            ) : <NumberField label="统一圆角" value={String(state.radius)} onChange={(value) => patch("radius", value)} />}
          </fieldset>
        )}

        <fieldset className="android-fieldset">
          <legend>描边</legend>
          <div className="android-number-grid"><NumberField label="宽度" value={String(state.strokeWidth)} onChange={(value) => patch("strokeWidth", value)} /><NumberField label="虚线宽度" value={String(state.dashWidth)} onChange={(value) => patch("dashWidth", value)} /></div>
          <ColorField label="描边颜色" value={String(state.strokeColor)} onChange={(value) => patch("strokeColor", value)} />
        </fieldset>

        <fieldset className="android-fieldset">
          <legend>尺寸</legend>
          <div className="android-number-grid"><NumberField label="宽度" value={String(state.width)} onChange={(value) => patch("width", value)} /><NumberField label="高度" value={String(state.height)} onChange={(value) => patch("height", value)} /></div>
        </fieldset>
      </section>

      <section className="android-preview-panel">
        <div className="android-panel-title"><span>实时预览</span><small>{state.width} × {state.height} dp</small></div>
        <div className="android-preview-stage">
          <div className={`android-shape-preview ${state.shape}`} style={{ width: `${Math.min(320, Math.max(40, Number(state.width) || 160))}px`, height: `${Math.min(220, Math.max(state.shape === "line" ? 2 : 40, Number(state.height) || 80))}px`, background: state.shape === "line" ? String(state.strokeColor) : fill, borderRadius: radius, border: Number(state.strokeWidth) > 0 && state.shape !== "line" ? `${state.strokeWidth}px ${Number(state.dashWidth) > 0 ? "dashed" : "solid"} ${colorPreview(String(state.strokeColor))}` : "none" }} />
        </div>
        <div className="android-preview-note">预览按 CSS 等比例模拟，生成结果使用 Android dp 与 Drawable 属性。</div>
      </section>

      <section className="android-code-panel">
        <div className="android-panel-title"><span>Drawable XML</span><button onClick={copyXml}>{copied ? "已复制" : "复制 XML"}</button></div>
        <pre>{generated}</pre>
        <button className="android-generate-button" onClick={run}>生成并保存到输出</button>
      </section>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="android-color-field"><span>{label}</span><input type="color" value={colorPreview(value).slice(0, 7)} onChange={(event) => onChange(event.target.value.toUpperCase())} /><input value={value} onChange={(event) => onChange(event.target.value)} spellCheck={false} /></label>;
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label><span>{label}（dp）</span><input type="number" min="0" value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}
