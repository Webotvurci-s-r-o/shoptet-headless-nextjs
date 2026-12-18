import { variantLabel } from "@/lib/domain/variant-select";
import type { Availability } from "@/lib/domain/product";
import type { Image } from "@/lib/domain/image";
import { mapAvailability, mapImage } from "@/lib/shoptet/mappers/common";
import { localizeVariantName } from "@/lib/shoptet/mappers/localize";

/** Variant saved with a favourite, as the card shows it. Fields are null when the API has nothing to show. */
export interface FavoritePick {
  id: string;
  label: string;
  image: Image | null;
  availability: Availability | null;
}

export interface ApiFavoriteVariant {
  id: string;
  name: string;
  image?: { src: string; description: string | null; width: number | null; height: number | null } | null;
  availability?: { type: string; label: string } | null;
}

/**
 * Picked variant of a favourite in the page language: photo of that variant, short label ("Tangerine") and its own
 * availability. Returns null when the saved variant no longer exists (the card then falls back to the product).
 */
export function mapFavoritePick(
  id: string,
  nodes: readonly ApiFavoriteVariant[],
  productName: string,
  locale: string,
  storedLabel = "",
): FavoritePick | null {
  const v = nodes.find((n) => n.id === id);
  if (!v) return null;
  const label = variantLabel({ name: localizeVariantName(v.name, locale) }, productName) || storedLabel;
  return {
    id,
    label,
    image: mapImage(v.image, productName),
    availability: mapAvailability(v.availability, locale),
  };
}
