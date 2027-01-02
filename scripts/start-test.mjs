// Start-Test: öffnet die wichtigsten Seiten der App in einem echten Browser und meldet Abstürze, BEVOR ein Update auf die Handys geht.
// Läuft komplett mit erfundenen Daten; Anfragen an Supabase werden abgefangen, es geht nichts ins Internet und an echten Sammlungen wird nichts geändert.
// Benutzung: npx expo export --platform web --output-dir web-test && node scripts/start-test.mjs web-test
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright";

const DIR = process.argv[2] || "web-test";
const TYP = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".ttf": "font/ttf" };
const server = createServer((req, res) => {
  let p = join(DIR, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!existsSync(p) || statSync(p).isDirectory()) p = join(DIR, "index.html");
  res.setHeader("Content-Type", TYP[extname(p)] ?? "application/octet-stream"); res.end(readFileSync(p));
}).listen(0);
await new Promise((r) => server.once("listening", r));
const BASIS = `http://localhost:${server.address().port}`;

// ---------- erfundene Daten
const tag = (n) => new Date(Date.now() - n * 86400000).toISOString();
const SET = { id: "test1", name_en: "Test Set", name_de: "Test-Set", name_ja: null, name_ko: null, name_zh: null, region: "international", cardmarket_expansion_id: 77, series: "Testserie", serie: "Testserie", release_date: "2026-01-01", card_count: 3, total: 3, logo_url: null, symbol_url: null };
const VARIANTEN = (k, n) => [
  { id: `${k}:holo`, card_id: k, finish: "holo", subtype: null, stamps: [], cardmarket_product_id: 1000 + n, cm_version: null, version_name: null, asia_product: false },
  { id: `${k}:pb`, card_id: k, finish: "reverse_holo", subtype: "Pokéball Reverse", stamps: [], cardmarket_product_id: 2000 + n, cm_version: 1, version_name: null, asia_product: false },
];
const KARTEN = ["Testikus", "Probella", "Musterion"].map((name, i) => ({
  id: `test1-${i + 1}`, set_id: "test1", number: String(i + 1), name_en: `${name} EN`, name_de: name, name_ja: null, name_ko: null, name_zh: null, level: null, rarity: "Rare", category: "Pokemon", dex_ids: [i + 1],
  image_url: null, bild_ersatz: null, cardmarket_url: null, artist: "Test", finishes: ["holo"], sets: SET, card_variants: VARIANTEN(`test1-${i + 1}`, i + 1), created_at: tag(60),
}));
const eintrag = (i, extra) => ({
  id: `item-${i + 1}`, collection_id: "sammlung-1", card_id: KARTEN[i].id, variant_id: `${KARTEN[i].id}:holo`, language: "de", finish: "holo", is_first_edition: false, is_shadowless: false, stamp: null, condition: "NM", is_graded: false,
  grading_company: null, grade: null, quantity: 1, purchase_price: 5, purchased_at: null, notes: null, manual_value: null, prefer_manual: false, self_pulled: false, gifted: false, zum_verkauf: false, verkaufspreis_geplant: null,
  status: "owned", closed_at: null, sold_price: null, closed_note: null, created_at: tag(40), updated_at: tag(1), cards: KARTEN[i], ...extra,
});
const ITEMS = [
  eintrag(0, {}),
  eintrag(1, { variant_id: "test1-2:pb", finish: "reverse_holo", zum_verkauf: true, verkaufspreis_geplant: 20, purchase_price: null }),
  eintrag(2, { status: "sold", sold_price: 9, closed_at: "2026-12-01" }),
  { ...eintrag(0, { status: "wishlist", purchase_price: null, wunsch_sprachen: ["de", "en"], wunsch_versionen: [{ variant_id: "test1-1:holo", finish: "holo", is_first_edition: false }, { variant_id: "test1-1:pb", finish: "reverse_holo", is_first_edition: false }] }), id: "item-4" },
];
const PREISE = [1, 2, 3].flatMap((n) => [1000 + n, 2000 + n].flatMap((pid) => Array.from({ length: 32 }, (_, d) => ({
  cardmarket_product_id: pid, snapshot_date: tag(31 - d).slice(0, 10), source: "cardmarket_file", trend: 10 + d / 10, avg7: 10 + d / 10, avg30: 10, low: 8, trend_foil: 12 + d / 10, low_foil: 9, avg1: 10, avg: 10 }))));
