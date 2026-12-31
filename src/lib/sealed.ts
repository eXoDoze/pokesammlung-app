import type { HistDay, PriceRow } from "./data";
import { latestPrices, verlaufVerlaesslich } from "./data";
import { langsForRegion } from "./labels";
import { supabase } from "./supabase";

// Sealed-Produkte (Displays, Top-Trainer-Boxen, Booster …): eigener Katalog und eigene Einträge, getrennt von den Einzelkarten.
export type SealedArt = "booster" | "display" | "etb" | "tin" | "box" | "blister" | "deck" | "kit";
export const SEALED_ART: { value: SealedArt; label: string; icon: string }[] = [
  { value: "display", label: "Display", icon: "📦" }, { value: "etb", label: "Top-Trainer-Box", icon: "🎁" }, { value: "box", label: "Kollektion / Box", icon: "🗃️" }, { value: "tin", label: "Tin", icon: "🥫" },
  { value: "blister", label: "Blister", icon: "🎴" }, { value: "booster", label: "Booster", icon: "✉️" }, { value: "deck", label: "Deck", icon: "🃏" }, { value: "kit", label: "Trainer Kit", icon: "🎓" },
];
export const sealedArt = (a: string) => SEALED_ART.find((x) => x.value === a) ?? { value: a, label: a, icon: "📦" };

export type SealedTreffer = { product_id: number; name: string; art: string; image_url: string | null; set_id: string | null; set_name: string | null; region: string | null; logo_url: string | null; preis: number | null; ab: number | null; total: number };
export type SealedProdukt = { product_id: number; name: string; art: string; image_url: string | null; set_id: string | null; region: string | null; sets: { name_de: string | null; name_en: string | null; name_ja: string | null; region: string | null; logo_url: string | null; cover_url: string | null } | null };
export type SealedStatus = "owned" | "wishlist" | "sold";
export type SealedItem = {
  id: string; collection_id: string; product_id: number; status: SealedStatus; language: string; quantity: number; purchase_price: number | null; purchased_at: string | null; gifted: boolean;
  manual_value: number | null; notes: string | null; sold_price: number | null; closed_at: string | null; created_at: string; sealed_products: SealedProdukt;
};
export const SEALED_PRODUKT_SELECT = "product_id,name,art,image_url,set_id,region,sets(name_de,name_en,name_ja,region,logo_url,cover_url)";
const ITEM = `*, sealed_products(${SEALED_PRODUKT_SELECT})`;

export async function fetchSealed(collectionId: string, status: SealedStatus[] = ["owned"]): Promise<SealedItem[]> {
  const out: SealedItem[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("sealed_items").select(ITEM).eq("collection_id", collectionId).in("status", status).order("created_at", { ascending: false }).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as any));
    if (!data || data.length < 1000) return out;
  }
}

// Marktpreis: Ø 7 Tage; weicht er stark vom Ø 30 Tage ab (Ausreißer), gilt der Ø 30 Tage. Gleiche Regel wie ruhiger_preis() in der Datenbank.
export function sealedPreis(r: Pick<PriceRow, "avg7" | "avg30" | "trend" | "low"> | null | undefined): number | null {
  if (!r) return null;
  const a7 = Number(r.avg7) || 0, a30 = Number(r.avg30) || 0;
  if (a7 && a30 && (a7 > a30 * 2 || a7 < a30 / 2)) return a30;
  return a7 || a30 || Number(r.trend) || Number(r.low) || null;
}
// Sprachen, in denen es ein Produkt geben kann. Japanische Produkte gibt es bei Cardmarket auch auf Koreanisch; ist die Region unbekannt, stehen alle zur Wahl.
export const sealedSprachen = (region: string | null | undefined): string[] => (region ? langsForRegion(region) : ["de", "en", "ja", "ko", "zh-cn", "fr", "it", "es", "pt"]);
// Der Durchschnitt aus der Tagesdatei mischt alle Sprachen eines Produkts. Koreanische und chinesische Ware ist deutlich günstiger: dort wäre er falsch,
// außer das Produkt gibt es nur in dieser Sprache.
export const mischpreisPasst = (region: string | null | undefined, sprache: string) =>
  !["ko", "zh-cn", "zh-tw"].includes(sprache) || langsForRegion(region ?? "international").every((s) => s === sprache);
