#!/usr/bin/env python3
"""Builds data/catalog/catalog.json from the compact product table below.

The generated JSON is the source of truth for import and image generation; rerun this script only
when the table changes (`python3 scripts/catalog/build_catalog.py`). Output is deterministic.
"""
import json
import zlib
from decimal import Decimal
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "data" / "catalog" / "catalog.json"
VALID_FROM, VALID_TO = "2026-12-12", "2027-02-28"

# --- vocabularies -------------------------------------------------------------------------------
# key: (cs, en, care cs, care en)
MAT = {
    "cotton": ("bavlna", "cotton", "Pereme na 40 °C, sušíme v rozloženém stavu.", "Machine wash at 40 °C, dry flat."),
    "orgcotton": ("organická bavlna", "organic cotton", "Pereme na 40 °C, nežehlíme potisk.", "Machine wash at 40 °C, do not iron the print."),
    "linen": ("len", "linen", "Pereme na 40 °C, len se časem změkčí a lehce mačká.", "Machine wash at 40 °C; linen softens over time and creases lightly."),
    "wool": ("vlna", "wool", "Pereme ručně nebo v programu na vlnu při 30 °C.", "Hand wash or use the wool cycle at 30 °C."),
    "merino": ("merino vlna", "merino wool", "Pereme v programu na vlnu při 30 °C, sušíme vleže.", "Wool cycle at 30 °C, dry flat."),
    "cashmere": ("kašmír", "cashmere", "Pereme ručně ve vlažné vodě, nežmoulat.", "Hand wash in lukewarm water, do not wring."),
    "leather": ("hovězí useň", "cow leather", "Otíráme vlhkým hadříkem, jednou za sezonu ošetříme voskem.", "Wipe with a damp cloth, treat with wax once a season."),
    "denim": ("denim", "denim", "Pereme naruby na 30 °C.", "Wash inside out at 30 °C."),
    "cord": ("manšestr", "corduroy", "Pereme naruby na 30 °C.", "Wash inside out at 30 °C."),
    "fleece": ("recyklovaný fleece", "recycled fleece", "Pereme na 30 °C, bez aviváže.", "Wash at 30 °C, no fabric softener."),
    "nylon": ("recyklovaný nylon", "recycled nylon", "Pereme na 30 °C, nežehlíme.", "Wash at 30 °C, do not iron."),
    "canvas": ("bavlněné plátno", "cotton canvas", "Pereme na 30 °C.", "Wash at 30 °C."),
    "silver": ("stříbro 925", "925 silver", "Leštíme jemným hadříkem, uchováváme odděleně.", "Polish with a soft cloth, store separately."),
    "brass": ("mosaz", "brass", "Leštíme jemným hadříkem, časem získá patinu.", "Polish with a soft cloth; it develops a patina over time."),
    "steel": ("nerezová ocel", "stainless steel", "Otíráme vlhkým hadříkem.", "Wipe with a damp cloth."),
    "metal": ("lakovaný kov", "coated metal", "Otíráme vlhkým hadříkem.", "Wipe with a damp cloth."),
    "ceramic": ("glazovaná keramika", "glazed ceramic", "Lze mýt v myčce.", "Dishwasher safe."),
    "stoneware": ("kamenina", "stoneware", "Lze mýt v myčce i používat v mikrovlnné troubě.", "Dishwasher and microwave safe."),
    "porcelain": ("porcelán", "porcelain", "Lze mýt v myčce.", "Dishwasher safe."),
    "glass": ("sklo", "glass", "Lze mýt v myčce, u ručně foukaného skla doporučujeme mytí ručně.", "Dishwasher safe; hand wash hand-blown glass."),
    "wax": ("sójový vosk", "soy wax", "Knot zkracujeme na 5 mm, nenecháváme hořet bez dozoru.", "Trim the wick to 5 mm and never leave a burning candle unattended."),
    "walnut": ("ořechové dřevo", "walnut wood", "Myjeme ručně, občas ošetříme olejem.", "Hand wash, oil occasionally."),
    "beech": ("bukové dřevo", "beech wood", "Myjeme ručně a hned utřeme.", "Hand wash and dry immediately."),
    "oak": ("dubové dřevo", "oak wood", "Otíráme vlhkým hadříkem, občas ošetříme olejem.", "Wipe with a damp cloth, oil occasionally."),
    "cork": ("korek", "cork", "Otíráme vlhkým hadříkem.", "Wipe with a damp cloth."),
    "paper": ("recyklovaný papír", "recycled paper", "Chraňte před vlhkem.", "Keep away from moisture."),
    "cloth": ("papír a lněná vazba", "paper with linen binding", "Chraňte před vlhkem.", "Keep away from moisture."),
    "pearl": ("sladkovodní perla a stříbro", "freshwater pearl and silver", "Leštíme jemným hadříkem, nevystavujeme parfémům.", "Polish with a soft cloth and keep away from perfume."),
    "terry": ("froté z bavlny", "cotton terry", "Pereme na 60 °C, nepoužíváme aviváž.", "Wash at 60 °C, no fabric softener."),
    "jute": ("juta a bavlna", "jute and cotton", "Čistíme vysáváním, skvrny odsajeme vlhkým hadříkem.", "Vacuum; blot stains with a damp cloth."),
}
STYLE = {
    "minimal": ("minimalistický", "minimalist"),
    "classic": ("klasický", "classic"),
    "nordic": ("skandinávský", "Scandinavian"),
    "rustic": ("venkovský", "rustic"),
    "modern": ("moderní", "modern"),
    "retro": ("retro", "retro"),
}
# department -> (parameter cs, parameter en, {key: (cs, en)})
THIRD = {
    "odevy": ("Střih", "Fit", {"loose": ("volný", "relaxed"), "slim": ("přiléhavý", "slim"), "regular": ("klasický", "regular")}),
    "doplnky": ("Použití", "Use", {"city": ("do města", "city"), "travel": ("na cesty", "travel"), "festive": ("slavnostní", "occasion")}),
    "domov": ("Místnost", "Room", {"living": ("obývací pokoj", "living room"), "bedroom": ("ložnice", "bedroom"), "bath": ("koupelna", "bathroom"), "any": ("celý byt", "whole home")}),
    "stul-a-kuchyne": ("Použití", "Use", {"daily": ("každý den", "everyday"), "festive": ("slavnostní tabule", "festive table"), "serving": ("servírování", "serving")}),
    "psaci-stul": ("Použití", "Use", {"office": ("kancelář", "office"), "home": ("domácí stůl", "home desk"), "gift": ("dárek", "gift")}),
}
COLORS = {
    "black": ("černá", "Black", "#1d1d1f"),
    "ecru": ("režná", "Ecru", "#efe8d8"),
    "sand": ("písková", "Sand", "#d6c3a1"),
    "sage": ("šalvějová", "Sage", "#a3b18a"),
    "navy": ("námořnická", "Navy", "#1f2f4f"),
    "terracotta": ("terakota", "Terracotta", "#c0654a"),
    "grey": ("šedá", "Grey", "#8d8f94"),
    "lilac": ("šeříková", "Lilac", "#b9a6d3"),
    "mustard": ("hořčicová", "Mustard", "#d4a017"),
    "cobalt": ("kobaltová", "Cobalt", "#2547d0"),
    "brick": ("cihlová", "Brick", "#b5482f"),
    "lemon": ("citronová", "Lemon", "#f2d43a"),
    "ink": ("inkoustová", "Ink", "#1d1e3a"),
    "cherry": ("třešňová", "Cherry", "#c1173f"),
    "tangerine": ("mandarinková", "Tangerine", "#f08a24"),
    "silver": ("stříbrná", "Silver", "#c0c3c8"),
    "moss": ("mechová", "Moss", "#6b7f3a"),
    "ochre": ("okrová", "Ochre", "#c8962c"),
    "smoky": ("kouřově modrá", "Smoky blue", "#6d8aa0"),
    "enamel": ("smaltová modrá", "Enamel blue", "#2c6fa8"),
    "tomato": ("rajčatová", "Tomato", "#d93a25"),
    "pistachio": ("pistáciová", "Pistachio", "#b4cf8e"),
    "signal": ("signální žlutá", "Signal yellow", "#ffd600"),
    "coral": ("korálová", "Coral", "#ff6f61"),
}
# Palette pass (F0-5): ~60 % of products get a vivid department colour, the rest stay neutral.
COLOR_OVERRIDE = {}
for _line in """
TRK-02=vivid cobalt blue|TRK-03=cobalt blue and white stripe|TRK-05=brick red|TRK-06=bright lemon yellow
SVE-01=vivid cobalt blue|SVE-03=sage green|SVE-05=brick red|SVE-06=cream with a bold cobalt blue pattern|SVE-07=bright lemon yellow
KAL-02=sage green|KAL-04=vivid cobalt blue|KAL-05=brick red|KAL-07=bright lemon yellow
BUN-02=vivid cobalt blue|BUN-03=brick red|BUN-06=bright lemon yellow
TAS-01=deep cherry red|TAS-04=bright tangerine orange|TAS-07=vivid cobalt blue
SAT-03=deep cherry red|SPE-03=deep cherry red|SPE-07=steel case with a cobalt blue dial
TEX-03=smoky blue|TEX-04=moss green|TEX-07=ochre yellow|TEX-08=moss green
SVI-03=smoky blue tinted glass|SVI-05=terracotta|SVI-07=ochre yellow
KER-02=smoky blue tinted glass|KER-04=ochre speckled glaze|KER-05=terracotta
NAD-03=tomato red|NAD-04=pistachio green|NAD-07=enamel blue|NAD-08=tomato red
KUC-03=tomato red|KUC-04=enamel blue stripe on white|KUC-06=pistachio green painted wood|KUC-07=enamel blue
ZAP-03=cobalt blue|ZAP-05=signal yellow, coral and cobalt blue|ZAP-06=coral|PSA-01=cobalt blue|PSA-02=signal yellow|PSA-03=coral|PSA-05=signal yellow
""".strip().splitlines():
    for _kv in _line.split("|"):
        _k, _v = _kv.split("=", 1)
        COLOR_OVERRIDE[_k] = _v
