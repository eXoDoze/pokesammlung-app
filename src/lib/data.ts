import { ausBesseremZustand, isFirstEd, isShadowless } from "./labels";
import { supabase } from "./supabase";

export type Variant = {
  id: string; finish: string; subtype: string | null; stamps: string[] | null;
  cardmarket_product_id: number | null;
  cm_version?: number | null; // Versionsnummer des Cardmarket-Produkts (V.1, V.2 …)
  version_name?: string | null; // von Hand eingetragener echter Versionsname (z. B. "Prerelease"); ersetzt "Version n"
  asia_product?: boolean | null; // true = Cardmarket-Produkt gehört zu einer asiatischen Erweiterung (nur diese Sprache)
};
export type WunschVersion = { variant_id: string | null; finish: string; is_first_edition: boolean };
export type Item = {
  id: string; collection_id: string; card_id: string; variant_id: string | null;
  wunsch_sprachen?: string[] | null; // nur Wunschliste: alle akzeptierten Sprachen (leer = nur language)
  wunsch_versionen?: WunschVersion[] | null; // nur Wunschliste: alle akzeptierten Versionen (leer = nur variant_id)
  language: string; finish: string; is_first_edition: boolean; is_shadowless: boolean;
  stamp: string | null; condition: string; is_graded: boolean; grading_company: string | null;
  grade: number | null; quantity: number; purchase_price: number | null;
  purchased_at: string | null; notes: string | null; manual_value: number | null; prefer_manual?: boolean; self_pulled?: boolean; gifted?: boolean;
  zum_verkauf?: boolean; // liegt nur zum Verkauf bereit, zählt weiter zum Bestand
  verkaufspreis_geplant?: number | null; // geplanter Verkaufspreis pro Stück (z. B. Cardmarket-Angebot)
  created_at?: string; status?: string; closed_at?: string | null; sold_price?: number | null; closed_note?: string | null;
  cards: {
    id: string; name_en: string | null; name_de: string | null; name_ja: string | null; name_ko?: string | null; name_zh?: string | null;
    number: string; rarity?: string | null; image_url: string | null; set_id: string; cardmarket_url?: string | null;
    sets: { name_en: string | null; name_de: string | null; name_ja: string | null; name_ko?: string | null; name_zh?: string | null; region?: string | null } | null;
    card_variants: Variant[];
  };
};
export type PriceRow = {
  cardmarket_product_id: number; snapshot_date: string; trend: number | null; avg: number | null;
  low: number | null; avg7: number | null; avg30: number | null;
  trend_foil: number | null; avg_foil: number | null; low_foil: number | null;
};
export type CondPrice = {
  card_id: string; product_id?: number | null; language: string; finish: string; is_first_edition: boolean; stamp: string | null;
  condition: string; is_graded: boolean; grading_company: string | null; grade: number | null;
  price: number; seller_scope: string; fetched_at: string;
  price_condition?: string | null; // Zustand, aus dem der Preis wirklich stammt (besser = Obergrenze, schlechter = Ersatz)
  regel?: number; // 1 = alte Preisregel, 2 = günstigstes Angebot im eigenen oder besseren Zustand
};

// Tagespreis aus TCGplayer (in Euro) für Karten ohne Cardmarket-Produkt
export type TcgPrice = { card_id: string; snapshot_date: string; market_eur: number | null; low_eur: number | null };

export const ITEM_SELECT =
  "*, cards(id,name_en,name_de,name_ja,name_ko,name_zh,number,rarity,image_url,bild_ersatz,set_id,cardmarket_url, sets(name_en,name_de,name_ja,name_ko,name_zh,region), card_variants(id,finish,subtype,stamps,cardmarket_product_id,cm_version,version_name,asia_product))";

export async function fetchItems(collectionId: string, statuses: string[] = ["owned"]): Promise<Item[]> {
  const out: Item[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("collection_items").select(ITEM_SELECT)
      .eq("collection_id", collectionId).in("status", statuses).order("created_at", { ascending: false })
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as any));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// Jüngster Cardmarket-Preis je Produkt (Hauptquelle: Cardmarket-Preisdatei)
export async function latestPrices(productIds: number[]): Promise<Map<number, PriceRow>> {
  const map = new Map<number, PriceRow>();
  const since = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  for (const ids of chunk([...new Set(productIds)], 150)) {
    const { data } = await supabase.from("cardmarket_prices").select("*")
      .in("cardmarket_product_id", ids).eq("source", "cardmarket_file").gte("snapshot_date", since);
    for (const r of (data ?? []) as PriceRow[]) {
      const cur = map.get(Number(r.cardmarket_product_id));
      if (!cur || cur.snapshot_date < r.snapshot_date) map.set(Number(r.cardmarket_product_id), r);
    }
  }
  return map;
}

