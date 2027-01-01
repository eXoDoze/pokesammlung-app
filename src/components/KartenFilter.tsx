// Gemeinsame Such-, Sortier- und Filterleiste für alle Kartenansichten (Sammlung, Set, Wunschliste, Kartentyp, Binder-Auswahl).
// Neue Filter bitte nur hier ergänzen, damit alle Ansichten gleich bleiben.
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PriceRow, Variant } from "../lib/data";
import { CONDITIONS, FINISH_LABEL, LANGUAGES, eur } from "../lib/labels";
import { useTheme } from "../lib/theme";
import { Btn, CardImg, Chip, Dropdown, Field, Pill, Row, Thumb } from "./ui";

// Was die Leiste über eine Zeile wissen muss; fehlt eine Angabe, passt die Zeile zu keinem Wert dieses Filters
export type FilterKarte = {
  name: string; suche: (string | null | undefined)[]; nummer?: string | null; set?: string | null; seltenheit?: string | null;
  sprachen?: string[]; ausfuehrungen?: string[]; zustaende?: string[]; preis?: number | null;
  meine?: boolean; // liegt schon in der Sammlung (nur für „Nur meine“/„Nur fehlende“)
};
export type Layout = "liste" | "raster";
type Sortierung = "standard" | "az" | "za" | "nummer" | "preis_auf" | "preis_ab";
type Gruppe = "sprache" | "ausfuehrung" | "zustand" | "seltenheit" | "set";
const GRUPPEN: { key: Gruppe; label: string }[] = [
  { key: "sprache", label: "Sprache" }, { key: "ausfuehrung", label: "Ausführung" }, { key: "zustand", label: "Zustand" }, { key: "seltenheit", label: "Seltenheit" }, { key: "set", label: "Set" },
];
const LEER: Record<Gruppe, string[]> = { sprache: [], ausfuehrung: [], zustand: [], seltenheit: [], set: [] };
const SORTEN = [
  { value: "standard", label: "Standard" }, { value: "az", label: "A–Z" }, { value: "za", label: "Z–A" }, { value: "nummer", label: "Set & Nummer" },
  { value: "preis_auf", label: "Preis aufsteigend" }, { value: "preis_ab", label: "Preis absteigend" },
];

// Die Quellen schreiben dieselbe Seltenheit verschieden ("Double rare" / "Double Rare", "Rare Holo" / "Holo Rare")
export const seltenheitName = (r?: string | null) => {
  const s = (r ?? "").trim();
  if (!s || /^none$/i.test(s)) return "Ohne Angabe";
  const g = s.replace(/(^|\s)([a-zäöü])/g, (_, a, b) => a + b.toUpperCase());
  return g === "Rare Holo" ? "Holo Rare" : g;
};
// Ausführungen eines Eintrags: Holo/Reverse/Non-Holo sowie 1st Edition und Shadowless
export const ausfuehrungen = (x: { finish: string; is_first_edition?: boolean; is_shadowless?: boolean }) =>
  [x.finish, ...(x.is_first_edition ? ["1st Edition"] : []), ...(x.is_shadowless ? ["Shadowless"] : [])];
export const zustandKey = (x: { condition: string; is_graded?: boolean }) => (x.is_graded ? "graded" : x.condition);
// Durchschnittspreis für Karten ohne eigenen Eintrag (Set, Kartentyp): günstigste Ausführung bzw. genau die gezeigte
export const katalogPreis = (vs: Pick<Variant, "finish" | "cardmarket_product_id">[], px: Map<number, PriceRow>): number | null => {
  const l = vs.map((v) => { const r = px.get(Number(v.cardmarket_product_id)); return r ? Number(v.finish === "reverse_holo" ? (r.trend_foil ?? r.low_foil) : (r.avg7 ?? r.trend ?? r.low)) : 0; }).filter((x) => x > 0);
  return l.length ? Math.min(...l) : null;
};

const werte = (k: FilterKarte, g: Gruppe): string[] =>
  g === "sprache" ? k.sprachen ?? [] : g === "ausfuehrung" ? k.ausfuehrungen ?? [] : g === "zustand" ? k.zustaende ?? [] : g === "seltenheit" ? (k.seltenheit != null ? [k.seltenheit] : []) : k.set ? [k.set] : [];
const wertLabel = (g: Gruppe, w: string) =>
  g === "sprache" ? LANGUAGES.find((l) => l.code === w)?.label ?? w.toUpperCase() : g === "ausfuehrung" ? FINISH_LABEL[w] ?? w : g === "zustand" ? (w === "graded" ? "Gegradet" : CONDITIONS.find((c) => c.code === w)?.label ?? w) : w;
const text = (a: string, b: string) => a.localeCompare(b, "de", { sensitivity: "base", numeric: true });

