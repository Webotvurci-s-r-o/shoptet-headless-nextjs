/**
 * Allowlist sanitizer for HTML written in the Shoptet admin (pages, articles).
 * Pure string code, no dependency: the input is merchant-authored, so the goal is a well-formed,
 * script-free fragment that is safe to inject with dangerouslySetInnerHTML (it never leaves the container).
 *
 * - drops script/style/iframe/forms and every attribute outside the allowlist (no on*, no style)
 * - keeps only safe URL schemes; shop-absolute links become site paths, external ones open in a new tab
 * - h1 becomes h2 (the page has its own h1), b/i become strong/em
 * - closes unclosed tags and drops stray closers, so SSR output cannot leak into the layout
 * - tables are wrapped in a focusable scroll region (the only element allowed to scroll sideways)
 */

export interface SanitizeOptions {
  /** Hosts whose absolute links are rewritten to site paths (the shop's myshoptet.com and own domain). */
  internalHosts?: readonly string[];
  /** aria-label of the scroll region around tables. */
  tableLabel?: string;
}

const VOID = new Set(["br", "hr", "img", "col"]);
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|noscript|template|svg|math|form|select|textarea|head|title)\b[\s\S]*?<\/\1\s*>/gi;
const TAG_MAP: Record<string, string> = { b: "strong", i: "em", h1: "h2" };
const ALLOWED_TAGS = new Set([
  "p", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "a", "strong", "em", "br", "hr", "blockquote", "q", "cite",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "colgroup", "col", "img", "figure", "figcaption",
  "span", "div", "sup", "sub", "small", "mark", "code", "pre", "del", "ins", "s", "u", "abbr", "time", "dl", "dt", "dd",
  "details", "summary",
]);
const ALLOWED_CLASSES = new Set(["perex", "lead", "note"]);
const ATTRS: Record<string, readonly string[]> = {
  a: ["href", "title"],
  img: ["src", "alt", "width", "height", "title"],
  td: ["colspan", "rowspan"],
  th: ["colspan", "rowspan", "scope"],
  col: ["span"],
  colgroup: ["span"],
  ol: ["start", "reversed"],
  abbr: ["title"],
  time: ["datetime"],
  q: ["cite"],
  blockquote: ["cite"],
};

const TOKEN_RE = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9]*)\s*>|<([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>|[^<]+|</g;
const ATTR_RE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

export function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Decodes the few entities that matter for URL checks (&amp; &#58; &colon; …). */
function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, h: string) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff)))
    .replace(/&#(\d+);?/g, (_, d: string) => String.fromCodePoint(Math.min(parseInt(d, 10), 0x10ffff)))
    .replace(/&colon;/gi, ":")
    .replace(/&Tab;|&NewLine;/gi, "")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&");
}

export interface SafeUrl {
  href: string;
  external: boolean;
}

/** Validates a link target. Returns null for anything but http(s), mailto, tel, site paths and anchors. */
export function safeUrl(raw: string, internalHosts: readonly string[] = []): SafeUrl | null {
  const value = decodeEntities(raw).replace(/[\u0000- \u007f-\u009f]/g, "");
  if (!value) return null;
  if (value.startsWith("#")) return { href: value, external: false };
  if (value.startsWith("/") && !value.startsWith("//")) return { href: value, external: false };
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(value);
  if (!m) return value.startsWith("//") ? null : { href: value, external: false };
  const scheme = m[1]!.toLowerCase();
  if (scheme === "mailto" || scheme === "tel") return { href: value, external: false };
  if (scheme !== "http" && scheme !== "https") return null;
  try {
    const url = new URL(value);
    if (internalHosts.includes(url.hostname)) {
      return { href: `${url.pathname}${url.search}${url.hash}` || "/", external: false };
    }
    return { href: url.toString(), external: true };
  } catch {
    return null;
  }
}

function isSafeImageSrc(raw: string): string | null {
  const url = safeUrl(raw);
  if (!url || url.href.startsWith("#") || /^(mailto|tel):/i.test(url.href)) return null;
  return url.href;
}

