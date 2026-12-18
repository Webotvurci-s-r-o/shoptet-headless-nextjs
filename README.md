# Shoptet Headless DEMO

A headless storefront on top of the [Shoptet Headless API](https://www.shoptet.cz) (GraphQL, beta) and the Shoptet
Premium REST API, built with Next.js (App Router, React Server Components), TypeScript and Tailwind CSS v4.
It shows what the Headless API can do today and fills its gaps with adapters.

Live demo: https://headless.webotvurci.com

Article (Czech): [Headless e-shop na Shoptetu](https://www.webotvurci.cz/blog/headless-eshop-shoptet/) – what headless is, who it is for and how this demo works.

## Architecture

- **Tokens only on the server.** Merchant token, access token, REST token and `cartId` never reach the browser.
- **One door to the API:** `src/lib/shoptet/` (Headless client with access token cache and refresh, REST client with
  a concurrency limit and `Retry-After`). Components never call the API directly.
- **Mappers to domain types:** API responses become `src/lib/domain/` types (Product, Variant, Money...) right away.
- **ISR with tags and webhook revalidation:** catalog and content are static, revalidated by tags
  (`product:<id>`, `category:<indexName>`, `menu`...). REST webhooks hit `/api/revalidate` (signature verified).
- **Cart through server actions:** `cartId` in an httpOnly cookie, one mutation per request, `userErrors` and `warnings` always read.
- **Checkout is Shoptet:** `/checkout` reads the one-time `checkoutUrl` at the last moment and redirects to the shop.
- **Adapters for API gaps:** variant parameters from REST, search through `src/lib/search/` (Revelor with a local fallback), menu URLs from `indexName`.
- **Query budget:** the API limits a window to 20,000 points. Every query has its measured cost in a comment
  (`scripts/gql.py` prints it) and a page stays under 5,000 points.

The rules in short form are in [AGENTS.md](AGENTS.md); that is also how we work on the project with AI agents.

## Run it on your own Shoptet

Requirements: Node.js 24+, pnpm, a Shoptet shop with the Headless API enabled (and Premium for the REST API).

```
cp .env.example .env.local   # fill in the values, see below
pnpm install
pnpm dev                     # http://localhost:3000
```

Environment variables (see `.env.example`, all secrets stay on the server):

- `SHOPTET_SHOP_URL`: shop origin, e.g. `https://656562.myshoptet.com` (the public dev shop of this demo).
- `SHOPTET_HEADLESS_MERCHANT_TOKEN`: Headless API merchant token (without it the storefront cannot load data).
- `SHOPTET_PRIVATE_API_TOKEN`: private REST API token (variant parameters, webhooks).
- `SEARCH_PROVIDER`, `REVELOR_API`, `REVELOR_API_URL`, `NEXT_PUBLIC_REVELOR_*`: optional search adapter; local search works without them.
- `NEXT_PUBLIC_SITE_URL`: public origin for canonical URLs, sitemap and JSON-LD.
- `DEMO_ACCESS_CODE`, `DEMO_ACCESS_SECRET`, `DEMO_NOINDEX`: optional access gate and noindex for a non-public demo.
- `OPENAI_API_KEY`: only for `scripts/catalog/generate_images.py`.

Commands:

- `pnpm check`: lint, typecheck and unit tests (no tokens needed).
- `pnpm e2e`: Playwright tests against a running app and a live shop (they need valid tokens).
- `pnpm codegen` / `pnpm codegen:pull`: generate types from `docs/reference/headless-schema.graphql` / refresh the schema by introspection.
- `python3 scripts/gql.py '<query>'`, `python3 scripts/rest.py GET /api/...`: manual API calls with cost and latency.
- `pnpm build` needs the tokens as well, because pages are generated from the live shop. Without them it fails when fetching data; that is expected.

The demo catalog in `data/catalog/` and the import scripts in `scripts/catalog/` can seed an empty dev shop (writes to the shop, use a dev shop only).
Comments in the source sometimes point to internal documents that are not part of this repository.

## Notes

- The Headless API is in beta and changes; the repo follows its state as of late 2026.
- This is a demo without support. Issues and pull requests are welcome, but there is no warranty and no promised response time.
- Product photos in `public/editorial` were generated for this demo (AI-generated, fictional brands and products).
- Fonts Newsreader and Archivo are under SIL OFL 1.1 (`src/fonts/`). Code is MIT, see [LICENSE](LICENSE).

Made by [Webotvůrci](https://www.webotvurci.cz).

## Česky

Headless e-shop nad Shoptet Headless API a Premium REST API (Next.js App Router, RSC). Ukazuje, co Headless API umí,
a jeho mezery (parametry variant, vyhledávání, URL menu) řeší adaptéry. Tokeny zůstávají jen na serveru, katalog je
statický s revalidací přes tagy a webhooky, košík běží přes server actions a pokladna je Shoptet.

Živé demo: https://headless.webotvurci.com. Co je headless, pro koho dává smysl a jak demo funguje, popisuje
článek [Headless e-shop na Shoptetu](https://www.webotvurci.cz/blog/headless-eshop-shoptet/).

Spuštění nad vlastním shopem: zkopíruj `.env.example` do `.env.local`, doplň tokeny, `pnpm install`, `pnpm dev`.
`pnpm check` běží bez tokenů, `pnpm build` a e2e testy tokeny potřebují. Headless API je beta. Je to demo bez podpory;
issues a pull requesty jsou vítané, ale bez záruky. Fotky produktů v `public/editorial` jsou vygenerované pro demo.