export function useKartenFilter<T>(zeilen: T[], karte: (z: T) => FilterKarte, start: Layout = "liste") {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sortierung>("standard");
  const [layout, setLayout] = useState<Layout>(start);
  const [wahl, setWahl] = useState(LEER);
  const [besitz, setBesitz] = useState<"alle" | "meine" | "fehlende">("alle");
  const alle = useMemo(() => zeilen.map((z) => ({ z, k: karte(z) })), [zeilen, karte]);

  const optionen = useMemo(() => GRUPPEN.map((g) => {
    const n = new Map<string, number>();
    for (const { k } of alle) for (const w of new Set(werte(k, g.key))) n.set(w, (n.get(w) ?? 0) + 1);
    for (const w of wahl[g.key]) if (!n.has(w)) n.set(w, 0); // gewählte Werte bleiben abwählbar
    const rang = (w: string) => { const i = g.key === "zustand" ? CONDITIONS.findIndex((c) => c.code === w) : g.key === "sprache" ? LANGUAGES.findIndex((l) => l.code === w) : 0; return i < 0 ? 99 : i; };
    return { ...g, werte: [...n].map(([wert, anzahl]) => ({ wert, anzahl, label: wertLabel(g.key, wert) })).sort((a, b) => rang(a.wert) - rang(b.wert) || text(a.label, b.label)) };
  }), [alle, wahl]);

  const liste = useMemo(() => {
    const woerter = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const out = alle.filter(({ k }) => {
      if (besitz !== "alle" && !!k.meine !== (besitz === "meine")) return false;
      for (const g of GRUPPEN) if (wahl[g.key].length && !werte(k, g.key).some((w) => wahl[g.key].includes(w))) return false;
      if (!woerter.length) return true;
      const heu = [k.name, k.nummer, k.set, ...k.suche].filter(Boolean).join(" ").toLowerCase();
      return woerter.every((w) => heu.includes(w));
    });
    if (sort !== "standard") out.sort(({ k: a }, { k: b }) => {
      if (sort === "az") return text(a.name, b.name);
      if (sort === "za") return text(b.name, a.name);
      if (sort === "nummer") return text(a.set ?? "", b.set ?? "") || text(a.nummer ?? "", b.nummer ?? "");
      const pa = a.preis || null, pb = b.preis || null; // ohne Preis immer ans Ende
      if (pa == null || pb == null) return pa == null && pb == null ? text(a.name, b.name) : pa == null ? 1 : -1;
      return (sort === "preis_auf" ? pa - pb : pb - pa) || text(a.name, b.name);
    });
    return out.map((x) => x.z);
  }, [alle, q, sort, wahl, besitz]);

  const umschalten = (g: Gruppe, w: string) => setWahl((c) => ({ ...c, [g]: c[g].includes(w) ? c[g].filter((x) => x !== w) : [...c[g], w] }));
  return { liste, layout, q, leiste: { q, setQ, sort, setSort, layout, setLayout, wahl, umschalten, leeren: () => setWahl(LEER), optionen, besitz, setBesitz, treffer: liste.length } };
}

