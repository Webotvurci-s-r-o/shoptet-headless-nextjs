import { sanitizeHtml } from "@/lib/content/sanitize";
import type { Category } from "@/lib/domain/category";
import type { CategoryQuery } from "../gql/graphql";
import { cleanMetaTitle, mapBreadcrumbs } from "./common";

type ApiCategory = NonNullable<CategoryQuery["category"]>;

/** Returns null when the category does not exist. */
export function mapCategory(c: ApiCategory | null | undefined): Category | null {
  if (!c) return null;
  return {
    id: c.id,
    name: c.name,
    slug: c.indexName,
    path: `/${c.indexName}/`,
    descriptionHtml: c.description ? String(c.description) : null,
    secondDescriptionHtml: c.secondDescription ? sanitizeHtml(String(c.secondDescription)) || null : null,
    image: c.image,
    metaTitle: cleanMetaTitle(c.metaTitle),
    metaDescription: c.metaDescription,
    canonicalUrl: c.canonicalLinkUrl,
    subcategories: c.subcategories.map((s) => ({
      name: s.name,
      slug: s.indexName,
      path: `/${s.indexName}/`,
      image: s.image,
    })),
    breadcrumbs: mapBreadcrumbs([...c.breadcrumbs]),
  };
}