const ZUSTAND = ITEMS.flatMap((i, k) => ["all", "DE"].map((s, n) => ({
  id: k * 2 + n + 1, card_id: i.card_id, product_id: (i.finish === "holo" ? 1000 : 2000) + k + 1, source: "cardmarket", language: "de", finish: i.finish, is_first_edition: false, stamp: null, condition: "NM", is_graded: false, grading_company: null, grade: null,
  price: 12.5, price_kind: "lowest", sample_size: 8, seller_scope: s, price_condition: "NM", regel: 2, fetched_at: tag(0) }))).concat({ id: 99, card_id: "test1-1", product_id: 1001, source: "cardmarket", language: "en", finish: "holo", is_first_edition: false, stamp: null, condition: "NM", is_graded: false, grading_company: null, grade: null, price: 9.75, price_kind: "lowest", sample_size: 5, seller_scope: "all", price_condition: "NM", regel: 2, fetched_at: tag(0) });
const mover = (kind, i, pct) => ({ kind, collection_item_id: `item-${i + 1}`, card_id: KARTEN[i].id, name_en: KARTEN[i].name_en, image_url: null, condition: "NM", is_graded: false, grading_company: null, grade: null, price_then: 10, price_now: 12, change_abs: 2, change_pct: pct, then_at: tag(7), now_at: tag(0), aus_verlauf: true, variant_label: null, price_trend: 12, rarity: "Rare", cardmarket_product_id: 1001 + i });
const BINDER = { id: "binder-1", collection_id: "sammlung-1", name: "Testbinder", pages: 10, rows: 3, cols: 3, created_at: tag(30), color: null, sort: 0 };
const MELDUNG = (n, extra) => ({ id: `meldung-${n}`, erstellt_am: tag(n), user_id: "nutzer-1", card_id: `test1-${n}`, variant_id: null, item_id: null, art: "Preis falsch", text: `Testmeldung ${n}`, status: "offen", antwort: null, bearbeitet_am: null, verlauf: [], ...extra });
const SEALED = (n, art, name, extra) => ({ product_id: 5000 + n, name, art, image_url: null, set_id: "test1", region: "international", expansion_id: 77, sets: SET, ...extra });
const SEALED_PRODUKTE = [SEALED(1, "display", "Test Set Booster Box"), SEALED(2, "etb", "Test Set Elite Trainer Box"), SEALED(3, "tin", "Testikus Tin", { set_id: null, sets: null, region: null, expansion_id: null })];
const SEALED_ITEM = (n, k, extra) => ({ id: `sealed-${n}`, collection_id: "sammlung-1", product_id: 5000 + k, status: "owned", language: "de", quantity: 1, purchase_price: 100, purchased_at: null, gifted: false, manual_value: null, notes: null, sold_price: null, closed_at: null, created_at: tag(5), sealed_products: SEALED_PRODUKTE[k - 1], ...extra });
const SEALED_PREISE = [1, 2, 3].flatMap((n) => Array.from({ length: 32 }, (_, d) => ({ cardmarket_product_id: 5000 + n, snapshot_date: tag(31 - d).slice(0, 10), source: "cardmarket_file", trend: 150, avg7: n === 3 ? 900 : 149.5, avg30: n === 3 ? 30 : 150, low: 120, avg1: 150, avg: 150, trend_foil: null, low_foil: null })));
const SPRACHPREISE = [{ product_id: 5001, language: "de", price: 140, sample_size: 12, fetched_at: tag(1) }, { product_id: 5001, language: "en", price: 210, sample_size: 9, fetched_at: tag(1) }];
const GLOCKE = (n, art, extra) => ({ id: `bn-${n}`, user_id: "nutzer-1", schluessel: `k${n}`, art, titel: `Testfund ${n}`, text: "Testangebot", urteil: "gut", preis: 50, versand: 5, vergleich: 80, vergleich_quelle: "Ø-Preis", max_gebot: null, auktion: false, gebote: null, endet_am: null, hinweise: [], bild_url: null, url: "https://example.com", card_id: "test1-1", item_id: null, sealed_id: null, product_id: 1001, gelesen_am: null, geprueft_am: tag(0), created_at: tag(0), ...extra });
const TABELLEN = {
  sealed_prices: SPRACHPREISE, sealed_products: SEALED_PRODUKTE, sealed_items: [SEALED_ITEM(1, 1, {}), SEALED_ITEM(2, 2, { status: "wishlist", purchase_price: null }), SEALED_ITEM(3, 3, { status: "sold", sold_price: 45, closed_at: "2026-12-01" })],
  benachrichtigungen: [GLOCKE(1, "ebay_wunsch", { auktion: true, gebote: 3, endet_am: tag(-0.1), max_gebot: 67, urteil: "schnaeppchen", hinweise: ["Gebot kann noch steigen"] }), GLOCKE(2, "ebay_schnaeppchen", { hinweise: ["Auffällig billig: Fotos genau prüfen, Fälschung möglich"] }), GLOCKE(3, "guenstiges_angebot", { text: "Ein Angebot ist deutlich günstiger als das nächste.\nZur Einordnung: Ø aller Verkäufe in 30 Tagen, alle Zustände: 80,00 €", versand: null, url: null, item_id: "item-1", zustand: "NM", angebote: 5, vergleich_quelle: "nächstes Angebot", collection_items: { condition: "NM", language: "de", finish: "holo", is_first_edition: false, variant_id: "test1-1:h", cards: { set_id: "test1", cardmarket_url: null, card_variants: [{ id: "test1-1:h", finish: "holo", subtype: null, stamps: [], cardmarket_product_id: 1001, cm_version: null, version_name: null }, { id: "test1-1:r", finish: "reverse_holo", subtype: null, stamps: [], cardmarket_product_id: 1001, cm_version: null, version_name: null }] } } }), GLOCKE(4, "ebay_wunsch", { titel: "Beendete Auktion", auktion: true, endet_am: tag(1) })],
  benachrichtigung_einstellungen: [],
  schnaeppchen_auswertungen: [{ id: 1, user_id: "nutzer-1", am: tag(1), feedback: 3, zusammenfassung: "Testauswertung: mindestens 20 % gespart." }],
  fehlermeldungen: [MELDUNG(1, {}), MELDUNG(2, { status: "erledigt", antwort: "Testantwort: Preis korrigiert.", bearbeitet_am: tag(1) }), MELDUNG(3, { user_id: "nutzer-2", text: "Fremde Meldung", status: "rueckfrage", antwort: "Welche Version meinst du?", bearbeitet_am: tag(1), verlauf: [{ von: "claude", text: "Erste Rückfrage", am: tag(2) }, { von: "nutzer", text: "Erste Antwort", am: tag(2) }] }),
    MELDUNG(4, { card_id: "test1-1", status: "abgelehnt", antwort: "Der Preis stimmt.", bearbeitet_am: tag(3) })],
  collections: [{ id: "sammlung-1", name: "Testsammlung", owner: "nutzer-1", created_at: tag(90) }, { id: "sammlung-2", name: "Zweite", owner: "nutzer-1", created_at: tag(80) }],
  collection_items: ITEMS, cards: KARTEN, sets: [SET], card_variants: KARTEN.flatMap((k) => k.card_variants), cardmarket_prices: [...PREISE, ...SEALED_PREISE], condition_prices: ZUSTAND, binders: [BINDER],
  binder_slots: [{ id: "slot-1", binder_id: "binder-1", page: 0, slot: 0, item_id: "item-1", item: ITEMS[0] }],
};
const RPC = { card_versions: [{ id: "ja:test-9", number: "009", name_en: "Testikus EN", name_de: "Testikus", name_ja: null, name_ko: null, name_zh: null, rarity: null, image_url: null, set_id: "ja:test", set_name: "Testset Japan", region: "japan", match: "metakarte" }], search_sealed: SEALED_PRODUKTE.map((p) => ({ ...p, set_name: "Test-Set", logo_url: null, preis: 149.5, ab: 120, total: 3 })), collection_movers: [mover("gewinner", 0, 20), mover("verlierer", 1, -10)], market_movers: [mover("gewinner", 1, 30), mover("verlierer", 2, -15)] };