export function KartenFilterLeiste({ leiste: l, platzhalter = "Suchen: Name, Nummer oder Set", ohnePreis, ohneLayout }: { leiste: ReturnType<typeof useKartenFilter<any>>["leiste"]; platzhalter?: string; ohnePreis?: boolean; ohneLayout?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [offen, setOffen] = useState(false);
  const gewaehlt = GRUPPEN.flatMap((g) => l.wahl[g.key].map((w) => ({ g: g.key, w })));
  return (
    <View>
      <Field label="" value={l.q} onChangeText={l.setQ} placeholder={platzhalter} autoCorrect={false} />
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginBottom: 8 }}>
        <Dropdown label="Sortierung" value={l.sort} onChange={(v) => l.setSort(v as Sortierung)} options={ohnePreis ? SORTEN.filter((s) => !s.value.startsWith("preis")) : SORTEN} />
        <Pressable onPress={() => setOffen(true)} accessibilityLabel="Filter öffnen"
          style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: gewaehlt.length ? t.accent : t.line, backgroundColor: gewaehlt.length ? t.accent : t.card }}>
          <Ionicons name="options-outline" size={17} color={gewaehlt.length ? t.accentText : t.accent} />
          <Text numberOfLines={1} style={{ color: gewaehlt.length ? t.accentText : t.text, fontSize: 14, fontWeight: "700" }}>{gewaehlt.length ? `Filter (${gewaehlt.length})` : "Filter"}</Text>
        </Pressable>
        {!ohneLayout && (
          <View style={{ flexDirection: "row", height: 44, backgroundColor: t.chip, borderRadius: 12, padding: 3 }}>
            {(["liste", "raster"] as const).map((x) => (
              <Pressable key={x} onPress={() => l.setLayout(x)} accessibilityLabel={x === "liste" ? "Als Liste anzeigen" : "Als Raster anzeigen"}
                style={{ width: 38, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: l.layout === x ? t.accent : "transparent" }}>
                <Ionicons name={x === "liste" ? "list" : "grid"} size={17} color={l.layout === x ? t.accentText : t.sub} />
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {gewaehlt.length > 0 && <Row>{gewaehlt.map(({ g, w }) => <Chip key={g + w} klein on label={`${wertLabel(g, w)} ✕`} onPress={() => l.umschalten(g, w)} />)}</Row>}
      <Modal visible={offen} transparent animationType="slide" onRequestClose={() => setOffen(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Pressable onPress={() => setOffen(false)} accessibilityLabel="Filter schließen" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(5,3,20,0.7)" }} />
          <View style={{ backgroundColor: t.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderColor: t.line, borderWidth: 1, maxHeight: "82%", width: "100%", maxWidth: 760, alignSelf: "center", paddingBottom: insets.bottom + 8 }}>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 4 }}>
              {l.optionen.map((g) => (
                <View key={g.key} style={{ marginBottom: 12 }}>
                  <Text style={{ color: t.text, fontSize: 15, fontWeight: "800", marginBottom: 6 }}>{g.label}</Text>
                  {g.werte.length ? <Row>{g.werte.map((w) => <Chip key={w.wert} label={`${w.label} (${w.anzahl})`} on={l.wahl[g.key].includes(w.wert)} onPress={() => l.umschalten(g.key, w.wert)} />)}</Row>
                    : <Text style={{ color: t.sub, fontSize: 13 }}>Hier keine Auswahl möglich.</Text>}
                </View>
              ))}
            </ScrollView>
            <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 6 }}>
              <View style={{ flex: 1 }}><Btn kind="ghost" title="Zurücksetzen" disabled={!gewaehlt.length} onPress={l.leeren} /></View>
              <View style={{ flex: 1.4 }}><Btn title={`${l.treffer} anzeigen`} onPress={() => setOffen(false)} /></View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// „Nur fehlende“ / „Nur meine“ – in allen Ansichten, in denen auch Karten stehen, die man nicht besitzt
export function BesitzChips({ leiste: l }: { leiste: ReturnType<typeof useKartenFilter<any>>["leiste"] }) {
  return (
    <>
      <Chip label="Nur fehlende" on={l.besitz === "fehlende"} onPress={() => l.setBesitz(l.besitz === "fehlende" ? "alle" : "fehlende")} />
      <Chip label="Nur meine" on={l.besitz === "meine"} onPress={() => l.setBesitz(l.besitz === "meine" ? "alle" : "meine")} />
    </>
  );
}

type Anzeige = { bild?: React.ReactElement; uri?: string | null; titel: string; unter?: string; unter2?: string; pills?: string[]; preis?: string | null; preisArt?: string; besitzt?: boolean; blass?: boolean; onPress: () => void };
export function KartenZeile({ bild, uri, titel, unter, unter2, pills, preis, preisArt, besitzt, blass, onPress }: Anzeige) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ marginBottom: 10, opacity: blass ? 0.55 : 1 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: t.card, borderRadius: 18, padding: 12, borderColor: t.line, borderWidth: 1 }}>
        {bild ?? <Thumb uri={uri} w={58} />}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: t.text, fontSize: 15, fontWeight: "800" }}>{titel}</Text>
          {unter ? <Text numberOfLines={1} style={{ color: t.sub, fontSize: 12, marginTop: 1 }}>{unter}</Text> : null}
          {unter2 ? <Text numberOfLines={1} style={{ color: t.sub, fontSize: 12, marginTop: 1 }}>{unter2}</Text> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {(pills ?? []).map((p, i) => <Pill key={i} label={p} />)}
            {besitzt ? <Pill label="✅ in der Sammlung" tone="good" /> : null}
          </View>
        </View>
        <View style={{ alignItems: "flex-end", minWidth: 70 }}>
          <Text style={{ color: t.text, fontSize: 15, fontWeight: "800" }}>{preis ?? "–"}</Text>
          <Text style={{ color: t.sub, fontSize: 10.5, marginTop: 1 }}>{preis ? preisArt : "kein Preis"}</Text>
        </View>
      </View>
    </Pressable>
  );
}
export function KartenKachel({ bild, uri, titel, unter, unter2, preis, besitzt, blass, onPress, breite }: Anzeige & { breite: number }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ width: breite, opacity: blass ? 0.45 : 1 }}>
      <View style={{ height: Math.round(breite * 1.4), justifyContent: "center" }}>
        {bild ?? <CardImg uri={uri} width={breite} height={Math.round(breite * 1.4)} label={titel} radius={8} />}
        {besitzt ? <Text style={{ position: "absolute", top: 2, right: 4, fontSize: 15 }}>✅</Text> : null}
        {preis ? <View style={{ position: "absolute", bottom: 4, right: 4, backgroundColor: "rgba(11,8,32,0.85)", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}><Text style={{ color: t.text, fontSize: 11, fontWeight: "800" }}>{preis}</Text></View> : null}
      </View>
      <Text numberOfLines={1} style={{ color: t.text, fontSize: 11.5, fontWeight: "700", marginTop: 4 }}>{titel}</Text>
      {unter ? <Text numberOfLines={1} style={{ color: t.sub, fontSize: 10.5 }}>{unter}</Text> : null}
      {unter2 ? <Text numberOfLines={1} style={{ color: t.sub, fontSize: 10.5 }}>{unter2}</Text> : null}
    </Pressable>
  );
}
export const oPreis = (p: number | null | undefined) => (p ? `Ø ${eur(p)}` : null);
