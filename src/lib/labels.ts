export const CONDITIONS = [
  { code: "MT", label: "Mint", cm: 1 },
  { code: "NM", label: "Near Mint", cm: 2 },
  { code: "EX", label: "Excellent", cm: 3 },
  { code: "GD", label: "Good", cm: 4 },
  { code: "LP", label: "Light Played", cm: 5 },
  { code: "PL", label: "Played", cm: 6 },
  { code: "PO", label: "Poor", cm: 7 },
] as const;
export const conditionLabel = (c: string) => CONDITIONS.find((x) => x.code === c)?.label ?? c;
const zustandRang = (c: string) => CONDITIONS.findIndex((x) => x.code === c);
// true, wenn der Preis aus einem besseren Zustand stammt als gewünscht (z. B. Excellent statt Good)
export const ausBesseremZustand = (requested: string, used: string | null | undefined) =>
  !!used && zustandRang(used) >= 0 && zustandRang(used) < zustandRang(requested);
// Hinweis, wenn der Preis nicht aus dem gewünschten Zustand stammt
export const ersatzHinweis = (requested: string, used: string) =>
  ausBesseremZustand(requested, used)
    ? `Obergrenze: Es gibt ein günstigeres Angebot in besserem Zustand (${conditionLabel(used)}). ${conditionLabel(requested)} ist deshalb höchstens so viel wert.`
    : `Preis des schlechteren Zustands ${conditionLabel(used)} (Median der Angebote), weil der Preis für ${conditionLabel(requested)} nicht gefunden werden konnte oder nicht existiert.`;

export const FINISH_LABEL: Record<string, string> = {
  non_holo: "Non-Holo", holo: "Holo", reverse_holo: "Reverse Holo",
};
export const LANGUAGES = [
  { code: "de", label: "Deutsch", cmId: 3 }, { code: "en", label: "Englisch", cmId: 1 },
  { code: "ja", label: "Japanisch", cmId: 7 }, { code: "fr", label: "Französisch", cmId: 2 },
  { code: "it", label: "Italienisch", cmId: 5 }, { code: "es", label: "Spanisch", cmId: 4 },
  { code: "ko", label: "Koreanisch", cmId: 10 }, { code: "zh-cn", label: "Chinesisch (vereinfacht)", cmId: 6 },
  { code: "zh-tw", label: "Chinesisch (traditionell)", cmId: 11 }, { code: "pt", label: "Portugiesisch", cmId: 8 },
];
// Welche Sprachen es zu einer Karte gibt, hängt vom Set ab (wie bei Cardmarket: eigenes Produkt je Version):
//   international = Europa (de, en, fr, es, it, pt) | japan = Japanisch + Koreanisch | korea = Koreanisch | china = Chinesisch (vereinfacht)
// Traditionelles Chinesisch (Taiwan), Indonesisch und Thailändisch sammeln wir nicht.
export const REGION_LANGS: Record<string, string[]> = {
  international: ["de", "en", "fr", "es", "it", "pt"], japan: ["ja", "ko"], korea: ["ko"], china: ["zh-cn"], taiwan: ["zh-tw"],
};
export const langsForRegion = (region?: string | null) => REGION_LANGS[region ?? "international"] ?? REGION_LANGS.international;
export const REGION_TITLE: Record<string, string> = {
  international: "Europäisch (Deutsch, Englisch, Französisch, Spanisch, Italienisch, Portugiesisch)",
  japan: "Japanisch (Japanisch, Koreanisch)", korea: "Koreanisch", china: "Chinesisch (vereinfacht)", taiwan: "Taiwan (Chinesisch traditionell)",
};
// Grading-Firmen: die großen zuerst, danach weitere (Stand der Recherche), "Andere" = freie Eingabe
export const GRADERS = [
  "PSA", "BGS", "CGC", "SGC", "TAG", "ACE", "ARS", "PCA", "BCCG", "BVG", "PGS", "GMA", "KSA", "MNT", "MGC",
  "ISA", "Aura", "FCG", "DSG", "RCG", "HGA", "GRAAD", "Cardmarket Grading", "Andere",
];

