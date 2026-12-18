# Demo katalog „vitrína“

- `catalog.json` – zdroj dat pro import (generuje ho `scripts/catalog/build_catalog.py`, výstup je deterministický).
- `style.json` – model, rozměr, kvalita a společný suffix promptů fotek (bílé pozadí, 4:3, velký okraj).
- Obrázky vznikají `scripts/catalog/generate_images.py` do `tmp/catalog-images/` (necommitují se).

## Schéma `catalog.json`
- `brands[]`: `id`, `name`, `description{cs,en}` (9 smyšlených značek).
- `categories[]`: `indexName`, `parent` (null = oddělení), `tone` (`wear|acc|home|plinth`, tón podstavce), `name{cs,en}`,
  `description{cs,en}`, `imagePrompt`, `priority`. 5 oddělení, 14 podkategorií, žádná kolize s `indexName` v shopu.
- `products[]`:
  - `code` (unikátní, velká písmena), `name`, `shortDescription`, `description` (HTML) – vše `{cs,en}`,
  - `defaultCategory` (podkategorie), `categories[]` (další, tj. oddělení), `brand` (`brands[].id`),
  - `pricing`: `price`, volitelně `commonPrice` (běžná cena, přeškrtnutá, štítek `custom1`) nebo `actionPrice`
    + `validFrom`/`validTo` (2026-12-12 až 2027-02-28, štítek `action`); CZK, string se dvěma desetinnými místy, `vat` 21,
  - `flags[]`: `new`, `tip`, `action`, `custom1` (= Výprodej); texty v `flags` na kořeni,
  - `parameters[]`: filtrační parametry `name{cs,en}` + `value{cs,en}` (Materiál, Styl, Střih/Použití/Místnost),
  - `variants[]`: `code`, `options` (`size` nebo `color{cs,en,hex,key}`), `stock`; bez variant je skladem `stock` na produktu,
  - `colorImages`: true u 8 produktů, které mají obrázek per barva (`imagePrompts` s `role: "color"` a `color` = `key`),
  - `imagePrompts[]`: `role` (`hero|color|detail`), `text` (anglicky; suffix ze `style.json` se přidá při generování).
- Pořadí obrázků: `<code>-<n>.jpg` odpovídá pořadí v `imagePrompts`, obrázek kategorie `category-<indexName>.jpg`.

## Import do dev shopu (`scripts/catalog/import.py`)
Kroky: `brands`, `params`, `filters`, `categories`, `products`, `prices`, `images`, `variant-images` (`--step`, `--only`, `--dry-run`).
Skript je idempotentní (hledá podle `code`/`indexName`), stav (kód -> guid) je v `data/catalog/state.json`.

**Import obrázků vyžaduje dočasný webhook `job:finished`.** Shoptet jinak odmítne `POST /api/products/{guid}/images/shop`
(403 `required-webhook-registration`). Postup: `python3 scripts/catalog/serve.py` (servíruje `tmp/catalog-images`,
na POST odpoví 200), veřejný tunel (`cloudflared tunnel --url http://localhost:8765`, před použitím chvíli počkat na DNS; free localhost.run bývá pomalý a ztrácí fotky),
`POST /api/webhooks` s `job:finished` na URL tunelu, `import.py --step images --base-url <url>` (po jednom produktu, čeká na dokončení), potom
`--step variant-images`, a nakonec webhook smazat (`DELETE /api/webhooks/{id}`) a ověřit `GET /api/webhooks`.
Fronta jobů je krátká (403 `too-many-enqueued-jobs`), skript čeká a opakuje.

## Fotky podle `docs/design/image-spec.md`
- `scripts/catalog/story_data.py` (texty pro příběh a rozměry) + `enrich_catalog.py` (idempotentní; po každém `build_catalog.py`
  spustit znovu) doplní do `catalog.json`: `world`, `images[]` (`role` = `front|back|angle|macro|scene|flatlay|scale|color`, `file`,
  `caption`, `alt{cs,en}`), `highlight`, `materials`, `care`, `careNote`, `dimensions` nebo `sizeChart`, `fitNote`.
