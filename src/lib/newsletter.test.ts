import { describe, expect, it } from "vitest";
import {
  newsletterBlock,
  newsletterBlocks,
  publicNewsletterAudience,
  defaultNewsletterBlocks,
} from "./newsletter";

describe("newsletter schemas", () => {
  it("creates a valid default draft", () => {
    expect(newsletterBlocks.safeParse(defaultNewsletterBlocks()).success).toBe(true);
  });

  it("accepts only allow-listed block types", () => {
    expect(newsletterBlock.safeParse({
      id: "2b04cc3d-ade2-4b55-b4b4-c48d0d2c3c1e",
      type: "paragraph",
      text: "A safe paragraph.",
    }).success).toBe(true);
    expect(newsletterBlock.safeParse({
      id: "2b04cc3d-ade2-4b55-b4b4-c48d0d2c3c1e",
      type: "html",
      html: "<script>alert(1)</script>",
    }).success).toBe(false);
  });

  it("rejects non-HTTPS image URLs", () => {
    expect(newsletterBlock.safeParse({
      id: "2b04cc3d-ade2-4b55-b4b4-c48d0d2c3c1e",
      type: "image",
      url: "http://example.com/image.png",
      alt: "Image",
    }).success).toBe(false);
  });

  it("validates public newsletter branding", () => {
    expect(publicNewsletterAudience.safeParse({
      enabled: true,
      profileUsername: "creator-name",
      title: "Stay in the loop",
      description: "News and updates",
      button: "Subscribe",
      theme: { style: "minimal", accent: "#8b5cf6" },
    }).success).toBe(true);
    expect(publicNewsletterAudience.safeParse({
      enabled: true,
      profileUsername: "creator-name",
      title: "Stay in the loop",
      description: "News and updates",
      button: "Subscribe",
      theme: { style: "custom-css", accent: "url(javascript:alert(1))" },
    }).success).toBe(false);
  });
});
