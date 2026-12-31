import type { HistDay, PriceRow } from "./data";
import { latestPrices, verlaufVerlaesslich } from "./data";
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
export type SealedStatus = "owned" | "wishlist" | "sold" | "opened";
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
export type SealedWert = { price: number; eigen: boolean } | null;
export async function sealedWerte(items: SealedItem[]): Promise<Map<string, SealedWert>> {
  const px = items.length ? await latestPrices(items.map((i) => Number(i.product_id))) : new Map<number, PriceRow>();
  return new Map<string, SealedWert>(items.map((i): [string, SealedWert] => {
    if (i.manual_value != null) return [i.id, { price: Number(i.manual_value), eigen: true }];
    const p = sealedPreis(px.get(Number(i.product_id)));
    return [i.id, p != null ? { price: p, eigen: false } : null];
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

export const sealedCmUrl = (pid: number, languageId?: number | null, nurDe?: boolean) =>
  `https://www.cardmarket.com/de/Pokemon/Products?idProduct=${pid}${languageId ? `&language=${languageId}` : ""}${nurDe ? "&sellerCountry=7" : ""}`;
export const ebayVerkauftUrl = (q: string) => `https://www.ebay.de/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`;
// Kleinanzeigen erlaubt kein automatisches Auslesen. Der Link öffnet die fertige Suche; dort lässt sie sich als Suchauftrag speichern.
export const kleinanzeigenUrl = (q: string) =>
  `https://www.kleinanzeigen.de/s-${encodeURIComponent(q.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))}/k0`;