export const eur = (v: number | null | undefined) =>
  v == null ? "–" : v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
export const pct = (v: number | null | undefined) =>
  v == null ? "–" : `${v > 0 ? "+" : ""}${v.toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`;

// Anzeige-Name ohne Zusätze: " - 088/SM-P", "[Attacke | Variante]", "(Delta Species)", "(#18)" … Gespeichert (und durchsuchbar) bleibt der volle Name.
export const bereinigeName = (n: string | null | undefined) => {
  let x = String(n ?? "");
  for (let i = 0; i < 4; i++) {
    const y = x.replace(/\s*\[[^\]]*\]\s*$/, "").replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+-\s+[A-Za-z0-9]+\/[A-Za-z0-9-]+\s*$/, "").trim();
    if (y === x) break; x = y;
  }
  return x || String(n ?? "").trim();
};
export const cardName = (c: { name_de?: string | null; name_en?: string | null; name_ja?: string | null; name_ko?: string | null; name_zh?: string | null }) =>
  bereinigeName(c.name_de || c.name_en || c.name_ja || c.name_zh || c.name_ko) || "?";

// Variante aus Bezeichnung (subtype / stamps) ableiten
export const isFirstEd = (subtype?: string | null, stamps?: string[] | null) => /first|1st/i.test(subtype ?? "") || (stamps ?? []).some((s) => /first|1st/i.test(s));
export const isShadowless = (subtype?: string | null) => /shadowless/i.test(subtype ?? "");

// Standard-Druckvarianten (mit Holo/Non-Holo kombiniert) – alles andere (Metal Card, Oversized, Fullart …) ist eine eigene Variante
const STD_SUBTYPE = /^(first|1st|shadowless|unlimited)/i;
const stdName = (st: string) => /first|1st/i.test(st) ? "1st Edition" : /shadowless/i.test(st) ? "Shadowless" : "Unlimited";

export function variantLabel(v: { finish: string; subtype?: string | null; stamps?: string[] | null }) {
  const fin = FINISH_LABEL[v.finish] ?? v.finish;
  const st = (v.subtype ?? "").trim();
  // Sondervariante: nur ihre Bezeichnung (z. B. "Metal Card", "Oversized", "Prerelease Promo")
  if (st && !STD_SUBTYPE.test(st)) return st;
  return st ? `${stdName(st)} ${fin}` : fin;
}