VAR_OVERRIDE = {
    "TAS-02": "C:cobalt,cherry,ecru*", "TAS-03": "C:black,cobalt,tangerine*", "SAT-01": "C:tangerine,cobalt,grey*",
    "SAT-02": "C:cherry,cobalt,ecru", "SAT-04": "C:cobalt,black,tangerine*", "SAT-06": "C:cherry,cobalt,silver",
    "TEX-01": "C:terracotta,moss,smoky*", "TEX-02": "C:ochre,smoky,ecru*", "TEX-06": "C:ecru,terracotta,smoky",
    "KER-03": "C:terracotta,moss,ochre", "NAD-02": "C:enamel,tomato,pistachio*", "ZAP-02": "C:signal,cobalt,coral*",
}
USE_SENTENCE = {
    "odevy": ("Střih je cílený na každodenní nošení a dobře se kombinuje s ostatními kousky ve vitríně.",
              "The cut is made for everyday wear and combines easily with the other pieces in the shop."),
    "doplnky": ("Praktická velikost a poctivé zpracování, aby doplněk vydržel víc sezón.",
                "A practical size and honest construction so the piece lasts more than a season."),
    "domov": ("Do bytu přinese klidný tón a materiál, který příjemně stárne.",
              "It brings a calm tone and a material that ages well."),
    "stul-a-kuchyne": ("Věc do každodenního provozu, ne jen na vystavení.",
                       "Made for daily use, not just for display."),
    "psaci-stul": ("Na stůl, do tašky i jako menší dárek.",
                   "For the desk, the bag, or as a small gift."),
}

