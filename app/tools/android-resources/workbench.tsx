"use client";

import { useState } from "react";
import type { ToolWorkbenchProps } from "../types";
import { generateResourcesXml } from "./engine";

const samples = {
  colors: "brand_primary=#6750A4\nbrand_secondary=#9C7BEF\nsurface=#FFFBFE\non_surface=#1C1B1F",
  dimens: "space_xs=4\nspace_sm=8\nspace_md=16\ncorner_large=20dp\ntext_title=20sp",
  strings: "app_name=DevKit\nshape_generator=Shape 生成器\ncopy_xml=复制 XML\ngenerate_success=生成成功",
};

const meta = {
  colors: { title: "colors.xml", hint: "颜色支持 #RRGGBB、#AARRGGBB 或资源引用" },
  dimens: { title: "dimens.xml", hint: "纯数字默认补充 dp，也可以直接填写 sp、px" },
  strings: { title: "strings.xml", hint: "自动转义 XML 特殊字符" },
};

export function AndroidResourcesWorkbench({ tab, update, run, panelHeight }: ToolWorkbenchProps) {
  const [copied, setCopied] = useState(false);
  const current = meta[tab.option as keyof typeof meta] ?? meta.colors;
  let generated = "";
  let error = "";
  try {
    generated = generateResourcesXml(tab.input, tab.option);
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "请检查资源内容";
  }

  function changeMode(mode: keyof typeof samples) {
    update({ option: mode, input: samples[mode], output: "" });
  }

  async function copyXml() {
    if (!generated) return;
    await navigator.clipboard.writeText(generated);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className="android-resource-builder" style={{ minHeight: panelHeight }}>
      <section className="android-resource-input-panel">
        <div className="android-panel-title"><span>资源列表</span><small>每行 name=value</small></div>
        <div className="android-mode-switch">
          <button className={tab.option === "colors" ? "active" : ""} onClick={() => changeMode("colors")}>Colors</button>
          <button className={tab.option === "dimens" ? "active" : ""} onClick={() => changeMode("dimens")}>Dimens</button>
          <button className={tab.option === "strings" ? "active" : ""} onClick={() => changeMode("strings")}>Strings</button>
        </div>
        <textarea value={tab.input} onChange={(event) => update({ input: event.target.value, output: "" })} spellCheck={false} />
        <small className="android-form-hint">{current.hint}</small>
      </section>
      <section className="android-code-panel">
        <div className="android-panel-title"><span>{current.title}</span><button onClick={copyXml} disabled={!generated}>{copied ? "已复制" : "复制 XML"}</button></div>
        {error ? <div className="android-resource-error">{error}</div> : <pre>{generated}</pre>}
        <button className="android-generate-button" onClick={run} disabled={!generated}>生成并保存到输出</button>
      </section>
    </div>
  );
}
