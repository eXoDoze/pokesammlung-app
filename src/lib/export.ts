import { Item, Variant, fetchItems, pickVariant, valuesForItems } from "./data";
import { LANGUAGES, FINISH_LABEL, cardName, cardmarketUrl, cmLanguage, conditionLabel, ebaySoldUrl, setTitle, variantLabel } from "./labels";

// Eine Zeile = ein Sammlungseintrag (Menge steht in der Spalte "Menge"). Semikolon-getrennt und mit
// deutschem Dezimalkomma, damit Excel/LibreOffice in Deutschland die Datei direkt richtig öffnen.
const COLS = [
  "Name", "Name (Englisch)", "Name (Original)", "Set", "Set-Kennung", "Kartennummer", "Sprache", "Sprach-Code",
  "Cardmarket-Sprach-ID", "Zustand", "Zustand (Cardmarket)", "Version", "Finish", "Foil (Ja/Nein)", "1st Edition", "Shadowless", "Stempel",
  "Bewertet (Graded)", "Grading-Firma", "Note", "Menge", "Marktwert pro Stück (€)", "Wertquelle", "Eigener Wert (€)",
  "Einkaufspreis pro Stück (€)", "Kaufdatum", "Selbst gezogen", "Geschenkt", "Zum Verkauf", "Geplanter Verkaufspreis pro Stück (€)", "Status", "Verkaufspreis (€)", "Notiz",
  "Cardmarket-Produkt-ID", "Cardmarket-Link", "eBay-Link (verkaufte Artikel)", "Bild-URL", "Eintrags-ID",
];

const num = (v: number | null | undefined) => (v == null || !isFinite(Number(v)) ? "" : Number(v).toFixed(2).replace(".", ","));
const esc = (v: unknown) => {
  const s = v == null ? "" : String(v).replace(/\r?\n/g, " ");
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const KIND: Record<string, string> = { zustand: "Cardmarket günstigstes Angebot (Zustand)", markt: "Cardmarket Ø 7 Tage", ab: "Cardmarket ab-Preis", eigen: "eigener Wert" };

export async function buildCollectionCsv(collectionId: string, statuses: string[], nurVerkauf = false): Promise<{ csv: string; rows: number }> {
  const items: Item[] = (await fetchItems(collectionId, statuses)).filter((i) => !nurVerkauf || i.zum_verkauf);
  const vals = await valuesForItems(items);
  const lines = [COLS.join(";")];
  for (const i of items) {
    const c = i.cards;
    const v: Variant | undefined = pickVariant(i, c.card_variants ?? []);
    const lang = LANGUAGES.find((l) => l.code === i.language);
    const val = vals.get(i.id);
    const pid = v?.cardmarket_product_id ?? null;
    const cmUrl = c.cardmarket_url ?? cardmarketUrl({ productId: pid, languageCode: cmLanguage(c.set_id, i.language), condition: i.condition, reverse: i.finish === "reverse_holo", firstEd: i.is_first_edition });
    const setName = setTitle(c.sets, c.set_id);
    lines.push([
      cardName(c), c.name_en ?? "", c.name_ja ?? c.name_zh ?? c.name_ko ?? "", setName, c.set_id, c.number, i.status === "wishlist" && i.wunsch_sprachen?.length ? i.wunsch_sprachen.map((s) => LANGUAGES.find((l) => l.code === s)?.label ?? s).join("/") : lang?.label ?? i.language, i.language,
      lang?.cmId ?? "", i.is_graded ? "" : conditionLabel(i.condition), i.is_graded ? "" : i.condition, v ? variantLabel(v) : "", FINISH_LABEL[i.finish] ?? i.finish,
      i.finish === "non_holo" ? "Nein" : "Ja", i.is_first_edition ? "Ja" : "Nein", i.is_shadowless ? "Ja" : "Nein", i.stamp ?? "",
      i.is_graded ? "Ja" : "Nein", i.grading_company ?? "", i.grade ?? "", i.quantity, num(val?.price), val ? (KIND[val.kind] ?? val.kind) + (val.scope === "TCGplayer" ? " (TCGplayer)" : "") : "", num(i.manual_value),
      num(i.purchase_price), i.purchased_at ?? "", i.self_pulled ? "Ja" : "", i.gifted ? "Ja" : "", i.zum_verkauf ? "Ja" : "", i.zum_verkauf ? num(i.verkaufspreis_geplant) : "", i.status ?? "", num(i.sold_price), i.notes ?? "",
      pid ?? "", cmUrl ?? "", ebaySoldUrl(c.name_en ?? cardName(c), c.number, setName), c.image_url ?? "", i.id,
    ].map(esc).join(";"));
  }
  return { csv: "\uFEFF" + lines.join("\r\n"), rows: items.length };
}