export async function latestCondPrices(cardIds: string[]): Promise<CondPrice[]> {
  const out: CondPrice[] = [];
  for (const ids of chunk([...new Set(cardIds)], 100)) {
    const { data } = await supabase.from("condition_prices").select("*")
      .in("card_id", ids).eq("source", "cardmarket").eq("price_kind", "lowest")
      .order("fetched_at", { ascending: false }).limit(1000);
    out.push(...((data ?? []) as CondPrice[]));
  }
  return out;
}

// Jüngster TCGplayer-Preis je Karte (nur Karten aus TCGplayer-Sets, die kein Cardmarket-Produkt haben)
export async function latestTcgPrices(cardIds: string[]): Promise<Map<string, TcgPrice>> {
  const map = new Map<string, TcgPrice>();
  const ids = [...new Set(cardIds.filter((id) => id.startsWith("tcgp:")))];
  const since = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
  for (const part of chunk(ids, 100)) {
    const { data } = await supabase.from("tcgplayer_prices").select("card_id,snapshot_date,market_eur,low_eur")
      .in("card_id", part).gte("snapshot_date", since);
    for (const r of (data ?? []) as TcgPrice[]) {
      const cur = map.get(r.card_id);
      if (!cur || cur.snapshot_date < r.snapshot_date) map.set(r.card_id, r);
    }
  }
  return map;
}

// Welche Cardmarket-Variante gehört zu einem Sammlungseintrag?
export function pickVariant(item: Pick<Item, "variant_id" | "finish" | "is_first_edition" | "is_shadowless">, variants: Variant[]) {
  if (item.variant_id) { const v = variants.find((x) => x.id === item.variant_id); if (v) return v; }
  const same = variants.filter((v) => v.finish === item.finish);
  return (
    same.find((v) => isFirstEd(v.subtype, v.stamps) === item.is_first_edition && isShadowless(v.subtype) === item.is_shadowless) ??
    same[0] ?? variants[0]
  );
}

export type Value = { price: number; kind: "zustand" | "ab" | "markt" | "eigen"; scope?: string; priceCondition?: string | null; at?: string | null; lang?: string; version?: WunschVersion } | null; // lang/version: bei Wünschen mit mehreren Sprachen oder Versionen die günstigste

// Alle Sprachen, in denen eine Wunschkarte gesucht wird
export const wunschVersionen = (i: Pick<Item, "variant_id" | "finish" | "is_first_edition" | "wunsch_versionen">): WunschVersion[] =>
  i.wunsch_versionen?.length ? i.wunsch_versionen : [{ variant_id: i.variant_id, finish: i.finish, is_first_edition: i.is_first_edition }];
// Alles, wonach bei einem Wunsch gesucht wird: jede Version in jeder Sprache als eigener Eintrag
export const wunschSuchen = (i: Item): Item[] => wunschVersionen(i).flatMap((w) => wunschSprachen(i).map((language) => ({ ...i, ...w, language, wunsch_sprachen: null, wunsch_versionen: null })));
export const wunschSprachen = (i: Pick<Item, "language" | "wunsch_sprachen">) => (i.wunsch_sprachen?.length ? i.wunsch_sprachen : [i.language]);