- Soubory: `<code>-1.jpg` (packshot, vstup pro všechny ostatní záběry), `-2` záda/úhel, `-3` makro, `-4` scéna, `-5` flatlay/měřítko,
  `<code>-c-<key>.jpg` barevné varianty.
- `generate_images.py` (`--group showcase|hero|corners|blog|deptheaders|subheaders|misc|products`, `--only`, `--redo`, `--dry-run`)
  generuje záběry jako `images.edit` s packshotem jako referencí; editorial do `tmp/editorial-images/`; náklady v `tmp/gen-cost.jsonl`
  (cca 0,048 USD za obrázek).
- `check_images.py --only CODE,...` kontroluje (bílé rohy, shoda barvy, výplň makra, OCR textu), `--sheet <cíl> --names a,b` skládá kontaktní list.
- `export_editorial.py` převede hero a rohy do `public/editorial/*.webp` (max ~250 kB) a vygeneruje `src/content/editorial.ts`.
- `serve.py` servíruje celé `tmp/` (`/catalog-images/`, `/editorial-images/`, `/covers/`). Import: `--step images --base-url <tunel>/catalog-images`,
  `--step category-images --editorial-url <tunel>/editorial-images`; titulky článků `scripts/content/import.py --cover-base-url <tunel>/covers`.

## Filtry v kategoriích a recenze (F0-8)
- **Filtrační parametry** (`import.py --step filters`) a barvy/velikosti variant samy v kategoriích nefiltrují. Headless
  `filteredCategoryProducts.filters.parametric` je vrací, až se v adminu zapnou **Nastavení → Produkty → Parametrické filtry → Přidat**:
  vybrat parametr a zaškrtnout kategorie. REST to neumí (v OpenAPI není). Zaškrtnutí rodiče samo zaškrtne podkategorie,
  ale jen když se zaškrtnutí provede v prohlížeči (potomky doplní ajax); při uložení bez rozbalení stromu zůstanou prázdné.
  Skriptem přes Playwright (přihlášení `SHOPTET_ADMIN_*`): `select[name=parameterId]` + `input[name="pageId[]"]`, tlačítko „Uložit".
- Nastaveno (ID parametru → oddělení): Materiál 48, Styl 51, Barva 4 (varianty, hex barvy se vrací v `values[].color`) → všech 5 oddělení;
  Střih 54 a Velikost 5 → Oděvy; Použití 57 → Doplňky, Stůl a kuchyně, Psací stůl; Místnost 60 → Domov. Včetně všech podkategorií.
  Hodnoty filtru jsou v Headless `id` ve tvaru `<parametr>:<hodnota>` (např. `48:282`), do `parametricFilters: [{code:"48", valueIds:["48:282"]}]`.
  Pozor: Headless zobrazí jen parametry, které mají v dané kategorii nějaký produkt.
- **Recenze:** `data/catalog/reviews.json` (produkt, jméno, hodnocení 3–5, datum za posledních 6 měsíců, český text) →
  `python3 scripts/catalog/reviews.py [--dry-run]` (`POST /api/reviews/products`, `authorized` a `visible` true, idempotentní podle
  produktu + jména + textu). Ověření: `product(input:{indexName}) { ratingSummary { voteCount averageRating } ratings(...) }`.
- **Kvalita dat (N1):** `python3 scripts/catalog/audit_data.py` hlídá rozpory (rozměry v textu × `dimensions`, materiál, péče × materiál,
  CS/EN čísla, příznak akce × cena, opakovaná slova; `--dump` vypíše kompaktní text všech produktů). Opravy jsou v idempotentním
  `scripts/catalog/fix_data.py` (spouštět po `build_catalog.py`/`enrich_catalog.py`, regenerace přepíše ruční úpravy). Úprava textu
  recenze: `reviews.py` při stejném autorovi a jiném textu pošle `PATCH /api/reviews/products/{id}` (celé číslo `id`, ne guid).
  Přehled oprav a zápisů do shopu: `docs/reports/data-fixes.md`.
