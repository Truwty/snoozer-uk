import type { SeasonalEventId } from "./calendar";

export type SeasonalThemeTokens = {
  canvas: string;
  surface: string;
  raised: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentHover: string;
  accentForeground: string;
  glow: string;
  backdrop: string;
};

export const seasonalThemeTokens: Record<SeasonalEventId, SeasonalThemeTokens> = {
  "new-year": {
    canvas: "#090a10", surface: "#14151d", raised: "#242633", text: "#f7f2e8",
    muted: "#b9b1a5", border: "rgba(231,198,108,.22)", accent: "#e7c66c",
    accentHover: "#f6dd91", accentForeground: "#17120a", glow: "rgba(231,198,108,.2)",
    backdrop: "radial-gradient(ellipse at 78% 0%, rgba(176,145,76,.13), transparent 42%)",
  },
  valentines: {
    canvas: "#10090e", surface: "#1d111a", raised: "#2e1a29", text: "#f8edf2",
    muted: "#cbb2bf", border: "rgba(242,162,189,.2)", accent: "#f2a2bd",
    accentHover: "#ffc0d2", accentForeground: "#2a101c", glow: "rgba(242,162,189,.18)",
    backdrop: "radial-gradient(ellipse at 82% 0%, rgba(145,36,78,.18), transparent 46%)",
  },
  halloween: {
    canvas: "#09080d", surface: "#16121d", raised: "#292039", text: "#f0edf8",
    muted: "#b7adc8", border: "rgba(233,120,39,.22)", accent: "#e97827",
    accentHover: "#ff9b51", accentForeground: "#1c0d04", glow: "rgba(121,64,180,.19)",
    backdrop: "radial-gradient(ellipse at 82% 0%, rgba(105,55,145,.2), transparent 45%)",
  },
  thanksgiving: {
    canvas: "#110d09", surface: "#22180f", raised: "#37291c", text: "#f5eadb",
    muted: "#c6b29b", border: "rgba(207,149,86,.22)", accent: "#cf9556",
    accentHover: "#e4b77d", accentForeground: "#211306", glow: "rgba(180,107,48,.17)",
    backdrop: "radial-gradient(ellipse at 82% 0%, rgba(163,96,43,.18), transparent 45%)",
  },
  anniversary: {
    canvas: "#0c0b12", surface: "#17131f", raised: "#292033", text: "#f5f1fd",
    muted: "#bcb2ca", border: "rgba(213,180,95,.23)", accent: "#d5b45f",
    accentHover: "#f0d58e", accentForeground: "#1a1408", glow: "rgba(123,88,171,.2)",
    backdrop: "radial-gradient(ellipse at 82% 0%, rgba(105,70,140,.18), transparent 45%)",
  },
  christmas: {
    canvas: "#08110e", surface: "#101d17", raised: "#20332a", text: "#f1f4ed",
    muted: "#b8c8bd", border: "rgba(211,184,120,.2)", accent: "#d3b878",
    accentHover: "#ecd59b", accentForeground: "#1c1609", glow: "rgba(35,103,72,.2)",
    backdrop: "radial-gradient(ellipse at 82% 0%, rgba(32,105,73,.18), transparent 45%)",
  },
};
