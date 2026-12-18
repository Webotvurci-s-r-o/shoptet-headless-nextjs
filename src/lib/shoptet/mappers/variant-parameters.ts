import type { VariantOption } from "@/lib/domain/product";

/** Subset of `GET /api/products/code/{code}?include=variantParameters` that we read. */
export interface RestVariantParametersResponse {
  data: {
    variants?: Array<{
      code: string;
      parameters?: Array<{
        paramName: string;
        paramIndex: string;
        paramValue: string;
        rawValue: string;
        color?: string | null;
        image?: string | null;
      }> | null;
    }> | null;
  } | null;
}

/** Variant code -> options. Variants without parameters are omitted. */
export function mapVariantParameters(res: RestVariantParametersResponse): Map<string, VariantOption[]> {
  const out = new Map<string, VariantOption[]>();
  for (const v of res.data?.variants ?? []) {
    const params = v.parameters ?? [];
    if (params.length === 0) continue;
    out.set(
      v.code,
      params.map((p) => ({
        name: p.paramName,
        code: p.paramIndex,
        value: p.paramValue,
        rawValue: p.rawValue,
        color: p.color ?? null,
        image: p.image ?? null,
      })),
    );
  }
  return out;
}
