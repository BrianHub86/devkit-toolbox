export const androidDensityDefaults = {
  value: "16",
  sourceUnit: "dp",
  density: "3",
  scaledDensity: "3",
  preset: "xxhdpi",
} satisfies Record<string, string>;

export function calculateDensity(rawState: Record<string, string | number | boolean>) {
  const state = { ...androidDensityDefaults, ...rawState };
  const value = Number(state.value);
  const density = Math.max(.1, Number(state.density) || 1);
  const scaledDensity = Math.max(.1, Number(state.scaledDensity) || density);
  const px = state.sourceUnit === "px" ? value : state.sourceUnit === "sp" ? value * scaledDensity : value * density;
  return {
    px,
    dp: px / density,
    sp: px / scaledDensity,
    density,
    scaledDensity,
  };
}

function format(value: number) {
  return Number.isFinite(value) ? Number(value.toFixed(4)).toString() : "0";
}

export function formatDensityResult(rawState: Record<string, string | number | boolean>) {
  const result = calculateDensity(rawState);
  return [
    `px  ${format(result.px)}`,
    `dp  ${format(result.dp)}`,
    `sp  ${format(result.sp)}`,
    "",
    `density  ${format(result.density)}`,
    `scaledDensity  ${format(result.scaledDensity)}`,
  ].join("\n");
}
