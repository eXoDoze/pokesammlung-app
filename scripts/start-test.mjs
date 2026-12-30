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
const SET = { id: "test1", name_en: "Test Set", name_de: "Test-Set", name_ja: null, name_ko: null, name_zh: null, region: "international", series: "Testserie", serie: "Testserie", release_date: "2026-01-01", card_count: 3, total: 3, logo_url: null, symbol_url: null };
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
];
const PREISE = [1, 2, 3].flatMap((n) => [1000 + n, 2000 + n].flatMap((pid) => Array.from({ length: 32 }, (_, d) => ({
  cardmarket_product_id: pid, snapshot_date: tag(31 - d).slice(0, 10), source: "cardmarket_file", trend: 10 + d / 10, avg7: 10 + d / 10, avg30: 10, low: 8, trend_foil: 12 + d / 10, low_foil: 9, avg1: 10, avg: 10 }))));
const ZUSTAND = ITEMS.flatMap((i, k) => ["all", "DE"].map((s, n) => ({
  id: k * 2 + n + 1, card_id: i.card_id, product_id: (i.finish === "holo" ? 1000 : 2000) + k + 1, source: "cardmarket", language: "de", finish: i.finish, is_first_edition: false, stamp: null, condition: "NM", is_graded: false, grading_company: null, grade: null,
  price: 12.5, price_kind: "lowest", sample_size: 8, seller_scope: s, price_condition: "NM", regel: 2, fetched_at: tag(0) })));
const mover = (kind, i, pct) => ({ kind, collection_item_id: `item-${i + 1}`, card_id: KARTEN[i].id, name_en: KARTEN[i].name_en, image_url: null, condition: "NM", is_graded: false, grading_company: null, grade: null, price_then: 10, price_now: 12, change_abs: 2, change_pct: pct, then_at: tag(7), now_at: tag(0), aus_verlauf: true, variant_label: null, price_trend: 12, rarity: "Rare", cardmarket_product_id: 1001 + i });
const BINDER = { id: "binder-1", collection_id: "sammlung-1", name: "Testbinder", pages: 10, rows: 3, cols: 3, created_at: tag(30), color: null, sort: 0 };
const MELDUNG = (n, extra) => ({ id: `meldung-${n}`, erstellt_am: tag(n), user_id: "nutzer-1", card_id: `test1-${n}`, variant_id: null, item_id: null, art: "Preis falsch", text: `Testmeldung ${n}`, status: "offen", antwort: null, bearbeitet_am: null, verlauf: [], ...extra });
const TABELLEN = {
  fehlermeldungen: [MELDUNG(1, {}), MELDUNG(2, { status: "erledigt", antwort: "Testantwort: Preis korrigiert.", bearbeitet_am: tag(1) }), MELDUNG(3, { user_id: "nutzer-2", text: "Fremde Meldung", status: "rueckfrage", antwort: "Welche Version meinst du?", bearbeitet_am: tag(1), verlauf: [{ von: "claude", text: "Erste Rückfrage", am: tag(2) }, { von: "nutzer", text: "Erste Antwort", am: tag(2) }] }),
    MELDUNG(4, { card_id: "test1-1", status: "abgelehnt", antwort: "Der Preis stimmt.", bearbeitet_am: tag(3) })],
  collections: [{ id: "sammlung-1", name: "Testsammlung", owner: "nutzer-1", created_at: tag(90) }, { id: "sammlung-2", name: "Zweite", owner: "nutzer-1", created_at: tag(80) }],
  collection_items: ITEMS, cards: KARTEN, sets: [SET], card_variants: KARTEN.flatMap((k) => k.card_variants), cardmarket_prices: PREISE, condition_prices: ZUSTAND, binders: [BINDER],
  binder_slots: [{ id: "slot-1", binder_id: "binder-1", page: 0, slot: 0, item_id: "item-1", item: ITEMS[0] }],
};
const RPC = { collection_movers: [mover("gewinner", 0, 20), mover("verlierer", 1, -10)], market_movers: [mover("gewinner", 1, 30), mover("verlierer", 2, -15)] };

