import { describe, expect, it } from "vitest";
import { isEmail, parseNewsletterForm } from "@/lib/newsletter/validate";

function form(values: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

describe("newsletter form", () => {
  it("accepts a valid e-mail with consent", () => {
    expect(parseNewsletterForm(form({ email: " a@b.cz ", consent: "on" }))).toEqual({ ok: true, email: "a@b.cz", bot: false });
  });
  it("rejects an invalid e-mail before checking consent", () => {
    expect(parseNewsletterForm(form({ email: "nope", consent: "on" }))).toMatchObject({ ok: false, error: "email" });
    expect(parseNewsletterForm(form({ email: "nope" }))).toMatchObject({ ok: false, error: "email" });
  });
  it("requires consent", () => {
    expect(parseNewsletterForm(form({ email: "a@b.cz" }))).toMatchObject({ ok: false, error: "consent" });
  });
  it("flags a filled honeypot", () => {
    expect(parseNewsletterForm(form({ email: "a@b.cz", consent: "on", website: "http://spam" }))).toMatchObject({ ok: true, bot: true });
  });
  it("limits length", () => {
    expect(isEmail(`${"a".repeat(250)}@b.cz`)).toBe(false);
  });
});