// Zustandspreis aus den Zustandsabfragen (jüngster Eintrag).
//   "alle" = günstigstes Angebot aller Verkäufer (Herkunftsländer gemischt)
//   "DE"   = günstigstes Angebot nur von Verkäufern aus Deutschland
export function findCond(item: Item, cond: CondPrice[], scope: "alle" | "DE"): CondPrice | undefined {
  // Zustandspreise gelten je Cardmarket-Produkt (Version); Preise ohne Produktangabe sind nicht eindeutig zuzuordnen und zählen nicht
  const pid = pickVariant(item, item.cards?.card_variants ?? [])?.cardmarket_product_id;
  return cond.find((p) =>
    // Alte Preise aus einem besseren Zustand waren reine Ersatzpreise und meist viel zu hoch: nicht mehr verwenden
    !((p.regel ?? 1) < 2 && ausBesseremZustand(p.condition, p.price_condition)) &&
    (!pid || (p.product_id != null && Number(p.product_id) === Number(pid))) &&
    (scope === "DE" ? p.seller_scope === "DE" : p.seller_scope !== "DE") &&
    p.card_id === item.card_id && p.condition === (item.is_graded ? "MT" : item.condition) &&
    p.finish === item.finish && p.is_first_edition === item.is_first_edition &&
    (p.stamp ?? null) === (item.stamp ?? null) && p.is_graded === item.is_graded &&
    (p.grading_company ?? null) === (item.grading_company ?? null) &&
    (p.grade ?? null) === (item.grade ?? null) && (p.language === "any" || p.language === item.language));
}

const ASIAN_LANGS = ["ja", "ko", "zh-cn", "zh-tw"];
export const isAsianLang = (code: string | null | undefined) => ASIAN_LANGS.includes(String(code ?? ""));
// Cardmarkets Preisdatei gilt je Produkt über alle Sprachen. Sie passt nur, wenn Karte und Produkt zusammenpassen:
// asiatische Karte + asiatisches Produkt, oder nicht-asiatische Karte + internationales Produkt.
// Hängt z. B. eine japanische Karte am internationalen Produkt, wäre der Preis ungenau -> keinen Preis anzeigen.
export const priceGuideFits = (lang: string | null | undefined, v: Pick<Variant, "asia_product"> | null | undefined) =>
  isAsianLang(lang) === !!v?.asia_product;

// Wert je Stück (Sammlungswert):
//  1. eigener Wert (immer Vorrang)
//  2. günstigstes Angebot im eigenen Zustand, alle Verkäufer ("zustand")
//  3. Cardmarket-Durchschnitt Ø 7 Tage laut Preisdatei ("markt") – nur wenn Karte und Produkt
//     zur selben Sprachgruppe gehören (sonst kein Preis, damit nichts Ungenaues angezeigt wird)
//  4. (entfällt: Trend/Ab-Preis dienen nur als Ersatz, wenn kein Durchschnitt da ist)
//  5. Karten aus TCGplayer-Sets ohne Cardmarket-Produkt: TCGplayer-Marktpreis in Euro ("markt", scope "TCGplayer")
export function valueOf(item: Item, prices: Map<number, PriceRow>, cond: CondPrice[], tcg?: Map<string, TcgPrice>): Value {
  if (item.manual_value != null) return { price: Number(item.manual_value), kind: "eigen" };
  if (item.status === "wishlist" && wunschSuchen(item).length > 1) {
    // Mehrere Sprachen oder Versionen: günstigste zählt; echte Angebote im Wunschzustand gehen vor Ersatzpreisen und Durchschnitten
    const rang = (v: NonNullable<Value>) => (v.kind !== "zustand" ? 2 : v.priceCondition && !ausBesseremZustand(item.condition, v.priceCondition) ? 1 : 0);
    const l = wunschSuchen(item).map((x) => { const v = valueOf(x, prices, cond, tcg); return v && { ...v, lang: x.language, version: { variant_id: x.variant_id, finish: x.finish, is_first_edition: x.is_first_edition } }; }).filter((v) => !!v) as NonNullable<Value>[];
    return l.sort((a, b) => rang(a) - rang(b) || a.price - b.price)[0] ?? null;
  }
  const c = findCond(item, cond, "alle");
  // priceCondition: gesetzt, wenn der Preis aus einem anderen Zustand stammt (besser = Obergrenze, schlechter = Ersatzpreis)
  if (c) return { price: Number(c.price), kind: "zustand", scope: "alle", at: c.fetched_at ?? null, priceCondition: c.price_condition && c.price_condition !== c.condition ? c.price_condition : null };
  // Graded-Karten haben nur Zustandspreise
  // 1st Edition: Cardmarkets Preisliste gilt für das ganze Produkt (alle Auflagen) -> hier keinen Ersatzpreis anzeigen
  if (!item.is_graded && !item.is_first_edition) {
    const v = pickVariant(item, item.cards.card_variants ?? []);
    const row = v?.cardmarket_product_id && priceGuideFits(item.language, v) ? prices.get(Number(v.cardmarket_product_id)) : undefined;
    if (row) {
      const rev = item.finish === "reverse_holo";
      // Cardmarket-Durchschnitt (Ø 7 Tage), nicht der Ab-Preis: der ist meist eine schlechte Karte in fremder Sprache
      const avg = rev ? (row.trend_foil ?? row.low_foil) : (row.avg7 ?? row.trend ?? row.low);
      if (avg != null) return { price: Number(avg), kind: "markt" };
    }
    const t = tcg?.get(item.card_id);
    if (t?.market_eur != null) return { price: Number(t.market_eur), kind: "markt", scope: "TCGplayer" };
  }
  return null;
}

