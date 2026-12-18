# Rules for AI agents

This file shows how we work on this project with AI coding agents (Claude, Codex). Humans can read it as the short
version of the architecture rules.

A fast, good-looking headless storefront on top of the Shoptet Headless API; gaps of the beta API are filled from the
Shoptet Premium REST API.

## Stack
- Next.js (App Router) + React Server Components, TypeScript `strict`, pnpm, Tailwind CSS v4.
- GraphQL types via `@graphql-codegen` (client preset, typed document nodes) from `docs/reference/headless-schema.graphql`
  (refresh by introspection: `pnpm codegen:pull`).
- Tests: Vitest (unit: mappers, prices, variants, clients with mocks), Playwright (e2e against a running app and a live shop).
- No other big library (UI kit, state manager, GraphQL client like Apollo) without a note in the change description. `fetch` is enough.

## Commands
- `pnpm dev`: local development (port 3000).
- `pnpm check`: lint + typecheck + unit tests. Must pass before every commit.
- `pnpm e2e [file]`: Playwright.
- `pnpm codegen`: generate types from `docs/reference/headless-schema.graphql`.
- `python3 scripts/gql.py '<query>' [--lang en] [--cur EUR]` and `python3 scripts/rest.py GET /api/...`: manual calls
  to the live API (tokens are read from `.env.local` and never printed). Prints query cost and latency.

## Architecture rules
1. **Tokens stay on the server.** Merchant token, access token, private REST token and `cartId` never reach the browser
   (no `NEXT_PUBLIC_*`, never passed to client components). Every module that touches a token starts with `import "server-only"`.
   The Headless API cannot be called from a browser anyway (token exchange with `Origin` gives 403, no CORS).
2. **One door to the API: `src/lib/shoptet/`.** Headless client (`headless.ts`: access token cache, refresh before
   expiry and once after a `401`, `X-Language`/`X-Currency` headers, cost and latency log) and REST client (`rest.ts`:
   max 3 concurrent connections, honours `Retry-After`). Components and pages never call the API directly.
3. **Map to our own domain types.** API responses are mapped immediately (`src/lib/shoptet/mappers/`) to types in
   `src/lib/domain/` (Product, Variant, Money, Category...). UI works with domain types only. Money: `amount` is a string
   (catalog `"500.00"`, cart `"500"`), parse as decimal, format with `Intl.NumberFormat`.
4. **Cache and ISR.** Catalog and content are generated statically with revalidation and tags (`product:<id>`,
   `category:<indexName>`, `menu`, `shop`...). REST webhooks call `/api/revalidate` (signature verified). The cart is always dynamic.
5. **Queries save points.** Select only the fields the UI shows. The product list and the category filters are two
   queries, not one (one "everything" query cost 19,255 of the 20,000 limit). No lists in lists without a reason.
   Measure every new query (`scripts/gql.py`) and write its cost in a comment above it.
6. **Cart:** `cartId` lives in an httpOnly, secure, sameSite=lax cookie. Mutations go through server actions, one mutation
   per request. Always read `userErrors` and `warnings`. Add to cart with the `id` from `variants`, never from the product.
   Quantities are integers only (the API has a bug with decimal quantities).
7. **Checkout is Shoptet.** "Checkout" leads to our `/checkout` route, which reads `cart.checkoutUrl` (single use, 10 min)
   only at that moment and redirects to `shop.url + checkoutUrl`. The link is never stored or rendered.
8. **API gaps are solved by adapters, not UI hacks:** variant parameters from REST (`include=variantParameters`, matched
   by variant code), search through `src/lib/search/` (Revelor, interface with a local fallback), menu URLs derived from
   `indexName`. Placeholder data from the beta (`searchProducts`, `filteredBrandProducts`, `gifts`, `xyDiscount`,
   `filteringParameters`, `discussionPosts`, `quantityDiscounts`) is not used.
9. **Demo data:** visible categories are controlled by a whitelist in `src/config/catalog.ts` (the dev shop is full of test categories).

## Repo layout
```
src/app/              routes (App Router): [locale]/..., api/revalidate, checkout
src/components/       UI (server components by default, client only where there is interaction)
src/lib/shoptet/      headless.ts, rest.ts, queries/, mappers/
src/lib/domain/       domain types and pure functions (prices, variants)
src/lib/search/       search interface + Revelor adapter
src/config/           category whitelist, languages, currencies
scripts/              gql.py, rest.py and other tools
tests/                unit/ (Vitest), e2e/ (Playwright)
```

## Language
- Code, file names, commit messages and comments: English, short.
- UI texts: Czech is the main language, English the second one. Texts go through the dictionary in `src/i18n/`, never hard-coded in components.

## Look and accessibility
Premium, modern shop, not a template: own typography, big photos, smooth transitions, mobile first.
Semantic HTML, visible focus states, AA contrast.

## Definition of done
- `pnpm check` passes, no `any` in new files,
- logic (mappers, prices, variants, clients) has unit tests,
- a new page or flow has an e2e spec with desktop and mobile screenshots,
- new queries have a measured cost in a comment, a page stays under 5,000 points per render,
- no errors in the browser or server console.

## Do not
- Do not change data in the Shoptet admin unless the task says so (REST writes only to a dev shop).
- Do not register webhooks or `template-include` snippets unless the task says so.
- Do not use placeholder data from the API beta.
- Do not add dependencies without mentioning them in the change description.
- Never read, print or commit `.env*` (except `.env.example`) or tokens.
