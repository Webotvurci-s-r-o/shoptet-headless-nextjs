import type { Image } from "./image";
import type { Money } from "./money";
import type { PairSource } from "./complements";

/** Compact product for "Complete the look": enough to pick a variant and add it to the cart. */
export interface PairingProduct {
  id: string;
  name: string;
  slug: string;
  path: string;
  image: Image | null;
  price: Money;
  variants: Array<{ id: string; label: string; price: Money; available: boolean }>;
}

export interface Pairing {
  product: PairingProduct;
  /** Curated reason from the catalog, or the paired product's own highlight. */
  reason: string | null;
  /** Why it is offered; decides how the section introduces itself. */
  source: PairSource;
  /** Department (world) of the paired product, for the lead text. */
  world: string | null;
}

/** Editorial scene shown beside the packshots (alt text in both languages; the page picks one). */
export interface PairingScene {
  src: string;
  width: number;
  height: number;
  alt: { cs: string; en: string };
}