# --- departments --------------------------------------------------------------------------------
# (indexName, cs, en, tone, desc cs, desc en, image prompt, [subcategories])
DEPARTMENTS = [
    ("odevy", "Oděvy", "Clothing", "wear",
     "Základní kousky z přírodních materiálů: trika, pleteniny, kalhoty a svrchní vrstvy.",
     "Basics in natural materials: tees, knitwear, trousers and outerwear.",
     "A neatly folded stack of three garments (a cream knit sweater, a sage linen shirt, navy trousers)",
     [("trika-a-kosile", "Trika a košile", "Tees and shirts", "Trika, košile a polokošile z bavlny a lnu.", "Tees, shirts and polos in cotton and linen.", "A folded white cotton t-shirt and a folded sand linen shirt"),
      ("svetry-a-mikiny", "Svetry a mikiny", "Knitwear and sweatshirts", "Vlněné svetry, kardigany a těžké mikiny.", "Wool sweaters, cardigans and heavy sweatshirts.", "A folded oatmeal merino sweater and a grey hooded sweatshirt"),
      ("kalhoty-a-sukne", "Kalhoty a sukně", "Trousers and skirts", "Kalhoty, džíny, sukně a šortky.", "Trousers, jeans, skirts and shorts.", "A folded pair of sand chino trousers and a folded pleated midi skirt"),
      ("bundy-a-kabaty", "Bundy a kabáty", "Jackets and coats", "Kabáty, bundy a vesty na chladnější dny.", "Coats, jackets and vests for colder days.", "A camel wool coat on a minimal wooden hanger and a folded navy jacket")]),
    ("doplnky", "Doplňky", "Accessories", "acc",
     "Tašky, šály, čepice a drobné šperky na každý den.",
     "Bags, scarves, hats and small jewellery for every day.",
     "A tan leather handbag, a folded grey scarf and a small silver ring arranged together",
     [("tasky-a-batohy", "Tašky a batohy", "Bags and backpacks", "Kabelky, batohy, shoppery a peněženky.", "Handbags, backpacks, totes and wallets.", "A tan leather bag next to a black canvas backpack"),
      ("satky-a-cepice", "Šátky a čepice", "Scarves and hats", "Čepice, šály, šátky a rukavice.", "Beanies, scarves, bandanas and gloves.", "A folded mustard wool beanie and a rolled grey scarf"),
      ("sperky-a-hodinky", "Šperky a hodinky", "Jewellery and watches", "Stříbrné a mosazné šperky, minimalistické hodinky.", "Silver and brass jewellery, minimalist watches.", "A pair of silver hoop earrings and a thin silver necklace on a small stone dish")]),
    ("domov", "Domov", "Home", "home",
     "Textil, svíčky a keramika, které uklidní byt.",
     "Textiles, candles and ceramics that calm a home.",
     "A sage green throw, a white ceramic vase with dried grass and a candle in a glass jar",
     [("bytovy-textil", "Bytový textil", "Home textiles", "Deky, povlaky, povlečení a koupelnový textil.", "Throws, covers, bedding and bathroom textiles.", "A folded wool blanket and a linen cushion cover"),
      ("svicny-a-vune", "Svíčky a vůně", "Candles and scents", "Svíčky, svícny, difuzéry a vonné tyčinky.", "Candles, holders, diffusers and incense.", "A soy candle in a glass jar and a brass candle holder"),
      ("keramika-a-vazy", "Keramika a vázy", "Ceramics and vases", "Vázy, misky a podnosy z keramiky a skla.", "Vases, bowls and trays in ceramic and glass.", "A matte stoneware vase and a shallow ceramic bowl")]),
    ("stul-a-kuchyne", "Stůl a kuchyně", "Table and kitchen", "home",
     "Nádobí a kuchyňské pomůcky do každodenního provozu.",
     "Tableware and kitchen tools for daily use.",
     "A white porcelain plate, a stoneware mug and a walnut cutting board arranged together",
     [("nadobi", "Nádobí", "Tableware", "Talíře, hrnky, sklenice a servírovací nádoby.", "Plates, mugs, glasses and serving ware.", "A stack of white porcelain plates and a stoneware mug"),
      ("kuchynske-pomucky", "Kuchyňské pomůcky", "Kitchen tools", "Prkénka, nože, mlýnky a textil do kuchyně.", "Boards, knives, mills and kitchen textiles.", "A walnut cutting board with a bread knife and a pepper mill")]),
    ("psaci-stul", "Psací stůl", "Desk", "plinth",
     "Zápisníky, psací potřeby a doplňky na stůl.",
     "Notebooks, writing tools and desk accessories.",
     "A linen-bound notebook, a fountain pen and a small brass paperweight arranged together",
     [("zapisniky-a-papir", "Zápisníky a papír", "Notebooks and paper", "Zápisníky, diáře, skicáky a kalendáře.", "Notebooks, planners, sketchbooks and calendars.", "A stack of three plain notebooks in cream, sage and navy"),
      ("psaci-potreby", "Psací potřeby a stůl", "Writing and desk", "Pera, tužky, lampy a organizéry.", "Pens, pencils, lamps and organisers.", "A fountain pen, two pencils and a brass desk organiser")]),
]

BRANDS = [
    ("havran", "Havran", "Havran", "Basics z přírodních materiálů, šité v malých sériích.", "Natural-material basics sewn in small batches."),
    ("soukenka", "Soukenka", "Soukenka", "Pleteniny a vlněné kousky s důrazem na střih.", "Knitwear and wool pieces with a focus on cut."),
    ("nordal", "Nordal", "Nordal", "Kožené doplňky a tašky bez zbytečných ozdob.", "Leather accessories and bags without extra decoration."),
    ("pomnenka", "Pomněnka", "Pomněnka", "Drobné šperky ze stříbra a mosazi.", "Small jewellery in silver and brass."),
    ("studio-mlha", "Studio Mlha", "Studio Mlha", "Bytový textil v tlumených tónech.", "Home textiles in muted tones."),
    ("oliva-works", "Oliva Works", "Oliva Works", "Keramika a sklo z menší dílny.", "Ceramics and glass from a small workshop."),
    ("bukova", "Bukova", "Bukova", "Dřevěné kuchyňské pomůcky a drobný nábytek.", "Wooden kitchen tools and small furniture."),
    ("linka-a-tus", "Linka & Tuš", "Linka & Tuš", "Papírenské zboží a psací potřeby.", "Stationery and writing tools."),
    ("kamen-a-len", "Kámen & Len", "Kámen & Len", "Svíčky, vůně a nádobí z přírodních surovin.", "Candles, scents and tableware from natural raw materials."),
]
BRAND_NAME = {b[0]: b[1] for b in BRANDS}

