export type ParsedColor = {
  r: number;
  g: number;
  b: number;
  a: number;
  h: number;
  s: number;
  l: number;
};

function clamp(value: number, min = 0, max = 255) {
  return Math.min(max, Math.max(min, value));
}

function hueToRgb(p: number, q: number, raw: number) {
  let value = raw;
  if (value < 0) value += 1;
  if (value > 1) value -= 1;
  if (value < 1 / 6) return p + (q - p) * 6 * value;
  if (value < 1 / 2) return q;
  if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number) {
  const hue = ((h % 360) + 360) % 360 / 360;
  const saturation = clamp(s, 0, 100) / 100;
  const lightness = clamp(l, 0, 100) / 100;
  if (!saturation) {
    const gray = Math.round(lightness * 255);
    return { r: gray, g: gray, b: gray };
  }
  const q = lightness < .5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  return {
    r: Math.round(hueToRgb(p, q, hue + 1 / 3) * 255),
    g: Math.round(hueToRgb(p, q, hue) * 255),
    b: Math.round(hueToRgb(p, q, hue - 1 / 3) * 255),
  };
}

function rgbToHsl(r: number, g: number, b: number) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const difference = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = difference === 0 ? 0 : difference / (1 - Math.abs(2 * l - 1));
  if (difference) {
    if (max === red) h = 60 * (((green - blue) / difference) % 6);
    else if (max === green) h = 60 * ((blue - red) / difference + 2);
    else h = 60 * ((red - green) / difference + 4);
  }
  if (h < 0) h += 360;
  return { h, s: s * 100, l: l * 100 };
}

function channel(value: string) {
  return value.trim().endsWith("%") ? clamp(Number(value.trim().slice(0, -1)) * 2.55) : clamp(Number(value));
}

function alpha(value: string | undefined) {
  if (value === undefined) return 1;
  return value.trim().endsWith("%") ? clamp(Number(value.trim().slice(0, -1)), 0, 100) / 100 : clamp(Number(value), 0, 1);
}

export function parseColor(input: string): ParsedColor {
  const value = input.trim();
  const hexMatch = value.match(/^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i);
  let r: number;
  let g: number;
  let b: number;
  let a = 1;

  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length <= 4) hex = hex.split("").map((part) => part + part).join("");
    r = parseInt(hex.slice(0, 2), 16);
    g = parseInt(hex.slice(2, 4), 16);
    b = parseInt(hex.slice(4, 6), 16);
    if (hex.length === 8) a = parseInt(hex.slice(6, 8), 16) / 255;
  } else {
    const rgbMatch = value.match(/^rgba?\((.+)\)$/i);
    const hslMatch = value.match(/^hsla?\((.+)\)$/i);
    if (rgbMatch) {
      const parts = rgbMatch[1].split(/[,/]/).map((part) => part.trim()).filter(Boolean);
      if (parts.length < 3 || parts.slice(0, 3).some((part) => !Number.isFinite(parseFloat(part)))) throw new Error("RGB 格式示例：rgb(103, 80, 164)");
      [r, g, b] = parts.slice(0, 3).map(channel);
      a = alpha(parts[3]);
    } else if (hslMatch) {
      const parts = hslMatch[1].split(/[,/]/).map((part) => part.trim()).filter(Boolean);
      if (parts.length < 3) throw new Error("HSL 格式示例：hsl(256, 35%, 48%)");
      const h = Number(parts[0].replace(/deg$/i, ""));
      const s = Number(parts[1].replace("%", ""));
      const l = Number(parts[2].replace("%", ""));
      if (![h, s, l].every(Number.isFinite)) throw new Error("HSL 格式示例：hsl(256, 35%, 48%)");
      ({ r, g, b } = hslToRgb(h, s, l));
      a = alpha(parts[3]);
    } else throw new Error("支持 HEX、RGB、RGBA、HSL 或 HSLA 色值");
  }

  const hsl = rgbToHsl(r, g, b);
  return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a, ...hsl };
}

function hexChannel(value: number) {
  return Math.round(value).toString(16).padStart(2, "0").toUpperCase();
}

export function colorFormats(color: ParsedColor) {
  const alphaHex = color.a < 1 ? hexChannel(color.a * 255) : "";
  const alphaValue = Number(color.a.toFixed(3));
  return {
    hex: `#${hexChannel(color.r)}${hexChannel(color.g)}${hexChannel(color.b)}${alphaHex}`,
    rgb: color.a < 1 ? `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaValue})` : `rgb(${color.r}, ${color.g}, ${color.b})`,
    hsl: color.a < 1 ? `hsla(${Math.round(color.h)}, ${Math.round(color.s)}%, ${Math.round(color.l)}%, ${alphaValue})` : `hsl(${Math.round(color.h)}, ${Math.round(color.s)}%, ${Math.round(color.l)}%)`,
    css: `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaValue})`,
  };
}

export function relativeLuminance(color: ParsedColor) {
  const values = [color.r, color.g, color.b].map((channelValue) => {
    const normalized = channelValue / 255;
    return normalized <= .03928 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
  });
  return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
}

export function contrastRatio(color: ParsedColor, background: "white" | "black") {
  const luminance = relativeLuminance(color);
  const backgroundLuminance = background === "white" ? 1 : 0;
  return (Math.max(luminance, backgroundLuminance) + .05) / (Math.min(luminance, backgroundLuminance) + .05);
}

export function mixColor(color: ParsedColor, target: 0 | 255, amount: number) {
  const mixed = {
    ...color,
    r: Math.round(color.r + (target - color.r) * amount),
    g: Math.round(color.g + (target - color.g) * amount),
    b: Math.round(color.b + (target - color.b) * amount),
  };
  return colorFormats({ ...mixed, ...rgbToHsl(mixed.r, mixed.g, mixed.b) }).hex.slice(0, 7);
}

export function formatColor(input: string) {
  const color = parseColor(input);
  const formats = colorFormats(color);
  return [
    `HEX  ${formats.hex}`,
    `RGB  ${formats.rgb}`,
    `HSL  ${formats.hsl}`,
    `Alpha  ${Math.round(color.a * 100)}%`,
    `亮度  ${relativeLuminance(color).toFixed(4)}`,
    `白色对比度  ${contrastRatio(color, "white").toFixed(2)}:1`,
    `黑色对比度  ${contrastRatio(color, "black").toFixed(2)}:1`,
  ].join("\n");
}
