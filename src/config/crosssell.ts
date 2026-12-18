/**
 * What goes with what. Keys are subcategory indexNames (the `defaultCategory` of the catalog story),
 * values are complementing subcategories in order of preference. Cross-department pairs exist only
 * where they make sense (a coat takes a scarf, a lamp takes nothing from the wardrobe).
 * Used by the product page ("Dokončete výlohu"), the cart drawer and /kosik/.
 */
export const CATEGORY_COMPLEMENTS: Readonly<Record<string, readonly string[]>> = {
  // wear
  "bundy-a-kabaty": ["satky-a-cepice", "svetry-a-mikiny", "kalhoty-a-sukne", "tasky-a-batohy"],
  "svetry-a-mikiny": ["satky-a-cepice", "kalhoty-a-sukne", "trika-a-kosile", "bundy-a-kabaty"],
  "kalhoty-a-sukne": ["trika-a-kosile", "svetry-a-mikiny", "tasky-a-batohy", "sperky-a-hodinky"],
  "trika-a-kosile": ["kalhoty-a-sukne", "sperky-a-hodinky", "bundy-a-kabaty", "satky-a-cepice"],
  // accessories
  "satky-a-cepice": ["bundy-a-kabaty", "svetry-a-mikiny", "tasky-a-batohy"],
  "sperky-a-hodinky": ["trika-a-kosile", "tasky-a-batohy", "satky-a-cepice"],
  "tasky-a-batohy": ["bundy-a-kabaty", "satky-a-cepice", "sperky-a-hodinky"],
  // desk
  "psaci-potreby": ["zapisniky-a-papir"],
  "zapisniky-a-papir": ["psaci-potreby"],
  // home
  "bytovy-textil": ["svicny-a-vune", "keramika-a-vazy"],
  "keramika-a-vazy": ["svicny-a-vune", "bytovy-textil"],
  "svicny-a-vune": ["keramika-a-vazy", "bytovy-textil"],
  // table
  nadobi: ["kuchynske-pomucky"],
  "kuchynske-pomucky": ["nadobi"],
};

/** Hand-picked partners of single products (catalog codes), tried before the category map. */
export const CODE_COMPLEMENTS: Readonly<Record<string, readonly string[]>> = {
  "BUN-01": ["SAT-03", "SAT-05", "SAT-01"], // wool coat: cashmere scarf, leather gloves, wool hat
  "NAD-02": ["KUC-07", "KUC-08"], // stoneware mug: teapot, cork coasters
  "PSA-05": ["PSA-06", "ZAP-01", "PSA-07"], // desk lamp: organiser, notebook, paperweight
};

/** Where a cart line's department decides the one cross-sell query: wear carts are topped up from accessories. */
export const CROSS_SELL_ROOT: Readonly<Record<string, string>> = {
  wear: "doplnky",
  acc: "doplnky",
  home: "domov",
  table: "stul-a-kuchyne",
  desk: "psaci-stul",
};