// Verknüpfung japanischer Karten mit dem englischen Cardmarket-Produkt (nur für Links)
export async function jaLinkProduct(cardId: string): Promise<number | null> {
  if (!cardId.startsWith("ja:")) return null;
  const { data } = await supabase.from("ja_card_links").select("cardmarket_product_id").eq("card_id", cardId).maybeSingle();
  return data ? Number(data.cardmarket_product_id) : null;
}

export async function valuesForItems(items: Item[]) {
  const productIds = items.flatMap((i) => (i.cards.card_variants ?? []).map((v) => v.cardmarket_product_id)).filter(Boolean) as number[];
  const cardIds = items.map((i) => i.card_id);
  const [prices, cond, tcg] = await Promise.all([latestPrices(productIds), latestCondPrices(cardIds), latestTcgPrices(cardIds)]);
  return new Map(items.map((i) => [i.id, valueOf(i, prices, cond, tcg)] as const));
}

// Darf die prozentuale Änderung dieser Cardmarket-Preise auf den Kartenwert übertragen werden?
// Cardmarket liefert bei selten verkauften Karten Ausreißer (z. B. Trend 3,00 € -> 0,02 €); als Faktor würde daraus ein Fantasiewert.
// Deshalb nur, wenn die Preise untereinander höchstens Faktor 3 auseinanderliegen und grob zum Kartenwert passen (Faktor 5).
export function verlaufVerlaesslich(preise: (number | null)[], kartenwert: number): preise is number[] {
  if (!preise.length || !(kartenwert > 0) || preise.some((x) => x == null || !(x > 0))) return false;
  const min = Math.min(...(preise as number[])), max = Math.max(...(preise as number[]));
  return max / min <= 3 && min >= kartenwert / 5 && max <= kartenwert * 5;
}

