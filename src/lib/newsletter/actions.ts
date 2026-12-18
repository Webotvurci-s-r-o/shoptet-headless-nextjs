"use server";

import { NEWSLETTER_LIST_CODE } from "@/config/newsletter";
import { restPost } from "@/lib/shoptet/rest";
import { parseNewsletterForm, type NewsletterError } from "./validate";

export interface NewsletterState {
  status: "idle" | "done" | "error";
  error?: NewsletterError;
  /** Already on the list (still reported as success, no leak needed). */
  email: string;
}

interface InsertResult {
  data: { emailsInserted: string[]; emailsExisting: string[]; emailsInvalid: string[] } | null;
}

/** Adds the address to the Shoptet mailing list. Runs on the server: the private token never reaches the browser. */
export async function subscribeNewsletter(_prev: NewsletterState, form: FormData): Promise<NewsletterState> {
  const input = parseNewsletterForm(form);
  if (!input.ok) return { status: "error", error: input.error, email: input.email };
  // Honeypot: look successful to the bot, send nothing.
  if (input.bot) return { status: "done", email: input.email };
  try {
    const res = await restPost<InsertResult>(`/api/mailing-lists/${NEWSLETTER_LIST_CODE}`, { data: { emails: [input.email] } });
    if (res.data && res.data.emailsInvalid.length > 0) return { status: "error", error: "email", email: input.email };
    return { status: "done", email: input.email };
  } catch (error) {
    console.error("[newsletter] subscribe failed:", error instanceof Error ? error.message : error);
    return { status: "error", error: "failed", email: input.email };
  }
}
