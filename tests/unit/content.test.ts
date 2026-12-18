import { describe, expect, it } from "vitest";
import { blogPagePath, splitPageSlug } from "@/lib/content/format";
import { faqify, perexOf, productLinks, safeUrl, sanitizeHtml, splitPerex } from "@/lib/content/sanitize";

describe("sanitizeHtml", () => {
  it("drops scripts, handlers and unsafe urls", () => {
    const out = sanitizeHtml(
      '<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">bad</a><img src="x" onerror="y()">',
    );
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/i);
    expect(out).toContain("Hi");
  });

  it("demotes h1 and wraps tables in a scroll region", () => {
    const out = sanitizeHtml("<h1>T</h1><table><tr><td>1</td></tr></table>", { tableLabel: "Tabulka" });
    expect(out).toContain("<h2>T</h2>");
    expect(out).toContain('class="prose-table"');
    expect(out).toContain('aria-label="Tabulka"');
  });

  it("opens external links safely", () => {
    const out = sanitizeHtml('<a href="https://example.com/">x</a>', { internalHosts: ["shop.cz"] });
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('target="_blank"');
  });
});

describe("safeUrl", () => {
  it("accepts site paths and rejects script schemes", () => {
    expect(safeUrl("/o-nas/")).not.toBeNull();
    expect(safeUrl("java\tscript:alert(1)")).toBeNull();
  });
});

describe("content helpers", () => {
  it("faqify turns h3 into details", () => {
    const out = faqify("<h2>A</h2><h3>Q?</h3><p>Answer</p>");
    expect(out).toContain('<details class="faq">');
    expect(out).toContain("Answer");
  });

  it("perex helpers", () => {
    expect(perexOf("First line\nsecond")).toBe("First line");
    const { perex, rest } = splitPerex('<p class="perex">Intro</p><p>Body</p>');
    expect(perex).toBe("Intro");
    expect(rest).toBe("<p>Body</p>");
  });

  it("finds internal product links", () => {
    expect(productLinks('<a href="/odevy/lnena-kosile/">x</a><a href="/o-nas/">y</a>')).toEqual(["/odevy/lnena-kosile/"]);
  });

  it("splits blog page slugs", () => {
    expect(splitPageSlug(["denik-vylohy", "strana-2"])).toEqual({ base: ["denik-vylohy"], page: 2 });
    expect(splitPageSlug(["denik-vylohy", "strana-1"]).page).toBe(1);
    expect(splitPageSlug(["strana-2"]).page).toBe(1);
    expect(blogPagePath("/denik-vylohy/", 3)).toBe("/denik-vylohy/strana-3/");
    expect(blogPagePath("/en/journal/", 3, "en")).toBe("/en/journal/page-3/");
    expect(blogPagePath("/en/journal/", 1, "en")).toBe("/en/journal/");
    expect(splitPageSlug(["journal", "page-2"], "en")).toEqual({ base: ["journal"], page: 2 });
    expect(splitPageSlug(["journal", "strana-2"], "en").page).toBe(1);
    expect(splitPageSlug(["denik-vylohy", "page-2"]).page).toBe(1);
    expect(blogPagePath("/denik-vylohy/", 1)).toBe("/denik-vylohy/");
  });
});