// Verlauf der letzten Tage für die HEUTIGE Sammlung: an jedem Tag zählen dieselben Karten, neu eingetragene Karten erzeugen also keinen Sprung.
// Ausgangspunkt ist der heutige Wert je Karte (wie auf der Kartenseite), zurückgerechnet mit der prozentualen Änderung des Cardmarket-Preises (Ø 7 Tage).
// Karten ohne verlässlichen Preis an allen gezeigten Tagen (siehe verlaufVerlaesslich), bewertete Karten und von Hand gesetzte Werte zählen durchgehend mit dem heutigen Wert.
// Dadurch entspricht der letzte Tag genau Sammlungswert und Gewinn/Verlust der Startseite.
export type HistDay = { date: string; value: number; profit: number };
export async function collectionHistory(items: Item[], vals: Map<string, Value>, days = 14, last = 7): Promise<HistDay[]> {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const pidOf = new Map<string, number>();
  for (const i of items) {
    if (i.is_graded || vals.get(i.id)?.kind === "eigen") continue;
    const v = pickVariant(i, i.cards.card_variants ?? []);
    if (v?.cardmarket_product_id && priceGuideFits(i.language, v)) pidOf.set(i.id, Number(v.cardmarket_product_id));
  }
  const px = new Map<number, Map<string, { n: number | null; f: number | null }>>();
  const dates = new Set<string>();
  for (const part of chunk([...new Set(pidOf.values())], 100)) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("cardmarket_prices").select("cardmarket_product_id,snapshot_date,trend,trend_foil,low,low_foil,avg7")
        .in("cardmarket_product_id", part).eq("source", "cardmarket_file").gte("snapshot_date", since)
        .order("snapshot_date").order("cardmarket_product_id").range(from, from + 999);
      if (error) throw new Error(error.message);
      for (const r of (data ?? []) as any[]) {
        const pid = Number(r.cardmarket_product_id);
        const m = px.get(pid) ?? new Map(); px.set(pid, m);
        const n = r.avg7 ?? r.trend ?? r.low, f = r.trend_foil ?? r.low_foil;
        m.set(r.snapshot_date, { n: n == null ? null : Number(n), f: f == null ? null : Number(f) });
        dates.add(r.snapshot_date);
      }
      if (!data || data.length < 1000) break;
    }
  }
  const shown = [...dates].sort().slice(-last);
  const out: HistDay[] = shown.map((date) => ({ date, value: 0, profit: 0 }));
  for (const i of items) {
    const v = vals.get(i.id);
    const now = v ? v.price * i.quantity : 0;
    const m = px.get(pidOf.get(i.id) ?? -1);
    const row = shown.map((d) => { const x = m?.get(d); return x ? (i.finish === "reverse_holo" ? x.f : x.n) : null; });
    const end = row[row.length - 1];
    const ok = v != null && verlaufVerlaesslich(row, v.price);
    // Gleiche Regel wie die Kachel "Gewinn/Verlust": Wert der Karten mit bekannten Kosten minus eingetragene Kaufpreise
    const known = i.purchase_price != null || i.self_pulled || i.gifted;
    const cost = (i.purchase_price ?? 0) * i.quantity;
    out.forEach((o, k) => {
      const w = ok ? now * ((row[k] as number) / (end as number)) : now;
      o.value += w;
      if (known) o.profit += w - cost;
    });
  }
  return out;
}

// Preis je Eintrag vor `days` Tagen und zuletzt (Cardmarket-Tagespreise, gleiche Preisregel wie collectionHistory); nur Nicht-Graded mit Cardmarket-Produkt
export async function itemPriceChange(items: Item[], days: number): Promise<Map<string, { then: number; now: number }>> {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const byProduct = new Map<number, Item[]>();
  for (const i of items) {
    if (i.is_graded) continue;
    const v = pickVariant(i, i.cards.card_variants ?? []);
    if (!v?.cardmarket_product_id || !priceGuideFits(i.language, v)) continue;
    const pid = Number(v.cardmarket_product_id);
    if (!byProduct.has(pid)) byProduct.set(pid, []);
    byProduct.get(pid)!.push(i);
  }
  // je Produkt: erster Tag ab `since` (Vergleichswert) und letzter Tag (aktuell)
  const first = new Map<string, { date: string; r: any }>(), last = new Map<string, { date: string; r: any }>();
  for (const ids of chunk([...byProduct.keys()], 100)) {
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase.from("cardmarket_prices").select("cardmarket_product_id,snapshot_date,trend,trend_foil,low,low_foil,avg7")
        .in("cardmarket_product_id", ids).eq("source", "cardmarket_file").gte("snapshot_date", since)
        .order("snapshot_date").order("cardmarket_product_id").range(from, from + 999);
      for (const r of (data ?? []) as any[]) {
        const k = String(r.cardmarket_product_id);
        if (!first.has(k)) first.set(k, { date: r.snapshot_date, r });
        last.set(k, { date: r.snapshot_date, r });
      }
      if (!data || data.length < 1000) break;
    }
  }
  const out = new Map<string, { then: number; now: number }>();
  for (const [pid, list] of byProduct) {
    const a = first.get(String(pid)), b = last.get(String(pid));
    // Vergleichstag muss wirklich ca. `days` Tage zurückliegen (sonst Preis erst seit Kurzem vorhanden)
    if (!a || !b || a.date === b.date || a.date > new Date(Date.now() - (days - 2) * 86400000).toISOString().slice(0, 10)) continue;
    for (const i of list) {
      const foil = i.finish === "reverse_holo";
      const pr = (r: any) => (foil ? (r.trend_foil ?? r.low_foil) : (r.avg7 ?? r.trend ?? r.low));
      const pt = pr(a.r), pn = pr(b.r);
      if (pt == null || pn == null) continue;
      out.set(i.id, { then: Number(pt) * i.quantity, now: Number(pn) * i.quantity });
    }
  }
  return out;
}