function parseAttrs(source: string): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const m of source.matchAll(ATTR_RE)) {
    const name = m[1]!.toLowerCase();
    if (!attrs.has(name)) attrs.set(name, m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

function buildOpenTag(tag: string, source: string, opts: SanitizeOptions): { html: string; wrap?: boolean } {
  const attrs = parseAttrs(source);
  const out: string[] = [];

  const cls = (attrs.get("class") ?? "").split(/\s+/).filter((c) => ALLOWED_CLASSES.has(c));
  if (cls.length) out.push(`class="${cls.join(" ")}"`);

  let external = false;
  for (const name of ATTRS[tag] ?? []) {
    const value = attrs.get(name);
    if (value === undefined) {
      continue;
    }
    if (name === "href") {
      const url = safeUrl(value, opts.internalHosts);
      if (!url) continue;
      external = url.external;
      out.push(`href="${escapeAttr(url.href)}"`);
    } else if (name === "src") {
      const src = isSafeImageSrc(value);
      if (src) out.push(`src="${escapeAttr(src)}"`);
    } else if (name === "cite") {
      const url = safeUrl(value, opts.internalHosts);
      if (url) out.push(`cite="${escapeAttr(url.href)}"`);
    } else if (["width", "height", "colspan", "rowspan", "span", "start"].includes(name)) {
      if (/^\d{1,4}$/.test(value.trim())) out.push(`${name}="${value.trim()}"`);
    } else if (name === "reversed") {
      out.push("reversed");
    } else if (name === "scope") {
      if (/^(row|col|rowgroup|colgroup)$/.test(value)) out.push(`scope="${value}"`);
    } else {
      out.push(`${name}="${escapeAttr(decodeEntities(value))}"`);
    }
  }

  if (tag === "a" && external) out.push('target="_blank"', 'rel="noopener noreferrer"');
  if (tag === "img") {
    if (!out.some((a) => a.startsWith("src="))) return { html: "" };
    if (!out.some((a) => a.startsWith("alt="))) out.push('alt=""');
    out.push('loading="lazy"', 'decoding="async"');
  }
  if (tag === "table") {
    const label = opts.tableLabel ? ` aria-label="${escapeAttr(opts.tableLabel)}"` : "";
    return { html: `<div class="prose-table" role="region"${label} tabindex="0"><table${out.length ? ` ${out.join(" ")}` : ""}>`, wrap: true };
  }
  return { html: `<${tag}${out.length ? ` ${out.join(" ")}` : ""}>` };
}

export function sanitizeHtml(input: string, opts: SanitizeOptions = {}): string {
  const html = input.replace(DROP_WITH_CONTENT, "");
  const out: string[] = [];
  /** Open elements; `wrap` marks a table whose scroll div is closed together with it. */
  const stack: Array<{ tag: string; wrap: boolean }> = [];

  const close = (entry: { tag: string; wrap: boolean }) => out.push(entry.wrap ? `</${entry.tag}></div>` : `</${entry.tag}>`);

  for (const m of html.matchAll(TOKEN_RE)) {
    const [token, closing, opening, attrSource] = m;
    if (token.startsWith("<!--")) continue;
    if (closing) {
      const tag = TAG_MAP[closing.toLowerCase()] ?? closing.toLowerCase();
      if (!ALLOWED_TAGS.has(tag) || VOID.has(tag)) continue;
      const at = stack.map((s) => s.tag).lastIndexOf(tag);
      if (at === -1) continue;
      while (stack.length > at) close(stack.pop()!);
    } else if (opening) {
      const raw = opening.toLowerCase();
      const tag = TAG_MAP[raw] ?? raw;
      if (!ALLOWED_TAGS.has(tag)) continue;
      const built = buildOpenTag(tag, attrSource ?? "", opts);
      if (!built.html) continue;
      out.push(built.html);
      if (!VOID.has(tag)) stack.push({ tag, wrap: Boolean(built.wrap) });
    } else if (token === "<") {
      out.push("&lt;");
    } else {
      out.push(token);
    }
  }
  while (stack.length) close(stack.pop()!);
  return out.join("").trim();
}

/** Tag-free text with decoded basic entities and collapsed whitespace. */
export function htmlToText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

/** First paragraph of the plain text (shortDescription is auto-truncated text with newlines), cut at a word. */
export function perexOf(html: string, max = 190): string {
  const first = html
    .replace(/<[^>]*>/g, "")
    .split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  const text = decodeEntities(first ?? "").replace(/\s+/g, " ");
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** Reading time for Czech text, about 190 words per minute, at least one minute. */
export function readingMinutes(html: string): number {
  const words = htmlToText(html).split(" ").filter(Boolean).length;
  return Math.max(1, Math.round(words / 190));
}

/** Unique internal two-segment product-like paths ("/category/product/") linked from sanitized HTML. */
export function productLinks(html: string): string[] {
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a [^>]*href="(\/[^"#?]+)"/g)) {
    const segs = m[1]!.split("/").filter(Boolean);
    if (segs.length === 2) seen.add(`/${segs.join("/")}/`);
  }
  return [...seen];
}

/**
 * Turns "h2 + (h3 + body)*" into FAQ accordions: every h3 and its content until the next h2/h3 becomes
 * a <details> (closed by default). Works on sanitized output, where h2/h3 are top-level.
 */
export function faqify(html: string): string {
  const parts = html.split(/(?=<h[23]>)/);
  return parts
    .map((part) => {
      const m = /^<h3>([\s\S]*?)<\/h3>([\s\S]*)$/.exec(part);
      if (!m) return part;
      return `<details class="faq"><summary><span>${m[1]}</span></summary><div class="faq-body">${m[2]}</div></details>`;
    })
    .join("");
}

/** Splits a leading `<p class="perex">` off the body so the hero can show it instead of repeating it. */
export function splitPerex(html: string): { perex: string | null; rest: string } {
  const m = /^<p class="perex">([\s\S]*?)<\/p>/.exec(html);
  if (!m) return { perex: null, rest: html };
  return { perex: htmlToText(m[1]!), rest: html.slice(m[0].length).trim() };
}
