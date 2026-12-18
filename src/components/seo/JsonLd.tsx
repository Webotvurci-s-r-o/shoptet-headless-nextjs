import { serializeJsonLd, type JsonLdObject } from "@/lib/seo/jsonld";

/** Inline JSON-LD script (server component). `<` is escaped by serializeJsonLd. */
export function JsonLd({ data }: { data: JsonLdObject | JsonLdObject[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
