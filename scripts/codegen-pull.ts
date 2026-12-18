// Pulls the Headless API schema via introspection and overwrites the reference schema.
// Usage: pnpm codegen:pull (reads .env.local through node --env-file). Tokens are never printed.
import { buildClientSchema, getIntrospectionQuery, printSchema } from "graphql";
import type { IntrospectionQuery } from "graphql";
import { writeFileSync } from "node:fs";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

const shop = need("SHOPTET_SHOP_URL").replace(/\/+$/, "");
const merchant = need("SHOPTET_HEADLESS_MERCHANT_TOKEN");

const tokenRes = await fetch(`${shop}/action/HeadlessApi/token/`, {
  method: "POST",
  headers: { Authorization: `Bearer ${merchant}` },
});
if (!tokenRes.ok) throw new Error(`Token exchange failed: HTTP ${tokenRes.status}`);
const { access_token } = (await tokenRes.json()) as { access_token: string };

const res = await fetch(`${shop}/api/storefront`, {
  method: "POST",
  headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: getIntrospectionQuery() }),
});
if (!res.ok) throw new Error(`Introspection failed: HTTP ${res.status}`);
const json = (await res.json()) as { data?: IntrospectionQuery; errors?: unknown };
if (!json.data) throw new Error(`Introspection returned errors: ${JSON.stringify(json.errors)}`);

writeFileSync("docs/reference/headless-schema.graphql", printSchema(buildClientSchema(json.data)) + "\n");
console.log("Schema written to docs/reference/headless-schema.graphql");