// Stempel lesbar anzeigen ("30th-anniversary" -> "30th Anniversary"); "set-logo" ist nur eine Bildmarkierung und wird nie angezeigt
export const stampLabel = (x?: string | null) => {
  const t = (x ?? "").trim();
  if (!t || /^set[\s_-]?(logo|symbol)$/i.test(t)) return "";
  return t.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

// Aufdruck für das Kartenbild (wie bei Cardmarket: "Metal Card", "Oversized" …) – ohne 1st Edition/Shadowless/Unlimited
export function variantBadge(v: { subtype?: string | null; stamps?: string[] | null }) {
  return v.subtype && !STD_SUBTYPE.test(v.subtype.trim()) ? v.subtype.trim() : "";
}

// Beschriftungen aller Varianten einer Karte. Gleiche Beschriftungen werden, wenn sie sich im Stempel unterscheiden, mit dem Stempel,
// sonst nach Cardmarket-Produktnummer als "Version 1, 2 …" unterschieden.
export function variantLabels<T extends { id: string; finish: string; subtype?: string | null; stamps?: string[] | null; cardmarket_product_id?: number | null; cm_version?: number | null; version_name?: string | null }>(vs: T[]) {
  const out = new Map<string, string>();
  const groups = new Map<string, T[]>();
  for (const v of vs) { const l = variantLabel(v); if (!groups.has(l)) groups.set(l, []); groups.get(l)!.push(v); }
  for (const [l, g] of groups) {
    const isLogo = (x: string) => /^set[\s_-]?(logo|symbol)$/i.test(x.trim());
    const pretty = (x: string) => (isLogo(x) ? "Set-Stempel" : x.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));
    const stampOf = (v: T) => (v.stamps ?? []).map(pretty).join(", ");
    const logoRev = (v: T) => v.finish === "reverse_holo" && (v.stamps ?? []).length > 0 && (v.stamps ?? []).every(isLogo);
    // Reverse Holo mit Set-Stempel heißt ebenfalls nur "Reverse Holo"; der Zusatz "(Set-Stempel)" erscheint nur, wenn die Karte zusätzlich ein Reverse Holo ohne Set-Stempel hat
    const logoNeeded = g.some((x) => logoRev(x)) && g.some((x) => !logoRev(x) && !stampOf(x));
    const baseName = (v: T) => (logoRev(v) ? (logoNeeded ? `${l} (Set-Stempel)` : l) : stampOf(v) ? `${l} · ${stampOf(v)}` : l);
    // Von Hand eingetragener echter Versionsname ersetzt "Version n"
    const nameOf = (v: T) => (v.version_name?.trim() ? `${baseName(v)} · ${v.version_name.trim()}` : baseName(v));
    if (g.length === 1) { out.set(g[0].id, nameOf(g[0])); continue; }
    // Gleiche Stempel gruppieren: Varianten mit eigenem Stempel behalten ihren Namen, nur echte Doppelgänger werden nummeriert
    const byStamp = new Map<string, T[]>();
    for (const v of g) { const k = stampOf(v); if (!byStamp.has(k)) byStamp.set(k, []); byStamp.get(k)!.push(v); }
    for (const sub of byStamp.values()) {
      if (sub.length === 1) { out.set(sub[0].id, nameOf(sub[0])); continue; }
      const sorted = [...sub].sort((a, b) => (a.cardmarket_product_id ?? 0) - (b.cardmarket_product_id ?? 0));
      // Varianten mit eigenem Namen bekommen keine Nummer. Bleibt neben benannten genau eine unbenannte übrig,
      // ist das die "normale" Ausführung und heißt einfach wie die Ausführung (ohne "Version n").
      const unnamed = sorted.filter((v) => !v.version_name?.trim());
      const namedCount = sorted.length - unnamed.length;
      // Versionsnummer von Cardmarket verwenden, wenn sie bei allen vorhanden und verschieden ist (so heißt die Version dort auch)
      const nums = unnamed.map((v) => v.cm_version ?? null);
      const useCm = nums.every((n) => n != null) && new Set(nums).size === nums.length;
      for (const v of sorted) {
        if (v.version_name?.trim()) { out.set(v.id, nameOf(v)); continue; }
        if (namedCount > 0 && unnamed.length === 1) { out.set(v.id, baseName(v)); continue; }
        const i = unnamed.indexOf(v);
        out.set(v.id, `${baseName(v)} · Version ${useCm ? nums[i] : i + 1}`);
      }
    }
  }
  return out;
}

// Holo-Glanz im Kartenbild: Reverse Holo immer, sonst nur wenn die Karte kein Illustration Rare / Art Rare ist (die haben keinen Holo-Effekt)
export type GlanzArt = "reverse" | "rand" | "buchstabe_p" | "buchstabe_m";
export function glanzArt(finish: string | null | undefined, subtype: string | null | undefined, rarity: string | null | undefined): GlanzArt | null {
  if (finish === "reverse_holo") {
    if (/(meister|master)\s?ball/i.test(subtype ?? "")) return "buchstabe_m";
    if (/pok[eé]\s?ball/i.test(subtype ?? "")) return "buchstabe_p";
    return "reverse";
  }
  if (!/^(holo|cosmos_holo|cracked_ice_holo)$/.test(finish ?? "")) return null;
  return /(illustration|art) rare/i.test(rarity ?? "") ? null : "rand";
}

