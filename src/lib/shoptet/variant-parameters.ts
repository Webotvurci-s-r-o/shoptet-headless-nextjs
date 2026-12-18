import "server-only";
import type { VariantOption } from "@/lib/domain/product";
import { ShoptetApiError } from "./errors";
import { mapVariantParameters, type RestVariantParametersResponse } from "./mappers/variant-parameters";
import { restGet } from "./rest";

/**
 * Headless variants carry no parameters (Velikost, Barva…), so they come from REST.
 * `productCode` is the code of any variant of the product (`variant.code` from Headless);
 * REST returns all variants of that product, keyed here by their code.
 * An unknown code yields an empty map: the product page then falls back to variant names.
 */
export async function getVariantParameters(productCode: string): Promise<Map<string, VariantOption[]>> {
  try {
    const res = await restGet<RestVariantParametersResponse>(
      `/api/products/code/${encodeURIComponent(productCode)}?include=variantParameters`,
    );
    return mapVariantParameters(res);
  } catch (e) {
    if (e instanceof ShoptetApiError && e.status === 404) return new Map();
    throw e;
  }
}
