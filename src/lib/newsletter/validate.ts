const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type NewsletterError = "email" | "consent" | "failed";

export type NewsletterInput =
  | { ok: true; email: string; bot: boolean }
  | { ok: false; error: NewsletterError; email: string };

export function isEmail(value: string): boolean {
  return value.length <= 254 && EMAIL.test(value);
}

/** Validates the raw form: e-mail format, consent checkbox, hidden honeypot field (`website`) that humans never fill. */
export function parseNewsletterForm(form: FormData): NewsletterInput {
  const email = String(form.get("email") ?? "").trim();
  const bot = String(form.get("website") ?? "").trim() !== "";
  if (!isEmail(email)) return { ok: false, error: "email", email };
  if (form.get("consent") !== "on") return { ok: false, error: "consent", email };
  return { ok: true, email, bot };
}