// Den Cardmarket-Filter "Reverse Holo" gibt es nur bei Karten, die auch eine normale Version haben.
// Existiert eine Karte ausschließlich als Reverse Holo (z. B. manche Promos), setzt Cardmarket den Filter nicht
// und ein erzwungenes isReverseHolo=Y zeigt dann fälschlich keine Angebote.
export function reverseFilterApplies(finish: string | null | undefined, variants: { finish: string }[] | null | undefined) {
  return finish === "reverse_holo" && (variants ?? []).some((v) => v.finish !== "reverse_holo");
}

// Normale/Holo-Karte, deren Cardmarket-Produkt auch die Reverse Holo enthält: dort müssen Reverse-Angebote ausgefiltert werden, sonst steht evtl. die falsche oben
export function reverseAusblenden(v: { finish: string; cardmarket_product_id?: number | null } | null | undefined, variants: { finish: string; cardmarket_product_id?: number | null }[] | null | undefined) {
  return !!v && v.finish !== "reverse_holo" && !!v.cardmarket_product_id && (variants ?? []).some((x) => x.finish === "reverse_holo" && Number(x.cardmarket_product_id) === Number(v.cardmarket_product_id));
}

// Sets, die es bei Cardmarket nur auf Englisch gibt (US-Promos). Für sie darf der Link nie nach Deutsch filtern,
// sonst zeigt Cardmarket keine Angebote. Weitere Sets hier ergänzen (Set-Kennung wie in der Datenbank).
export const ENGLISH_ONLY_SETS = new Set(["np", "basep"]);
// Europäische Sets ohne deutschen Druck (TCGdex und Sprachliste von elitefourum stimmen überein, geprüft 01.01.2027)
const OHNE_DEUTSCH = new Set([...ENGLISH_ONLY_SETS, "base4", "gym1", "gym2", "si1", "lc", "bog", "ex5", "ex5.5", "ex7", "ru1", "fut2020", "miscp"]);
// Neue Wünsche: europäische Karten immer auf Deutsch UND Englisch, sofern es beides gibt; sonst die Sprache der Region
export function wunschStart(region: string | null | undefined, setId: string | null | undefined): { language: string; wunsch_sprachen: string[] | null } {
  if ((region ?? "international") !== "international") return { language: langsForRegion(region)[0], wunsch_sprachen: null };
  return setId && OHNE_DEUTSCH.has(setId) ? { language: "en", wunsch_sprachen: null } : { language: "de", wunsch_sprachen: ["de", "en"] };
}
export const cmLanguage = (setId: string | null | undefined, code: string) => (setId && ENGLISH_ONLY_SETS.has(setId) ? "en" : code);

// Neue Wünsche: gesucht wird mindestens dieser Zustand (Good oder besser); lässt sich je Wunsch ändern
export const WUNSCH_ZUSTAND = "GD";

