/**
 * Contact of the fictional shop "vitrína" (single source: footer, contact page, page text).
 * DEMO DATA: the domain, phone number and address are made up and nobody answers them.
 * Not the agency's, not from the shop API.
 */
export const SHOP_CONTACT = {
  email: "hello@vitrina.webotvurci.cz",
  gdprEmail: "gdpr@vitrina.webotvurci.cz",
  phone: "+420 211 000 123",
  address: ["Ukázková 1", "602 00 Brno"],
  hours: "Po až pá 9 až 16",
  hoursEn: "Mon to Fri, 9 am to 4 pm",
} as const;

/** Values older page texts in the Shoptet admin still contain; the page mapper swaps them for SHOP_CONTACT. */
export const LEGACY_CONTACT: readonly (readonly [from: string, to: string])[] = [
  ["hello@vitrina.example", SHOP_CONTACT.email],
  ["gdpr@vitrina.example", SHOP_CONTACT.gdprEmail],
  ["+420 000 000 000", SHOP_CONTACT.phone],
];

/** Shoptet menu entries the footer skips: pages the Headless API cannot render (contact form; "Kontakt" covers it). */
export const FOOTER_HIDDEN_PATHS: readonly string[] = ["/napiste-nam/", "/contact-us/", "/en/contact-us/"];

/** Information-menu entries shown under "Obchod" in the footer instead of "Nákup" (titles are localized by the API). */
export const FOOTER_ABOUT_TITLE = /^(o nás|about us)/i;

/** One dispatch promise for the whole site (same wording as the cart and footer in src/i18n/cs.ts). */
export const DISPATCH_PROMISE = "Objednávky do 14:00 v pracovní den odesíláme ještě ten den, jinak další pracovní den.";

/** Older admin texts promise "within 2 working days"; the page mapper swaps them for the promise above. */
export const LEGACY_DISPATCH: readonly (readonly [from: string, to: string])[] = [
  ["Objednávky balíme do dvou pracovních dnů, nejčastěji v ten samý den.", DISPATCH_PROMISE],
  ["Zásilky balíme do dvou pracovních dnů, nejčastěji ten samý den, pokud objednáte do 14:00.", DISPATCH_PROMISE],
  ["Balíme do dvou pracovních dnů, doručení trvá", `${DISPATCH_PROMISE} Doručení trvá`],
  [
    "Zboží expedujeme zpravidla do 2 pracovních dnů od přijetí objednávky (od připsání platby, pokud je platba předem).",
    `${DISPATCH_PROMISE} Při platbě předem počítáme od připsání platby.`,
  ],
  [", balík předáme kurýrovi do dvou pracovních dnů", ""],
];

/** Our own consent bar: independent of the Shoptet admin cookie bar (switched off there to avoid a double bar in checkout). */
export const COOKIE_NOTICE = { ttlDays: 180, showReject: true } as const;
