import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "@/lib/content/sanitize";

describe("sanitizeHtml", () => {
  it("keeps allowed formatting", () => {
    expect(sanitizeHtml("<p>Ahoj <strong>světe</strong></p><ul><li>a</li></ul>")).toBe("<p>Ahoj <strong>světe</strong></p><ul><li>a</li></ul>");
  });

  it("drops scripts, handlers and dangerous links", () => {
    const out = sanitizeHtml('<p onclick="x()">a<script>alert(1)</script></p><a href="javascript:alert(1)">b</a><iframe src="x"></iframe>');
    expect(out).not.toMatch(/script|onclick|javascript|iframe|alert/);
    expect(out).toContain("<p>a</p>");
  });

  it("demotes h1 and marks external links", () => {
    const out = sanitizeHtml('<h1>Nadpis</h1><a href="https://example.com">x</a>');
    expect(out).toContain("<h2>Nadpis</h2>");
    expect(out).toMatch(/rel="noopener noreferrer"/);
  });

  it("closes unclosed tags and escapes stray brackets", () => {
    const out = sanitizeHtml("<p><em>a < b");
    expect(out).toBe("<p><em>a &lt; b</em></p>");
  });
});