// Links zu Cardmarket (alle Verkäufer) und eBay (verkaufte Artikel)
export function cardmarketUrl(opts: {
  productId?: number | null; languageCode?: string; condition?: string;
  reverse?: boolean; firstEd?: boolean; germanOnly?: boolean;
  ohneReverse?: boolean; // Holo und Reverse Holo teilen sich ein Produkt: Reverse-Angebote ausblenden
  pfad?: string | null;  // lange Produktadresse aus cm_liste ("/de/Pokemon/Products/Singles/…"), statt der kurzen mit Produktnummer
  directUrl?: string | null; // fest hinterlegte Cardmarket-Seite der Karte (hat Vorrang vor der Produktnummer)
}) {
  if (opts.directUrl) {
    const d = new URLSearchParams();
    const c2 = CONDITIONS.find((c) => c.code === opts.condition);
    if (c2) d.set("minCondition", String(c2.cm));
    if (opts.germanOnly) d.set("sellerCountry", "7");
    if (opts.reverse) d.set("isReverseHolo", "Y"); else if (opts.ohneReverse) d.set("isReverseHolo", "N");
    if (opts.firstEd) d.set("isFirstEd", "Y");
    const qs = d.toString();
    return opts.directUrl + (qs ? (opts.directUrl.includes("?") ? "&" : "?") + qs : "");
  }
  if (!opts.productId) return null;
  const q = new URLSearchParams(opts.pfad ? {} : { idProduct: String(opts.productId) });
  const lang = LANGUAGES.find((l) => l.code === opts.languageCode);
  if (lang) q.set("language", String(lang.cmId));
  const cond = CONDITIONS.find((c) => c.code === opts.condition);
  if (cond) q.set("minCondition", String(cond.cm));
  if (opts.germanOnly) q.set("sellerCountry", "7"); // nur Verkäufer aus Deutschland; ohne diese Angabe erscheinen alle Verkäufer
  if (opts.reverse) q.set("isReverseHolo", "Y"); else if (opts.ohneReverse) q.set("isReverseHolo", "N");
  if (opts.firstEd) q.set("isFirstEd", "Y");
  if (opts.pfad) { const s = q.toString(); return `https://www.cardmarket.com${opts.pfad.startsWith("/") ? "" : "/"}${opts.pfad}${s ? `?${s}` : ""}`; }
  return `https://www.cardmarket.com/de/Pokemon/Products?${q.toString()}`;
}
export function ebaySoldUrl(nameEn: string, number: string, setName?: string | null) {
  const q = [nameEn, number, setName].filter(Boolean).join(" ");
  return `https://www.ebay.de/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`;
}

type SetNames = { name_en?: string | null; name_de?: string | null; name_ja?: string | null; name_ko?: string | null; name_zh?: string | null; region?: string | null };
/** Asiatische Sets: englischer Name zuerst (lesbar), sonst Landessprache. */
export function setTitle(s: SetNames | null | undefined, fallback = ""): string {
  if (!s) return fallback;
  const asia = s.region && s.region !== "international";
  return (asia
    ? s.name_en ?? s.name_de ?? s.name_ja ?? s.name_zh ?? s.name_ko
    : s.name_de ?? s.name_en ?? s.name_ja ?? s.name_zh ?? s.name_ko) ?? fallback;
}
/** Originalname in Schriftzeichen, falls er sich vom Titel unterscheidet. */
export function setNative(s: SetNames | null | undefined): string | null {
  if (!s) return null;
  const n = s.name_ja ?? s.name_zh ?? s.name_ko ?? null;
  return n && n !== setTitle(s) ? n : null;
}