export type SprachPreis = { price: number; fetched_at: string; sample_size: number | null };
// Jüngster Preis je Produkt und Sprache (Schlüssel "Produkt|Sprache"), höchstens 45 Tage alt. null = Sprachpreise nicht verfügbar
export async function sprachPreise(ids: number[]): Promise<Map<string, SprachPreis> | null> {
  const map = new Map<string, SprachPreis>(), alle = [...new Set(ids)];
  for (let k = 0; k < alle.length; k += 50) {
    const { data, error } = await supabase.from("sealed_prices").select("product_id,language,price,fetched_at,sample_size").in("product_id", alle.slice(k, k + 50))
      .gte("fetched_at", new Date(Date.now() - 45 * 86400000).toISOString()).order("fetched_at", { ascending: false }).limit(1000);
    if (error) return null;
    for (const r of (data ?? []) as any[]) { const s = `${r.product_id}|${r.language}`; if (!map.has(s)) map.set(s, { price: Number(r.price), fetched_at: r.fetched_at, sample_size: r.sample_size }); }
  }
  return map;
}
// quelle: eigen = von Hand, sprache = günstigstes Angebot in genau dieser Sprache, misch = Durchschnitt über alle Sprachen (vorläufig)
export type SealedWert = { price: number; eigen: boolean; quelle: "eigen" | "sprache" | "misch"; at?: string } | null;
export async function sealedWerte(items: SealedItem[]): Promise<Map<string, SealedWert>> {
  const ids = items.map((i) => Number(i.product_id));
  const [px, sp] = items.length ? await Promise.all([latestPrices(ids), sprachPreise(ids)]) : [new Map<number, PriceRow>(), null];
  return new Map<string, SealedWert>(items.map((i): [string, SealedWert] => {
    if (i.manual_value != null) return [i.id, { price: Number(i.manual_value), eigen: true, quelle: "eigen" }];
    const s = sp?.get(`${i.product_id}|${i.language}`);
    if (s) return [i.id, { price: s.price, eigen: false, quelle: "sprache", at: s.fetched_at }];
    const p = mischpreisPasst(i.sealed_products?.region, i.language) ? sealedPreis(px.get(Number(i.product_id))) : null;
    return [i.id, p != null ? { price: p, eigen: false, quelle: "misch" } : null];
  }));
}
export function sealedSumme(items: SealedItem[], werte: Map<string, SealedWert>) {
  let n = 0, wert = 0, investiert = 0, wertMitKosten = 0, ohnePreis = 0;
  for (const i of items) {
    const w = werte.get(i.id), known = i.purchase_price != null || i.gifted;
    n += i.quantity;
    if (i.purchase_price != null && !i.gifted) investiert += Number(i.purchase_price) * i.quantity;
    if (!w) { ohnePreis++; continue; }
    wert += w.price * i.quantity;
    if (known) wertMitKosten += w.price * i.quantity;
  }
  return { n, wert, investiert, wertMitKosten, ohnePreis };
}

// Sealed-Bestand zum Verlauf der Startseite addieren: gleiche Rechnung wie bei den Karten (heutiger Wert, mit der Preisänderung zurückgerechnet)
export async function verlaufMitSealed(hist: HistDay[], items: SealedItem[], werte: Map<string, SealedWert>): Promise<HistDay[]> {
  if (!hist.length || !items.length) return hist;
  const ids = [...new Set(items.map((i) => Number(i.product_id)))], px = new Map<string, number | null>();
  for (let k = 0; k < ids.length; k += 60) {
    const { data } = await supabase.from("cardmarket_prices").select("cardmarket_product_id,snapshot_date,avg7,avg30,trend,low").in("cardmarket_product_id", ids.slice(k, k + 60)).eq("source", "cardmarket_file").gte("snapshot_date", hist[0].date).limit(1000);
    for (const r of (data ?? []) as any[]) px.set(`${r.cardmarket_product_id}|${r.snapshot_date}`, sealedPreis(r));
  }
  const out = hist.map((h) => ({ ...h }));
  for (const i of items) {
    const w = werte.get(i.id), jetzt = w ? w.price * i.quantity : 0;
    const reihe = out.map((h) => px.get(`${i.product_id}|${h.date}`) ?? null);
    const ok = !!w && !w.eigen && verlaufVerlaesslich(reihe, w.price), ende = reihe[reihe.length - 1];
    out.forEach((h, k) => {
      const v = ok ? jetzt * ((reihe[k] as number) / (ende as number)) : jetzt;
      h.value += v;
      if (w && (i.purchase_price != null || i.gifted)) h.profit += v - (i.gifted ? 0 : Number(i.purchase_price ?? 0)) * i.quantity;
    });
  }
  return out;
}

// Preis in einer Sprache live holen. Läuft dieselbe Abfrage schon (z. B. gerade über das ＋ gestartet), wird auf sie gewartet statt doppelt abzufragen.
const laufend = new Map<string, Promise<number | null>>();
export function sealedPreisHolen(pid: number, language: string): Promise<number | null> {
  const k = `${pid}|${language}`, da = laufend.get(k);
  if (da) return da;
  const f = (async () => {
    const { data, error } = await supabase.functions.invoke("live-sealed-price", { body: { product_id: pid, language } });
    if (error) throw new Error(error.message);
    if ((data as any)?.error) throw new Error((data as any).error);
    return (data as any)?.price ?? null;
  })().finally(() => laufend.delete(k));
  laufend.set(k, f);
  return f;
}

// "129,90" -> 129.9, leer -> null, ungültig -> NaN
export const zahlAusText = (s: string) => { const n = Number(s.trim().replace(",", ".")); return s.trim() === "" ? null : Number.isFinite(n) && n >= 0 ? n : NaN; };

export const sealedCmUrl = (pid: number, languageId?: number | null, nurDe?: boolean) =>
  `https://www.cardmarket.com/de/Pokemon/Products?idProduct=${pid}${languageId ? `&language=${languageId}` : ""}${nurDe ? "&sellerCountry=7" : ""}`;
export const ebayVerkauftUrl = (q: string) => `https://www.ebay.de/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`;
// Kleinanzeigen erlaubt kein automatisches Auslesen. Der Link öffnet die fertige Suche; dort lässt sie sich als Suchauftrag speichern.
export const kleinanzeigenUrl = (q: string) =>
  `https://www.kleinanzeigen.de/s-${encodeURIComponent(q.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))}/k0`;
