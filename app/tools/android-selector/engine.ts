export const androidSelectorDefaults = {
  mode: "color",
  pressedEnabled: true,
  selectedEnabled: false,
  checkedEnabled: false,
  disabledEnabled: true,
  pressedColor: "#5140CC",
  selectedColor: "#5B47E8",
  checkedColor: "#3F8F72",
  disabledColor: "#B9BECA",
  defaultColor: "#6750A4",
  pressedDrawable: "@drawable/bg_button_pressed",
  selectedDrawable: "@drawable/bg_button_selected",
  checkedDrawable: "@drawable/bg_button_checked",
  disabledDrawable: "@drawable/bg_button_disabled",
  defaultDrawable: "@drawable/bg_button_default",
} satisfies Record<string, string | boolean>;

type SelectorState = typeof androidSelectorDefaults;

function normalize(state: Record<string, string | number | boolean>): SelectorState {
  return { ...androidSelectorDefaults, ...state } as SelectorState;
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function generateSelectorXml(rawState: Record<string, string | number | boolean>) {
  const state = normalize(rawState);
  const attribute = state.mode === "color" ? "android:color" : "android:drawable";
  const suffix = state.mode === "color" ? "Color" : "Drawable";
  const items = [
    { enabled: state.pressedEnabled, condition: 'android:state_pressed="true"', value: state[`pressed${suffix}` as keyof SelectorState] },
    { enabled: state.selectedEnabled, condition: 'android:state_selected="true"', value: state[`selected${suffix}` as keyof SelectorState] },
    { enabled: state.checkedEnabled, condition: 'android:state_checked="true"', value: state[`checked${suffix}` as keyof SelectorState] },
    { enabled: state.disabledEnabled, condition: 'android:state_enabled="false"', value: state[`disabled${suffix}` as keyof SelectorState] },
  ];
  const defaultValue = String(state[`default${suffix}` as keyof SelectorState]);
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<selector xmlns:android="http://schemas.android.com/apk/res/android">',
  ];
  items.filter((item) => item.enabled).forEach((item) => {
    lines.push(`    <item ${item.condition} ${attribute}="${escapeXml(String(item.value))}" />`);
  });
  lines.push(`    <item ${attribute}="${escapeXml(defaultValue)}" />`, "</selector>");
  return lines.join("\n");
}