// ---------------------------------------------------------------------------
// Karten-Typen als anklickbare Pills (Tag Team, VMAX, SIR …). Gleiche Definition für Anzeige und Listenabfrage.
export type Tag = { key: string; label: string; col: "name_en" | "rarity"; op: "like" | "ilike"; pat: string | string[] };
export const TAGS: Tag[] = [
  // nach Kartenname
  { key: "tagteam", label: "Tag Team", col: "name_en", op: "ilike", pat: "% & % GX" },
  { key: "vmax", label: "VMAX", col: "name_en", op: "like", pat: "% VMAX" },
  { key: "vstar", label: "VSTAR", col: "name_en", op: "like", pat: "% VSTAR" },
  { key: "vunion", label: "V-UNION", col: "name_en", op: "like", pat: "% V-UNION" },
  { key: "v", label: "V", col: "name_en", op: "like", pat: "% V" },
  { key: "gx", label: "GX", col: "name_en", op: "like", pat: "% GX" },
  { key: "ex", label: "ex", col: "name_en", op: "like", pat: "% ex" },
  { key: "exold", label: "EX", col: "name_en", op: "like", pat: "% EX" },
  { key: "mega", label: "Mega", col: "name_en", op: "like", pat: "Mega %" },
  { key: "lvx", label: "LV.X", col: "name_en", op: "like", pat: "% LV.X" },
  { key: "legend", label: "LEGEND", col: "name_en", op: "ilike", pat: "% LEGEND" },
  { key: "delta", label: "Delta Species", col: "name_en", op: "like", pat: "%δ%" },
  { key: "radiant", label: "Radiant", col: "name_en", op: "like", pat: "Radiant %" },
  // nach Seltenheit (englische Seltenheiten aus TCGdex, gelten auch für japanische/asiatische Karten)
  { key: "sir", label: "SIR / SAR", col: "rarity", op: "ilike", pat: "special illustration rare" },
  { key: "ir", label: "Illustration Rare", col: "rarity", op: "ilike", pat: ["illustration rare", "art rare"] },
  { key: "hyper", label: "Hyper Rare", col: "rarity", op: "ilike", pat: "hyper rare" },
  { key: "megahyper", label: "Mega Hyper Rare", col: "rarity", op: "ilike", pat: "mega hyper rare" },
  { key: "secret", label: "Secret Rare", col: "rarity", op: "ilike", pat: "secret rare" },
  { key: "fullart", label: "Full Art", col: "rarity", op: "ilike", pat: ["ultra rare", "super rare", "full art trainer"] },
  { key: "character", label: "Character Rare", col: "rarity", op: "ilike", pat: "character %" },
  { key: "triple", label: "Triple Rare", col: "rarity", op: "ilike", pat: "triple rare" },
  { key: "double", label: "Double Rare", col: "rarity", op: "ilike", pat: "double rare" },
  { key: "ace", label: "ACE SPEC", col: "rarity", op: "ilike", pat: ["ace spec rare", "ace rare"] },
  { key: "amazing", label: "Amazing Rare", col: "rarity", op: "ilike", pat: "amazing rare" },
  { key: "radiantrare", label: "Radiant Rare", col: "rarity", op: "ilike", pat: "radiant rare" },
  { key: "shiny", label: "Shiny", col: "rarity", op: "ilike", pat: ["shiny%", "shining"] },
  { key: "prime", label: "Prime", col: "rarity", op: "ilike", pat: "rare prime" },
  { key: "prism", label: "Prism Star", col: "rarity", op: "ilike", pat: "prism rare" },
  { key: "classic", label: "Classic Collection", col: "rarity", op: "ilike", pat: "classic collection" },
  { key: "promo", label: "Promo", col: "rarity", op: "ilike", pat: "promo" },
];
export const tagByKey = (k: string) => TAGS.find((t) => t.key === k);

function tagMatches(t: Tag, c: { name_en?: string | null; rarity?: string | null }) {
  const val = t.col === "name_en" ? c.name_en : c.rarity;
  if (!val) return false;
  return (Array.isArray(t.pat) ? t.pat : [t.pat]).some((p) => {
    const re = new RegExp("^" + p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*") + "$", t.op === "ilike" ? "i" : "");
    return re.test(val.trim());
  });
}
export function cardTags(c: { name_en?: string | null; rarity?: string | null }): Tag[] {
  const hit = TAGS.filter((t) => tagMatches(t, c));
  return hit.some((t) => t.key === "tagteam") ? hit.filter((t) => t.key !== "gx") : hit;
}

// ---- Datum: Anzeige/Eingabe deutsch (TT.MM.JJJJ), Speicherung ISO (JJJJ-MM-TT) ----
export function isoToDe(iso?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : (iso ?? "");
}
export function todayDe(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}
// "19.11.2026" (auch 1.2.2026 oder 19.11.26) -> "2026-11-19"; null bei ungültigem Datum
export function deToIso(s: string): string | null {
  const m = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\s*$/.exec(s);
  if (!m) return null;
  const day = Number(m[1]), mon = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(Date.UTC(year, mon - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== mon - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
