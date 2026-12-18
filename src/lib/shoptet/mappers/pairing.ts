import type { PairingProduct } from "@/lib/domain/pairing";
import { variantLabel } from "@/lib/domain/variant-select";
import type { ProductPairingsQuery } from "../gql/graphql";
import { localizeVariantLabel } from "./localize";
import { mapImage, mapMoney, pathOf } from "./common";

type ApiPairing = ProductPairingsQuery["products"][number];

export function mapPairingProduct(p: ApiPairing, locale?: string): PairingProduct {
  return {
    id: p.id,
    name: p.name,
    slug: p.indexName,
    path: pathOf(p.url, `/${p.indexName}/`),
    image: mapImage(p.image, p.name),
    price: mapMoney(p.priceRange.min),
    variants: p.variants.edges.map(({ node: v }) => ({
      id: v.id,
      label: localizeVariantLabel(variantLabel(v, p.name), locale),
      price: mapMoney(v.price.current),
      available: v.availability?.isAvailable ?? false,
    })),
  };
}