function antwort(url, req) {
  const name = url.pathname.split("/").pop();
  if (url.pathname.includes("/rpc/")) return RPC[name] ?? [];
  if (req.method() !== "GET" && req.method() !== "HEAD") return [];
  let zeilen = TABELLEN[name] ?? [];
  for (const [feld, wert] of url.searchParams) { // einfache Filter wie in PostgREST: eq, in, is
    if (["select", "order", "limit", "offset", "or", "and"].includes(feld) || feld.includes(".")) continue;
    if (wert.startsWith("eq.")) zeilen = zeilen.filter((z) => !(feld in z) || String(z[feld]) === wert.slice(3));
    else if (wert.startsWith("in.(")) { const w = wert.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, "")); zeilen = zeilen.filter((z) => !(feld in z) || w.includes(String(z[feld]))); }
    else if (wert === "is.null") zeilen = zeilen.filter((z) => z[feld] == null);
  }
  const ab = Number(url.searchParams.get("offset") ?? 0), max = Number(url.searchParams.get("limit") ?? 1000);
  return zeilen.slice(ab, ab + max);
}

// ---------- Seiten: Adresse und Texte, die nach dem Laden zu sehen sein müssen
const SEITEN = [
  ["Startseite", "/", ["Testsammlung", "Top-Mover", "Investiert", "Zum Verkauf: 1 Karte"]],
  ["Sammlung", "/sammlung", []],
  ["Sets", "/sets", []],
  ["Suche", "/suche", []],
  ["Mehr", "/mehr", ["Meldungen ansehen"]],
  ["Fehlermeldungen", "/meldungen", ["Rückfrage", "Erste Antwort", "Antwort senden", "Kein Fehler gefunden", "Testikus", "Noch keine Antwort", "Testantwort: Preis korrigiert."]],
  ["Bestand", "/bestand", ["Testikus", "Probella"]],
  ["Bestand: Zum Verkauf", "/bestand?filter=verkauf", ["Probella", "Geplanter Erlös"]],
  ["Bestand: Verkauft", "/bestand?view=closed", ["Musterion"]],
  ["Sammlungseintrag (Holo)", "/item/item-1", ["Testikus", "Aktueller Wert", "Eintrag bearbeiten"]],
  ["Sammlungseintrag (zum Verkauf)", "/item/item-2", ["Probella", "Geplanter Verkaufspreis"]],
  ["Sammlungseintrag (verkauft)", "/item/item-3", ["Musterion", "Zurück in den Bestand"]],
  ["Kartenseite", "/card/test1-1", ["Testikus", "In die Sammlung"]],
  ["Set-Seite", "/set/test1", ["Testikus"]],
  ["Karte hinzufügen", "/karte-hinzufuegen?id=test1-1", ["Hinzufügen"]],
  ["Investiert", "/investiert", ["Testikus"]],
  ["Wunschliste", "/wunschliste", []],
  ["Mastersets", "/mastersets", []],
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
for (const [name, pfad, texte] of SEITEN) {
  const page = await ctx.newPage(), fehler = [];
  page.on("pageerror", (e) => fehler.push(`Absturz: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text())) fehler.push(`Konsole: ${m.text().slice(0, 300)}`); });
  await page.goto(BASIS + pfad);
  for (const t of texte) await page.getByText(t).first().waitFor({ state: "attached", timeout: 15000 }).catch(() => fehler.push(`Text fehlt: "${t}"`));
  await page.waitForTimeout(1500);
  const inhalt = (await page.locator("body").innerText()).trim();
  if (inhalt.includes(FEHLERTEXT)) fehler.push("Fehlerseite wird angezeigt");
  if (inhalt.length < 20) fehler.push("Seite ist leer");
  if (new URL(page.url()).pathname === "/login") fehler.push("Unerwartet auf der Anmeldeseite");
  console.log(`${fehler.length ? "✖" : "✔"} ${name} (${pfad})`);
  for (const f of [...new Set(fehler)]) console.log(`    ${f}`);
  if (fehler.length) { kaputt++; if (process.env.BILDER) await page.screenshot({ path: join(process.env.BILDER, `${name.replace(/[^\wäöüß]+/gi, "-")}.png`) }); }
  await page.close();
}
await browser.close(); server.close();
console.log(kaputt ? `\n${kaputt} von ${SEITEN.length} Seiten fehlerhaft – Update wird nicht veröffentlicht.` : `\nAlle ${SEITEN.length} Seiten in Ordnung.`);
process.exit(kaputt ? 1 : 0);