# --- product table ------------------------------------------------------------------------------
# code|cs|en|price|brand|mat|style|third|colour (en, for prompts)|short cs|short en|flags|variants
# flags: n=new t=tip a=action price c=common price (sale)   variants: S:XS-XL | C:a,b,c | (empty)
# "*" after the variants marks products whose colour variants get their own image.
TABLE = {
    "trika-a-kosile": """
TRK-01|Tričko z organické bavlny|Organic cotton T-shirt|590|havran|orgcotton|minimal|regular|white|Střední gramáž, rovný střih a zpevněný výstřih.|Midweight jersey, straight cut and a reinforced neckline.|n|S:XS-XL
TRK-02|Lněná košile|Linen shirt|1490|havran|linen|classic|loose|sand|Volnější košile s knoflíky z perleti a kapsou na hrudi.|A relaxed shirt with mother-of-pearl buttons and a chest pocket.|a|S:XS-XXL
TRK-03|Tričko s dlouhým rukávem v proužku|Striped long-sleeve tee|790|havran|cotton|retro|regular|navy and cream stripe|Žebrovaná manžeta a pruh široký 12 mm.|Ribbed cuffs and a 12 mm stripe.||S:XS-XL
TRK-04|Košile oxford|Oxford shirt|1390|havran|cotton|classic|regular|light blue|Klasická košile z bavlny oxford s límečkem na knoflíky.|A classic oxford cotton shirt with a button-down collar.|t|S:S-XXL
TRK-05|Halenka s volánem|Ruffle blouse|1190|soukenka|cotton|retro|loose|ivory|Lehká halenka s volánem u výstřihu a zapínáním vzadu.|A light blouse with a ruffled neckline and back fastening.|c|S:XS-L
TRK-06|Polokošile piqué|Piqué polo shirt|990|havran|cotton|classic|slim|sage green|Piquéová pletenina, dva knoflíky a boční rozparky.|Piqué knit, two buttons and side vents.||S:S-XXL
TRK-07|Žebrované tílko|Ribbed tank top|490|havran|orgcotton|minimal|slim|black|Přiléhavé tílko z žebrované bavlny s elastanem.|A fitted tank top in ribbed cotton with elastane.|c|S:XS-L
""",
    "svetry-a-mikiny": """
SVE-01|Svetr z merino vlny|Merino crew-neck sweater|2190|soukenka|merino|minimal|regular|oatmeal|Jemná příze, kulatý výstřih, nehřeje přes míru.|Fine yarn and a crew neck; warm without being heavy.|t|S:XS-XL
SVE-02|Mikina s kapucí z těžké bavlny|Heavyweight hooded sweatshirt|1590|havran|cotton|modern|loose|heather grey|Gramáž 420 g/m², kapuce s dvojitou vrstvou a kapsa vpředu.|420 gsm cotton, double-layer hood and a front pocket.|n|S:S-XXL
SVE-03|Pletený kardigan|Knitted cardigan|1990|soukenka|wool|classic|regular|dark green|Hrubší pletení, dřevěné knoflíky a dvě kapsy.|Chunky knit with wooden buttons and two pockets.|a|S:XS-XL
SVE-04|Rolák z jemné vlny|Fine wool turtleneck|1790|soukenka|wool|minimal|slim|black|Přiléhavý rolák, který se nepouští u krku.|A fitted turtleneck with a neck that keeps its shape.||S:XS-L
SVE-05|Mikina na zip|Zip-up sweatshirt|1690|havran|cotton|modern|regular|navy|Kovový zip, náprsní kapsa a elastické lemy.|Metal zip, chest pocket and elasticated hems.||S:S-XXL
SVE-06|Norský svetr|Nordic pattern sweater|2490|soukenka|wool|nordic|loose|cream with navy pattern|Tradiční vzor u výstřihu a na ramenou, hustá pletenina.|A traditional pattern at the neck and shoulders in a dense knit.|c|S:S-XL
SVE-07|Pletená vesta|Knitted vest|1390|soukenka|merino|classic|regular|camel|Vesta s výstřihem do V, vhodná přes košili.|A V-neck vest that works over a shirt.||S:XS-XL
""",
    "kalhoty-a-sukne": """
KAL-01|Lněné kalhoty|Linen trousers|1690|havran|linen|minimal|loose|natural beige|Volný střih se sklady a gumou v pase vzadu.|Relaxed cut with pleats and a back elastic waist.|n|S:XS-XL
KAL-02|Kalhoty chino|Chino trousers|1490|havran|cotton|classic|regular|sand|Bavlněný kepr, rovné nohavice, kapsy do šití.|Cotton twill, straight legs and side-seam pockets.|a|S:S-XXL
KAL-03|Džíny rovný střih|Straight-leg jeans|1890|havran|denim|classic|regular|indigo|Pevný denim 12 oz s patinou po praní.|12 oz denim that fades well.|t|S:S-XXL
KAL-04|Plisovaná midi sukně|Pleated midi skirt|1590|soukenka|nylon|modern|loose|lilac|Lehká plisovaná sukně s pasem na gumu.|A light pleated skirt with an elastic waist.|c|S:XS-L
KAL-05|Manšestrové kalhoty|Corduroy trousers|1790|havran|cord|retro|regular|rust brown|Jemný manšestr, vyšší pas a zapínání na knoflíky.|Fine-wale corduroy, high waist and button fly.||S:S-XL
KAL-06|Teplákové kalhoty|Sweatpants|1190|havran|cotton|modern|loose|heather grey|Zúžené nohavice, šňůrka a kapsy do šití.|Tapered legs, drawcord and side pockets.||S:XS-XXL
KAL-07|Lněné šortky|Linen shorts|990|havran|linen|minimal|regular|sage green|Šortky nad kolena se šňůrkou v pase.|Above-the-knee shorts with a drawcord waist.|c|S:XS-XL
""",
    "bundy-a-kabaty": """
BUN-01|Vlněný kabát|Wool coat|5490|soukenka|wool|classic|regular|camel|Jednořadový střih, podšívka z viskózy, délka pod kolena.|Single-breasted cut, viscose lining, knee length.|t|S:S-XL
BUN-02|Bunda coach|Coach jacket|2790|havran|nylon|modern|regular|olive|Lehká bunda s patentkami a kapsami v bočních švech.|A light jacket with snap buttons and side-seam pockets.|n|S:S-XXL
BUN-03|Prošívaná vesta|Quilted vest|2290|havran|nylon|modern|regular|navy|Vesta s recyklovanou výplní, zapínání na zip.|A vest with recycled padding and a zip front.|a|S:S-XXL
BUN-04|Plášť do deště|Rain coat|3190|havran|nylon|minimal|loose|stone|Vodoodpudný plášť s kapucí a zalepenými švy.|A water-repellent coat with a hood and taped seams.||S:XS-XL
BUN-05|Džínová bunda|Denim jacket|2490|havran|denim|retro|regular|mid blue|Klasická džínová bunda s hrudními kapsami.|A classic denim jacket with chest pockets.|c|S:S-XL
BUN-06|Fleecová bunda|Fleece jacket|1990|havran|fleece|nordic|regular|cream|Teplá bunda z recyklovaného fleecu s límcem ke krku.|A warm recycled fleece jacket with a stand collar.||S:S-XXL
BUN-07|Bomber|Bomber jacket|2890|soukenka|nylon|retro|regular|dark green|Bomber s žebrovanými lemy a kapsou na rukávu.|Bomber with ribbed trims and a sleeve pocket.|a|S:S-XL
""",
    "tasky-a-batohy": """
TAS-01|Kožená kabelka|Leather handbag|3490|nordal|leather|classic|city|tan|Jedna hlavní přihrádka, vnitřní kapsa na zip a nastavitelný popruh.|One main compartment, an inner zip pocket and an adjustable strap.|t|
TAS-02|Plátěný shopper|Canvas tote bag|390|havran|canvas|minimal|city|natural|Pevná taška na rameno, vnitřní kapsa a nosnost do 10 kg.|A sturdy shoulder tote with an inner pocket, carrying up to 10 kg.|n|C:ecru,black,sage*
TAS-03|Městský batoh|City backpack|2190|nordal|nylon|modern|city|black|Přihrádka na notebook do 15 palců a skrytá kapsa na zádech.|A sleeve for laptops up to 15 inches and a hidden back pocket.||C:black,navy,sand*
TAS-04|Ledvinka|Belt bag|790|nordal|nylon|modern|city|dark grey|Dvě kapsy na zip a pásek do 120 cm.|Two zip pockets and a strap up to 120 cm.|c|
TAS-05|Cestovní taška weekender|Weekender travel bag|2990|nordal|canvas|rustic|travel|waxed olive|Voskované plátno, kožené uši a objem 40 l.|Waxed canvas, leather handles and a 40 l capacity.||
TAS-06|Pouzdro na notebook|Laptop sleeve|1290|nordal|leather|minimal|city|cognac|Pouzdro pro 13 až 14 palců s plstěnou podšívkou.|A sleeve for 13 to 14 inch laptops with a felt lining.|a|
TAS-07|Kožená peněženka|Leather wallet|990|nordal|leather|classic|city|dark brown|Osm přihrádek na karty a kapsa na mince.|Eight card slots and a coin pocket.||
""",
    "satky-a-cepice": """
SAT-01|Vlněná čepice|Wool beanie|590|soukenka|wool|nordic|city|mustard|Oboustranně pletená čepice, univerzální velikost.|A double-knit beanie, one size.|n|C:mustard,grey,navy*
SAT-02|Bavlněný šátek|Cotton bandana|690|havran|cotton|retro|city|terracotta|Čtvercový šátek 70 × 70 cm, ručně obšitý.|A square scarf, 70 × 70 cm, hand hemmed.||C:terracotta,navy,ecru
SAT-03|Kašmírový šál|Cashmere scarf|2490|soukenka|cashmere|classic|festive|light grey|Šál 180 × 40 cm s ručně dělanými střapci.|A 180 × 40 cm scarf with hand-finished fringes.|t|
SAT-04|Kšiltovka|Baseball cap|490|havran|cotton|modern|city|sand|Šestidílná kšiltovka s kovovou přezkou vzadu.|A six-panel cap with a metal back buckle.|c|C:sand,black,sage*
SAT-05|Kožené rukavice|Leather gloves|1590|nordal|leather|classic|festive|black|Podšívka z vlny, zapínání na patentku.|Wool lining and a snap closure.||
SAT-06|Pletená čelenka|Knitted headband|390|soukenka|wool|nordic|city|lilac|Širší čelenka, dvojitá pletenina.|A wide headband in double knit.|a|C:lilac,ecru,mustard
""",
    "sperky-a-hodinky": """
SPE-01|Stříbrné náušnice kroužky|Silver hoop earrings|890|pomnenka|silver|minimal|city|silver|Kroužky o průměru 20 mm, zapínání na klip.|20 mm hoops with a hinged clasp.|n|
SPE-02|Mosazný přívěsek|Brass pendant|690|pomnenka|brass|minimal|city|brass|Geometrický přívěsek na 45 cm dlouhém řetízku.|A geometric pendant on a 45 cm chain.||
SPE-03|Kožený náramek|Leather bracelet|590|nordal|leather|rustic|city|brown|Úzký náramek s mosaznou sponou, délka nastavitelná.|A narrow bracelet with a brass buckle, adjustable length.|c|
SPE-04|Stříbrný prsten|Silver ring|1190|pomnenka|silver|minimal|city|silver|Hladký prsten šířky 3 mm, velikost 52 až 60 na objednávku.|A smooth 3 mm band; sizes 52 to 60 made to order.||
SPE-05|Řetízek ze stříbra|Silver chain necklace|1290|pomnenka|silver|classic|festive|silver|Jemný řetízek 42 cm s karabinou.|A fine 42 cm chain with a lobster clasp.|a|
SPE-06|Náhrdelník s perlou|Pearl necklace|1490|pomnenka|pearl|classic|festive|white pearl|Jedna sladkovodní perla na stříbrném řetízku.|A single freshwater pearl on a silver chain.|t|
SPE-07|Hodinky s ručičkami|Minimalist wristwatch|3990|nordal|steel|minimal|city|steel and black|Ocelové pouzdro 36 mm, safírové sklo, kožený řemínek.|A 36 mm steel case, sapphire glass and a leather strap.||
""",
    "bytovy-textil": """
TEX-01|Lněný povlak na polštář|Linen cushion cover|490|studio-mlha|linen|nordic|living|sage|Povlak 45 × 45 cm se skrytým zipem.|A 45 × 45 cm cover with a hidden zip.|n|C:sage,sand,terracotta*
TEX-02|Vlněná deka|Wool throw|2490|studio-mlha|wool|nordic|living|oatmeal|Deka 130 × 180 cm, tkaná na tkalcovském stavu.|A 130 × 180 cm throw woven on a loom.|t|C:ecru,grey,mustard*
TEX-03|Bavlněný přehoz|Cotton bedspread|1790|studio-mlha|cotton|minimal|bedroom|white|Prošívaný přehoz 220 × 240 cm.|A quilted bedspread, 220 × 240 cm.||
TEX-04|Lněné povlečení|Linen bedding set|2190|studio-mlha|linen|minimal|bedroom|natural|Sada 140 × 200 cm a polštář 70 × 90 cm, pratelná na 60 °C.|A 140 × 200 cm duvet and 70 × 90 cm pillowcase, washable at 60 °C.|a|
TEX-05|Běhoun z juty|Jute runner|1990|studio-mlha|jute|rustic|any|natural|Běhoun 70 × 200 cm s protiskluzovou spodní stranou.|A 70 × 200 cm runner with a non-slip back.||
TEX-06|Froté ručník|Terry hand towel|490|studio-mlha|terry|minimal|bath|white|Ručník 50 × 100 cm, gramáž 500 g/m².|A 50 × 100 cm towel, 500 gsm.|c|C:ecru,sage,navy
TEX-07|Osuška|Bath towel|790|studio-mlha|terry|minimal|bath|grey|Osuška 70 × 140 cm, rychle schne.|A 70 × 140 cm bath towel that dries quickly.||
TEX-08|Koupelnový kobereček|Bath mat|690|studio-mlha|cotton|nordic|bath|cream|Kobereček 50 × 80 cm se silikonovým protiskluzem.|A 50 × 80 cm mat with a silicone grip.|a|
""",
    "svicny-a-vune": """
SVI-01|Sójová svíčka ve skle|Soy candle in glass|390|kamen-a-len|wax|minimal|any|cream|Doba hoření okolo 40 hodin, vůně fíkového listu.|About 40 hours burn time, fig leaf scent.|n|
SVI-02|Mosazný svícen|Brass candle holder|890|kamen-a-len|brass|classic|any|brass|Svícen na kónickou svíčku, výška 18 cm.|A holder for taper candles, 18 cm tall.||
SVI-03|Pokojový difuzér|Reed diffuser|590|kamen-a-len|glass|minimal|any|amber glass|Lahvička 150 ml s rákosovými tyčinkami, vůně cedru.|A 150 ml bottle with reed sticks, cedar scent.|c|
SVI-04|Vonné tyčinky|Incense sticks|290|kamen-a-len|paper|rustic|any|natural|Balení 30 tyčinek, vůně santalu.|A pack of 30 sticks, sandalwood scent.||
SVI-05|Keramický svícen|Ceramic candle holder|690|oliva-works|ceramic|nordic|any|off-white|Matná glazura, na čajovou svíčku.|Matte glaze, for tealights.||
SVI-06|Lucerna|Lantern|1290|oliva-works|metal|rustic|any|black|Kovová lucerna se skleněnými stěnami, výška 28 cm.|A metal lantern with glass panes, 28 cm tall.|a|
SVI-07|Kónické svíčky, 4 kusy|Taper candles, set of 4|350|kamen-a-len|wax|classic|any|ivory|Délka 25 cm, doba hoření okolo 8 hodin každá.|25 cm long, about 8 hours of burn time each.|t|
""",
    "keramika-a-vazy": """
KER-01|Váza z kameniny|Stoneware vase|890|oliva-works|stoneware|nordic|any|matte white|Matná glazura, výška 24 cm.|Matte glaze, 24 cm tall.|t|
KER-02|Skleněná váza|Glass vase|690|oliva-works|glass|minimal|any|clear|Čiré sklo, úzké hrdlo, výška 30 cm.|Clear glass with a narrow neck, 30 cm tall.||
KER-03|Květináč s podmiskou|Plant pot with saucer|490|oliva-works|ceramic|modern|any|terracotta|Průměr 16 cm, otvor pro odtok vody.|16 cm diameter with a drainage hole.|n|C:terracotta,sage,ecru
KER-04|Dekorační mísa|Decorative bowl|790|oliva-works|stoneware|rustic|any|speckled cream|Široká mísa o průměru 28 cm s ručně tvarovaným okrajem.|A wide 28 cm bowl with a hand-shaped rim.|c|
KER-05|Miska na klíče|Key dish|390|oliva-works|ceramic|minimal|any|sage|Malá miska 12 cm na drobnosti u dveří.|A small 12 cm dish for the hallway.||
KER-06|Ručně foukaná váza|Hand-blown vase|1190|oliva-works|glass|modern|any|smoked grey|Každý kus je mírně jiný, výška 26 cm.|Each piece differs slightly; 26 cm tall.||
KER-07|Podnos|Serving tray|990|bukova|oak|nordic|any|oak|Dubový podnos 40 × 28 cm s uchy.|An oak tray, 40 × 28 cm, with handles.|a|
""",
    "nadobi": """
NAD-01|Porcelánový talíř|Porcelain dinner plate|290|kamen-a-len|porcelain|minimal|daily|white|Průměr 27 cm, odolný proti škrábancům.|27 cm diameter, scratch resistant.|n|
NAD-02|Hrnek z kameniny|Stoneware mug|290|oliva-works|stoneware|rustic|daily|speckled|Objem 350 ml, ručně nanášená glazura.|350 ml, hand-applied glaze.||C:ecru,sage,terracotta*
NAD-03|Sada šálků, 4 kusy|Cup set, 4 pieces|790|kamen-a-len|porcelain|classic|festive|white|Čtyři šálky 200 ml s podšálky.|Four 200 ml cups with saucers.|t|
NAD-04|Servírovací mísa|Serving bowl|690|oliva-works|ceramic|nordic|serving|cream|Průměr 26 cm, vhodná na salát i těstoviny.|26 cm across; suited to salad or pasta.||
NAD-05|Sklenice, 6 kusů|Drinking glasses, set of 6|590|oliva-works|glass|minimal|daily|clear|Objem 300 ml, vhodné do myčky.|300 ml, dishwasher safe.|c|
NAD-06|Karafa na vodu|Water carafe|890|oliva-works|glass|classic|serving|clear|Objem 1 l se skleněnou zátkou.|1 l with a glass stopper.||
NAD-07|Džbán|Pitcher|790|oliva-works|stoneware|rustic|serving|speckled cream|Objem 1,2 l, pevné ucho.|1.2 l with a sturdy handle.|a|
NAD-08|Miska na müsli|Cereal bowl|250|kamen-a-len|porcelain|minimal|daily|white|Průměr 15 cm, objem 450 ml.|15 cm across, 450 ml.||
""",
    "kuchynske-pomucky": """
KUC-01|Prkénko z ořechu|Walnut cutting board|890|bukova|walnut|classic|daily|walnut|Prkénko 38 × 24 cm, tloušťka 22 mm.|A 38 × 24 cm board, 22 mm thick.|t|
KUC-02|Dřevěné vařečky, 3 kusy|Wooden spoons, set of 3|390|bukova|beech|rustic|daily|beech|Tři vařečky z bukového dřeva, olejované.|Three oiled beech spoons.||
KUC-03|Lněná zástěra|Linen apron|790|studio-mlha|linen|minimal|daily|natural|Nastavitelný popruh na krk a dvě velké kapsy.|Adjustable neck strap and two large pockets.|n|
KUC-04|Utěrky, 3 kusy|Tea towels, set of 3|390|studio-mlha|cotton|nordic|daily|white with grey stripe|Bavlněné utěrky 50 × 70 cm.|Cotton tea towels, 50 × 70 cm.|c|
KUC-05|Nůž na chleba|Bread knife|1490|bukova|steel|classic|daily|steel with wooden handle|Zoubkované ostří 22 cm a rukojeť z buku.|A 22 cm serrated blade and a beech handle.||
KUC-06|Mlýnek na pepř|Pepper mill|990|bukova|beech|modern|daily|beech|Keramický mechanismus, nastavitelná hrubost.|Ceramic mechanism with adjustable coarseness.|a|
KUC-07|Konvice na čaj|Tea kettle|1690|oliva-works|stoneware|nordic|daily|matte grey|Objem 1 l, s nerezovým sítkem.|1 l with a stainless-steel infuser.||
KUC-08|Korkové podtácky, 4 kusy|Cork coasters, set of 4|290|bukova|cork|minimal|daily|cork|Průměr 10 cm, tloušťka 5 mm.|10 cm across, 5 mm thick.||
""",
    "zapisniky-a-papir": """
ZAP-01|Zápisník A5 linkovaný|A5 ruled notebook|290|linka-a-tus|paper|minimal|office|cream|160 stran, papír 100 g/m², šitá vazba.|160 pages, 100 gsm paper, sewn binding.|n|
ZAP-02|Zápisník s plátěnou vazbou|Linen-bound notebook|390|linka-a-tus|cloth|classic|gift|sage|Tečkovaný papír, gumička a záložka.|Dotted paper, elastic band and ribbon marker.||C:sage,navy,terracotta*
ZAP-03|Diář 2027|Planner 2027|590|linka-a-tus|paper|minimal|office|navy|Týdenní přehled, rozměr A5, česky.|Weekly view, A5 size, in Czech.|t|
ZAP-04|Skicák|Sketchbook|350|linka-a-tus|paper|rustic|home|kraft|A4, 120 g/m², 80 listů.|A4, 120 gsm, 80 sheets.||
ZAP-05|Sada sešitů, 3 kusy|Notebook set of 3|390|linka-a-tus|paper|modern|office|cream, sage and navy|Tři sešity A6 v barevných obalech.|Three A6 notebooks in coloured covers.|c|
ZAP-06|Nástěnný kalendář 2027|Wall calendar 2027|390|linka-a-tus|paper|nordic|home|white|Měsíční přehled, formát A3, česky.|Monthly view, A3 format, in Czech.|a|
ZAP-07|Kovové záložky, 3 kusy|Metal bookmarks, set of 3|190|pomnenka|brass|minimal|gift|brass|Tři mosazné záložky s lakovaným povrchem.|Three coated brass bookmarks.||
""",
    "psaci-potreby": """
PSA-01|Plnicí pero|Fountain pen|1290|linka-a-tus|steel|classic|gift|matte black|Ocelový hrot, výměnné bombičky, v dárkové krabičce.|Steel nib, replaceable cartridges, gift boxed.|t|
PSA-02|Tužky, 6 kusů|Pencils, set of 6|190|linka-a-tus|beech|minimal|office|natural|Šest tužek tvrdosti HB, lakované dřevo.|Six HB pencils in varnished wood.||
PSA-03|Kovový stojan na tužky|Metal pen stand|490|linka-a-tus|metal|modern|office|matte black|Průměr 9 cm, výška 11 cm.|9 cm across, 11 cm tall.|c|
PSA-04|Kožená podložka na stůl|Leather desk mat|590|nordal|leather|classic|office|cognac|Podložka 40 × 30 cm s protiskluzovou spodní stranou.|A 40 × 30 cm mat with a non-slip back.||
PSA-05|Stolní lampa|Desk lamp|2490|linka-a-tus|metal|modern|office|matte white|Rameno nastavitelné ve dvou kloubech, LED, teplá bílá.|A two-joint adjustable arm, warm white LED.|n|
PSA-06|Organizér na stůl|Desk organiser|890|bukova|oak|nordic|home|oak|Tři přihrádky a držák na telefon.|Three compartments and a phone holder.|a|
PSA-07|Mosazné těžítko|Brass paperweight|590|pomnenka|brass|minimal|gift|brass|Hmotnost 320 g, spodní strana plstěná.|320 g with a felted base.||
""",
}


