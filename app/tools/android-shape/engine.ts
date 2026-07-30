export const androidShapeDefaults = {
  shape: "rectangle",
  fillMode: "gradient",
  solidColor: "#6750A4",
  startColor: "#6750A4",
  centerColor: "",
  endColor: "#9C7BEF",
  gradientType: "linear",
  angle: "0",
  radius: "16",
  topLeftRadius: "16",
  topRightRadius: "16",
  bottomRightRadius: "16",
  bottomLeftRadius: "16",
  separateCorners: false,
  strokeWidth: "1",
  strokeColor: "#806750A4",
  dashWidth: "0",
  dashGap: "0",
  width: "240",
  height: "96",
  paddingLeft: "0",
  paddingTop: "0",
  paddingRight: "0",
  paddingBottom: "0",
} satisfies Record<string, string | boolean>;

type ShapeState = typeof androidShapeDefaults;

function xml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function dp(value: string) {
  const number = Number(value);
  return Number.isFinite(number) ? `${Math.max(0, number)}dp` : "0dp";
}

function normalizeShapeState(state: Record<string, string | number | boolean>): ShapeState {
  return { ...androidShapeDefaults, ...state } as ShapeState;
}

export function generateShapeXml(rawState: Record<string, string | number | boolean>) {
  const state = normalizeShapeState(rawState);
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<shape xmlns:android="http://schemas.android.com/apk/res/android"',
    `    android:shape="${xml(state.shape)}">`,
  ];

  if (state.fillMode === "gradient") {
    lines.push("", "    <gradient");
    lines.push(`        android:type="${xml(state.gradientType)}"`);
    if (state.gradientType === "linear") lines.push(`        android:angle="${xml(state.angle)}"`);
    if (state.gradientType === "radial") lines.push(`        android:gradientRadius="${dp(state.width)}"`);
    lines.push(`        android:startColor="${xml(state.startColor)}"`);
    if (state.centerColor.trim()) lines.push(`        android:centerColor="${xml(state.centerColor)}"`);
    lines.push(`        android:endColor="${xml(state.endColor)}" />`);
  } else {
    lines.push("", `    <solid android:color="${xml(state.solidColor)}" />`);
  }

  if (state.shape === "rectangle") {
    lines.push("");
    if (state.separateCorners) {
      lines.push("    <corners");
      lines.push(`        android:topLeftRadius="${dp(state.topLeftRadius)}"`);
      lines.push(`        android:topRightRadius="${dp(state.topRightRadius)}"`);
      lines.push(`        android:bottomRightRadius="${dp(state.bottomRightRadius)}"`);
      lines.push(`        android:bottomLeftRadius="${dp(state.bottomLeftRadius)}" />`);
    } else lines.push(`    <corners android:radius="${dp(state.radius)}" />`);
  }

  if (Number(state.strokeWidth) > 0) {
    lines.push("", "    <stroke");
    lines.push(`        android:width="${dp(state.strokeWidth)}"`);
    lines.push(`        android:color="${xml(state.strokeColor)}"`);
    if (Number(state.dashWidth) > 0) {
      lines.push(`        android:dashWidth="${dp(state.dashWidth)}"`);
      lines.push(`        android:dashGap="${dp(state.dashGap)}"`);
    }
    lines.push("        />");
  }

  if (Number(state.width) > 0 || Number(state.height) > 0) {
    lines.push("", "    <size");
    if (Number(state.width) > 0) lines.push(`        android:width="${dp(state.width)}"`);
    if (Number(state.height) > 0) lines.push(`        android:height="${dp(state.height)}"`);
    lines.push("        />");
  }

  if ([state.paddingLeft, state.paddingTop, state.paddingRight, state.paddingBottom].some((value) => Number(value) > 0)) {
    lines.push("", "    <padding");
    lines.push(`        android:left="${dp(state.paddingLeft)}"`);
    lines.push(`        android:top="${dp(state.paddingTop)}"`);
    lines.push(`        android:right="${dp(state.paddingRight)}"`);
    lines.push(`        android:bottom="${dp(state.paddingBottom)}" />`);
  }

  lines.push("", "</shape>");
  return lines.join("\n");
}