function antwort(url, req) {
  const name = url.pathname.split("/").pop();
  if (url.pathname.includes("/rpc/")) return RPC[name] ?? [];
  if (req.method() !== "GET" && req.method() !== "HEAD") return [];
  let zeilen = TABELLEN[name] ?? [];
  for (const [feld, wert] of url.searchParams) { // einfache Filter wie in PostgREST: eq, in, is
    if (["select", "order", "limit", "offset", "or", "and"].includes(feld) || feld.includes(".")) continue;
    if (wert.startsWith("eq.")) zeilen = zeilen.filter((z) => !(feld in z) || String(z[feld]) === wert.slice(3));
    else if (wert.startsWith("in.(")) { const w = wert.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, "")); zeilen = zeilen.filter((z) => !(feld in z) || w.includes(String(z[feld]))); }
    else if (wert.startsWith("gte.")) zeilen = zeilen.filter((z) => !(feld in z) || String(z[feld]) >= wert.slice(4));
    else if (wert === "is.null") zeilen = zeilen.filter((z) => z[feld] == null);
  }
  const ab = Number(url.searchParams.get("offset") ?? 0), max = Number(url.searchParams.get("limit") ?? 1000);
  return zeilen.slice(ab, ab + max);
}

// ---------- Seiten: Adresse und Texte, die nach dem Laden zu sehen sein müssen
const SEITEN = [
  ["Startseite", "/", ["Testsammlung", "Top-Mover", "Investiert", "Zum Verkauf: 1 Karte", "Sealed: 1 Produkt, 140,00"]],
  ["Sammlung", "/sammlung", ["Sealed", "1 Produkt · 140,00"]],
  ["Sets", "/sets", []],
  ["Suche (Auswahl)", "/suche", ["Was suchst du?", "Karten", "Sealed"]],
  ["Karten suchen", "/karten-suche", []],
  ["Mehr", "/mehr", ["Meldungen ansehen"]],
  ["Fehlermeldungen", "/meldungen", ["Rückfrage", "Erste Antwort", "Antwort senden", "Kein Fehler gefunden", "Testikus", "Noch keine Antwort", "Testantwort: Preis korrigiert."]],
  ["Bestand", "/bestand", ["Testikus", "Probella"]],
  ["Bestand: Zum Verkauf", "/bestand?filter=verkauf", ["Probella", "Geplanter Erlös"]],
  ["Bestand: Verkauft", "/bestand?view=closed", ["Musterion"]],
  ["Sammlungseintrag (Holo)", "/item/item-1", ["Testikus", "Aktueller Wert", "Eintrag bearbeiten"]],
  ["Sammlungseintrag (zum Verkauf)", "/item/item-2", ["Probella", "Geplanter Verkaufspreis"]],
  ["Sammlungseintrag (verkauft)", "/item/item-3", ["Musterion", "Zurück in den Bestand"]],
  ["Kartenseite", "/card/test1-1", ["Testikus", "In die Sammlung"]],
  ["Set-Seite", "/set/test1", ["Testikus", "Sealed (2)"]],
  ["Karte hinzufügen", "/karte-hinzufuegen?id=test1-1", ["Hinzufügen"]],
  ["Investiert", "/investiert", ["Testikus", "Test Set Booster Box"]],
  ["Wunsch bearbeiten", "/item/item-4?bearbeiten=1", ["Wunsch ändern", "mindestens", "Versionen (mehrere möglich)", "Sprachen (mehrere möglich)", "Englisch: 9,75", "Deutsch: 12,50", "Auch auf Japanisch suchen?", "Testset Japan", "Wunsch speichern", "Gekauft? In die Sammlung"]],
  ["Wunschliste", "/wunschliste", ["Test Set Elite Trainer Box", "Testikus", "DE/EN", "9,75"]],
  ["Benachrichtigungen", "/benachrichtigungen", ["Testfund 1", "Schnäppchen", "Lohnt sich bis höchstens", "Testfund 3", "Near Mint", "Nächstes Angebot: 80,00", "Bearbeiten", "Einstellungen", "Feedback geben", "Das bewirkt dein Feedback"], async (page, fehler) => { await page.getByText("Das bewirkt dein Feedback").click(); await page.getByText("Testauswertung").waitFor({ timeout: 5000 }).catch(() => fehler.push("Auswertung fehlt")); }],
  ["Sealed suchen", "/sealed-suche", ["Test Set Booster Box", "3 Produkte", "Japanisch", "Koreanisch"]],
  ["Sealed-Produkt (Englisch vorgewählt)", "/sealed/5001?lang=en", ["Günstigstes Angebot auf Englisch", "210,00"]],
  ["Sealed hinzufügen", "/sealed-hinzufuegen?id=5001&lang=en", ["Test Set Booster Box", "Kaufpreis pro Stück", "Hinzufügen"]],
  ["Sealed bearbeiten", "/sealed-hinzufuegen?id=5001&item=sealed-1", ["Speichern", "Eintrag löschen"]],
  ["Sealed-Bestand", "/sealed-bestand", ["Test Set Booster Box", "140,00", "+40,00", "ab, DE"]],
  ["Sealed-Produkt", "/sealed/5001", ["Günstigstes Angebot auf Deutsch", "140,00", "In deiner Sammlung", "Bearbeiten", "Weiteres hinzufügen", "Eintrag löschen"]],
  ["Sealed-Produkt (Wunschliste)", "/sealed/5002", ["Gekauft? In die Sammlung", "Auf der Wunschliste"]],
  ["Sealed-Produkt (Ausreißerpreis)", "/sealed/5003", ["30,00", "Verkauft für 45,00"]],
  ["Mastersets", "/mastersets", []],
  ["Kartentyp", "/tag/ex", ["Testikus", "Filter", "Nur fehlende"]],
  ["Binder-Platz füllen", "/binder-karte-waehlen?binderId=binder-1&page=0&slot=1", ["Filter", "Sortierung"]],
  ...[["Bestand", "/bestand", "Probella", "Testikus", "Reverse Holo (1)"], ["Set", "/set/test1", "Probella", "Testikus", "Englisch"], ["Wunschliste", "/wunschliste", "Testikus", "Elite Trainer", "Englisch (1)"]].map(([n, pfad, da, weg, filter]) =>
    // dieselbe Filterleiste in allen Ansichten: öffnen, auswählen, als Liste und Raster anzeigen, zurücksetzen
    [`Filter: ${n}`, pfad, ["Filter"], async (page, fehler) => {
      await page.getByLabel("Filter öffnen").click();
      for (const g of ["Sprache", "Ausführung", "Zustand", "Seltenheit", "Set"]) if (!(await page.getByText(g, { exact: true }).count())) fehler.push(`Filtergruppe fehlt: ${g}`);
      await page.waitForTimeout(500);
      if (process.env.ALLE_BILDER) await page.screenshot({ path: join(process.env.ALLE_BILDER, `Filter-offen-${n}.png`) });
      if (n === "Set") { await page.getByText("Deutsch (2)").click(); await page.getByText("2 anzeigen").click(); weg = "Musterion"; }
      else { await page.getByText(filter).last().click(); await page.getByText("1 anzeigen").click(); }
      for (const l of ["Als Raster anzeigen", "Als Liste anzeigen"]) {
        await page.getByLabel(l).click(); await page.waitForTimeout(500);
        if (!(await page.getByText(da).count())) fehler.push(`${l}: ${da} fehlt`);
        if (await page.getByText(weg).count()) fehler.push(`${l}: ${weg} sollte ausgefiltert sein`);
        if (process.env.ALLE_BILDER) await page.screenshot({ path: join(process.env.ALLE_BILDER, `${l}-${n}.png`) });
      }
    }]),
  ["Binder", "/binder-liste", ["Testbinder"]],
];
const FEHLERTEXT = "Hier ist etwas schiefgelaufen";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const NUTZER = { id: "nutzer-1", aud: "authenticated", role: "authenticated", email: "test@example.com", app_metadata: {}, user_metadata: {}, created_at: tag(100) };
const ENDE = Math.floor(Date.now() / 1000) + 86400;
const SITZUNG = { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: NUTZER.id, exp: ENDE, role: "authenticated" })}.test`, refresh_token: "test", token_type: "bearer", expires_in: 86400, expires_at: ENDE, user: NUTZER };

const browser = await chromium.launch(process.env.CHROME_PFAD ? { executablePath: process.env.CHROME_PFAD, args: ["--no-sandbox"] } : { channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, locale: "de-DE", timezoneId: "Europe/Berlin" });
await ctx.addInitScript(([k, s]) => localStorage.setItem(k, s), ["sb-ntaeotyjtrlrlsnxwtop-auth-token", JSON.stringify(SITZUNG)]);
await ctx.route((u) => u.origin !== BASIS, async (route) => {
  const req = route.request(), url = new URL(req.url());
  const kopf = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
  if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: kopf });
  if (url.pathname.startsWith("/auth/")) return route.fulfill({ status: 200, headers: kopf, json: NUTZER });
  if (!url.pathname.startsWith("/rest/")) return route.abort();
  const z = antwort(url, req), eins = (req.headers().accept ?? "").includes("vnd.pgrst.object");
  if (eins && !z.length) return route.fulfill({ status: 406, headers: kopf, json: { code: "PGRST116", message: "0 rows" } });
  return route.fulfill({ status: 200, headers: { ...kopf, "content-range": `0-${Math.max(z.length - 1, 0)}/${z.length}` }, json: eins ? z[0] : z });
});

let kaputt = 0;
for (const [name, pfad, texte, schritte] of SEITEN) {
  const page = await ctx.newPage(), fehler = [];
  page.on("pageerror", (e) => fehler.push(`Absturz: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text())) fehler.push(`Konsole: ${m.text().slice(0, 300)}`); });
  await page.goto(BASIS + pfad);
  for (const t of texte) await page.getByText(t).first().waitFor({ state: "attached", timeout: 15000 }).catch(() => fehler.push(`Text fehlt: "${t}"`));
  await page.waitForTimeout(1500);
  if (schritte) await schritte(page, fehler).catch((e) => fehler.push(`Bedienung: ${e.message.slice(0, 300)}`));
  const inhalt = (await page.locator("body").innerText()).trim();
  if (inhalt.includes(FEHLERTEXT)) fehler.push("Fehlerseite wird angezeigt");
  if (inhalt.length < 20) fehler.push("Seite ist leer");
  if (new URL(page.url()).pathname === "/login") fehler.push("Unerwartet auf der Anmeldeseite");
  console.log(`${fehler.length ? "✖" : "✔"} ${name} (${pfad})`);
  for (const f of [...new Set(fehler)]) console.log(`    ${f}`);
  if (process.env.ALLE_BILDER) await page.screenshot({ path: join(process.env.ALLE_BILDER, `${name.replace(/[^\wäöüß]+/gi, "-")}.png`) });
  if (fehler.length) { kaputt++; if (process.env.BILDER) await page.screenshot({ path: join(process.env.BILDER, `${name.replace(/[^\wäöüß]+/gi, "-")}.png`) }); }
  await page.close();
}
await browser.close(); server.close();
console.log(kaputt ? `\n${kaputt} von ${SEITEN.length} Seiten fehlerhaft – Update wird nicht veröffentlicht.` : `\nAlle ${SEITEN.length} Seiten in Ordnung.`);
process.exit(kaputt ? 1 : 0);