def h(*parts):
    return zlib.crc32("|".join(parts).encode())


def money(x):
    return f"{Decimal(x):.2f}"


def fix_brand(b):
    return "nordal" if b == "nordal" else b


def sizes(spec):
    order = ["XS", "S", "M", "L", "XL", "XXL"]
    a, b = spec.split("-")
    return order[order.index(a): order.index(b) + 1]


# Alignment of image style; the suffix itself lives in data/catalog/style.json
def build():
    depts, subs, products = [], [], []
    sub_dept = {}
    for ix, cs, en, tone, dcs, den, dprompt, children in DEPARTMENTS:
        depts.append({"indexName": ix, "parent": None, "tone": tone, "name": {"cs": cs, "en": en},
                      "description": {"cs": dcs, "en": den}, "imagePrompt": dprompt, "priority": len(depts) + 1})
        for i, (sx, scs, sen, sdcs, sden, sprompt) in enumerate(children, 1):
            subs.append({"indexName": sx, "parent": ix, "tone": tone, "name": {"cs": scs, "en": sen},
                         "description": {"cs": sdcs, "en": sden}, "imagePrompt": sprompt, "priority": i})
            sub_dept[sx] = ix

    color_image_budget = 8
    for sub, block in TABLE.items():
        dept = sub_dept[sub]
        p3cs, p3en, third = THIRD[dept]
        for line in block.strip().splitlines():
            (code, ncs, nen, price, brand, mat, style, tkey, colour, scs, sen, flags, var) = line.split("|")
            brand = fix_brand(brand)
            m = MAT[mat]
            flagset = {"new"} if "n" in flags else set()
            if "t" in flags:
                flagset.add("tip")
            pricing = {"price": money(price)}
            if "a" in flags:
                pricing["actionPrice"] = money(round(Decimal(price) * Decimal("0.8") / 10) * 10)
                pricing["validFrom"], pricing["validTo"] = VALID_FROM, VALID_TO
                flagset.add("action")
            if "c" in flags:
                pricing["commonPrice"] = money(round(Decimal(price) * Decimal("1.3") / 10) * 10 - 10)
                flagset.add("custom1")
            usecs, useen = USE_SENTENCE[dept]
            params = [
                {"name": {"cs": "Materiál", "en": "Material"}, "value": {"cs": m[0], "en": m[1]}},
                {"name": {"cs": "Styl", "en": "Style"}, "value": {"cs": STYLE[style][0], "en": STYLE[style][1]}},
                {"name": {"cs": p3cs, "en": p3en}, "value": {"cs": third[tkey][0], "en": third[tkey][1]}},
            ]
            li_cs = "".join(f"<li>{p['name']['cs']}: {p['value']['cs']}</li>" for p in params)
            li_en = "".join(f"<li>{p['name']['en']}: {p['value']['en']}</li>" for p in params)
            desc = {
                "cs": f"<p>{scs} {usecs}</p><ul>{li_cs}<li>Značka: {BRAND_NAME[brand]}</li></ul><p>Péče: {m[2]}</p>",
                "en": f"<p>{sen} {useen}</p><ul>{li_en}<li>Brand: {BRAND_NAME[brand]}</li></ul><p>Care: {m[3]}</p>",
            }
            var = VAR_OVERRIDE.get(code, var)
            colour = COLOR_OVERRIDE.get(code, colour)
            if var.startswith("C:"):
                colour = COLORS[var[2:].split(",")[0].rstrip("*")][1].lower()
            variants, color_images = [], False
            if var.startswith("S:"):
                for s in sizes(var[2:]):
                    r = h(code, s) % 100
                    stock = 0 if r < 14 else 2 + r % 13
                    variants.append({"code": f"{code}-{s}", "options": {"size": s}, "stock": stock})
            elif var.startswith("C:"):
                keys = var[2:].split(",")
                if keys[-1].endswith("*") and color_image_budget > 0:
                    color_images = True
                    color_image_budget -= 1
                keys = [k.rstrip("*") for k in keys]
                for k in keys:
                    r = h(code, k) % 100
                    stock = 0 if r < 14 else 3 + r % 12
                    variants.append({"code": f"{code}-{k.upper()}", "options": {
                        "color": {"cs": COLORS[k][0], "en": COLORS[k][1], "hex": COLORS[k][2], "key": k}}, "stock": stock})
            r = h(code, "stock") % 100
            stock = None if variants else (0 if r < 6 else 4 + r % 20)
            hero = f"{nen}, {colour}, made of {m[1]}"
            prompts = [{"role": "hero", "text": f"A single {hero}, front view"}]
            if color_images:
                for v in variants[1:]:
                    c = v["options"]["color"]
                    prompts.append({"role": "color", "color": c["key"],
                                    "text": f"A single {nen}, {c['en'].lower()} colour, made of {m[1]}, front view"})
            if h(code, "detail") % 100 < 60 or color_images:
                prompts.append({"role": "detail", "text": f"Close-up detail of the {m[1]} texture and construction of a {nen}, {colour}"})
            products.append({
                "code": code,
                "name": {"cs": ncs, "en": nen},
                "shortDescription": {"cs": scs, "en": sen},
                "description": desc,
                "defaultCategory": sub,
                "categories": [dept],
                "brand": brand,
                "pricing": pricing,
                "vat": "21",
                "flags": sorted(flagset),
                "parameters": params,
                "variants": variants,
                "colorImages": color_images,
                "stock": stock,
                "imagePrompts": prompts,
            })
    catalog = {
        "version": 1,
        "currency": "CZK",
        "validity": {"from": VALID_FROM, "to": VALID_TO},
        "flags": {"new": "Novinka", "tip": "Tip", "action": "Akce", "custom1": "Výprodej"},
        "brands": [{"id": b[0], "name": b[1], "description": {"cs": b[3], "en": b[4]}} for b in BRANDS],
        "categories": depts + subs,
        "products": products,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(catalog, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(products)} products, {len(depts)} departments, {len(subs)} subcategories")


if __name__ == "__main__":
    build()
