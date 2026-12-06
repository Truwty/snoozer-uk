import { describe, expect, it } from "vitest";
import { renderNewsletterHtml } from "./newsletter-html";

describe("newsletter email rendering", () => {
  it("escapes text and renders only allow-listed blocks", () => {
    const html = renderNewsletterHtml({
      title: "<hello>", subject: "Test", preheader: "Preview", senderName: "Creator",
      username: "creator", blocks: [
        { id: "00000000-0000-4000-8000-000000000001", type: "heading", text: "<script>alert(1)</script>" },
        { id: "00000000-0000-4000-8000-000000000002", type: "button", label: "Visit", url: "https://example.com" },
        { id: "00000000-0000-4000-8000-000000000003", type: "divider" },
      ],
    });
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("https://example.com");
    expect(html).toContain("$[LI:UNSUBSCRIBE]$");
    expect(html).not.toContain("<script>");
  });
});
