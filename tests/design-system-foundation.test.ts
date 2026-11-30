import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("Snoozer V2 design system foundation", () => {
  it("defines a consistent dark semantic palette and layout scale", async () => {
    const css = await readFile(new URL("../src/app/tokens.css", import.meta.url), "utf8");
    for (const token of [
      "--sz-color-canvas",
      "--sz-color-surface",
      "--sz-color-surface-raised",
      "--sz-color-text",
      "--sz-color-text-muted",
      "--sz-color-border",
      "--sz-color-accent",
      "--sz-color-success",
      "--sz-color-warning",
      "--sz-color-danger",
      "--sz-font-family",
      "--sz-space-1",
      "--sz-space-20",
      "--sz-radius-control",
      "--sz-radius-card",
      "--sz-motion-standard",
      "--sz-control-height-md",
      "--sz-page-width",
    ]) {
      expect(css, "missing token " + token).toContain(token + ":");
    }
  });

  it("keeps profile-specific palettes and legacy token names available during migration", async () => {
    const css = await readFile(new URL("../src/app/tokens.css", import.meta.url), "utf8");
    for (const token of [
      "--midnight-page",
      "--midnight-text",
      "--lagoon-page",
      "--lagoon-text",
      "--daybreak-page",
      "--daybreak-text",
      "--accent",
      "--accent-ink",
      "--surface",
      "--surface-2",
      "--text-muted",
      "--r-pill",
    ]) {
      expect(css, "missing compatibility token " + token).toContain(token + ":");
    }
  });

  it("provides namespaced controls and reduced-motion handling", async () => {
    const css = await readFile(new URL("../src/app/design-system.css", import.meta.url), "utf8");
    for (const selector of [
      ".sz-page-shell",
      ".sz-card",
      ".sz-button",
      ".sz-button--primary",
      ".sz-button--secondary",
      ".sz-button--ghost",
      ".sz-button--danger",
      ".sz-icon-button",
      ".sz-field",
      ".sz-control",
      ".sz-badge",
      ".sz-empty-state",
      ".sz-stat-card",
      ".sz-scroll-region",
      ".sz-progress",
      ".sz-sr-only",
      "prefers-reduced-motion: reduce",
    ]) {
      expect(css).toContain(selector);
    }
  });

  it("keeps shared React utility components backwards-compatible while adopting the primitives", async () => {
    const source = await readFile(new URL("../src/components/ui.tsx", import.meta.url), "utf8");
    for (const token of [
      "export function Button",
      "export function Field",
      "export function Select",
      "export function FileDrop",
      "export function StatCard",
      "export function TableScroll",
      "export function EmptyState",
      "export function Card",
      "export function PageHeader",
      "export function Toast",
      "export function ProgressBar",
      "sz-button",
      "sz-control",
      "sz-card",
    ]) {
      expect(source).toContain(token);
    }
  });
});
