import { Stack, useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { FlatList, RefreshControl, View, useWindowDimensions } from "react-native";
import { BesitzChips, FilterKarte, KartenFilterLeiste, KartenKachel, KartenZeile, ausfuehrungen, seltenheitName, useKartenFilter, zustandKey } from "../components/KartenFilter";
import { SealedBild } from "../components/SealedListe";
import { Chip, Empty, Row, Screen, Sub, Txt } from "../components/ui";
import { Item, Value, fetchItems, valuesForItems, wunschSprachen, wunschVersionen } from "../lib/data";
import { FINISH_LABEL, cardName, conditionLabel, eur, setTitle, variantLabels } from "../lib/labels";
import { SealedItem, SealedWert, fetchSealed, sealedArt, sealedWerte } from "../lib/sealed";
import { useApp } from "../lib/session";
import { supabase } from "../lib/supabase";

type Zeile = { id: string; karte?: Item; sealed?: SealedItem };
type Art = "alle" | "karten" | "sealed";

export default function WishlistScreen() {
  const { active } = useApp();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<Item[] | null>(null);
  const [vals, setVals] = useState<Map<string, Value>>(new Map());
  const [sealed, setSealed] = useState<SealedItem[]>([]);
  const [sWerte, setSWerte] = useState<Map<string, SealedWert>>(new Map());
  const [meine, setMeine] = useState<Set<string>>(new Set()); // Karten bzw. Produkte, die schon in der Sammlung liegen
  const [busy, setBusy] = useState(false);
  const [art, setArt] = useState<Art>("alle");
  const [ohneZustand, setOhneZustand] = useState(false);

  const load = useCallback(async () => {
    if (!active) return;
    setBusy(true);
    try {
      const list = await fetchItems(active.id, ["wishlist"]);
      setItems(list);
      const s = await fetchSealed(active.id, ["wishlist"]).catch(() => []);
      setSealed(s);
      setVals(list.length ? await valuesForItems(list) : new Map()); setSWerte(await sealedWerte(s));
      const da = new Set<string>(), ids = [...new Set(list.map((i) => i.card_id))];
      for (let k = 0; k < ids.length; k += 100) {
        const { data } = await supabase.from("collection_items").select("card_id").eq("collection_id", active.id).eq("status", "owned").in("card_id", ids.slice(k, k + 100));
        for (const r of (data ?? []) as any[]) da.add(r.card_id);
      }
      if (s.length) {
        const { data } = await supabase.from("sealed_items").select("product_id").eq("collection_id", active.id).eq("status", "owned").in("product_id", s.map((x) => x.product_id));
        for (const r of (data ?? []) as any[]) da.add(`s${r.product_id}`);
      }
      setMeine(da);
    } finally { setBusy(false); }
  }, [active]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const ohneZustandAnzahl = useMemo(() => (items ?? []).filter((i) => vals.get(i.id)?.kind !== "zustand").length, [items, vals]);
  const zeilen = useMemo<Zeile[]>(() => [
    ...(art === "sealed" ? [] : (items ?? []).filter((i) => !ohneZustand || vals.get(i.id)?.kind !== "zustand").map((karte) => ({ id: karte.id, karte }))),
    ...(art === "karten" || ohneZustand ? [] : sealed.map((s) => ({ id: s.id, sealed: s }))),
  ], [items, sealed, art, ohneZustand, vals]);
  const beschreibe = useCallback((z: Zeile): FilterKarte => {
    if (z.sealed) {
      const p = z.sealed.sealed_products, w = sWerte.get(z.sealed.id);
      return { name: p.name, suche: [sealedArt(p.art).label, p.sets?.name_en, p.sets?.name_ja], set: p.sets ? setTitle(p.sets as any) : null, sprachen: [z.sealed.language], preis: w ? w.price * z.sealed.quantity : null, meine: meine.has(`s${z.sealed.product_id}`) };
    }
    const i = z.karte!, v = vals.get(i.id);
    return {
      name: cardName(i.cards), suche: [i.cards.name_en, i.cards.name_de, i.cards.name_ja, i.cards.sets?.name_en, i.cards.sets?.name_ja], nummer: i.cards.number, set: setTitle(i.cards.sets as any), seltenheit: seltenheitName(i.cards.rarity),
      sprachen: wunschSprachen(i), ausfuehrungen: [...new Set(wunschVersionen(i).flatMap(ausfuehrungen))], zustaende: [zustandKey(i)], preis: v ? v.price * i.quantity : null, meine: meine.has(i.card_id),
    };
  }, [vals, sWerte, meine]);
  const { liste, leiste, layout } = useKartenFilter(zeilen, beschreibe);

  const summe = liste.reduce((s, z) => s + (z.karte ? (vals.get(z.id)?.price ?? 0) * z.karte.quantity : (sWerte.get(z.id)?.price ?? 0) * z.sealed!.quantity), 0);
  const nK = liste.filter((z) => z.karte).length, nS = liste.length - nK;
  const leer = items !== null && !items.length && !sealed.length;
  const COLS = 3, GAP = 10, breite = Math.floor((Math.min(width, 760) - 32 - GAP * (COLS - 1)) / COLS);

  return (
    <Screen>
      <Stack.Screen options={{ title: "Wunschliste" }} />
      {!leer && (
        <View style={{ padding: 16, paddingBottom: 4, maxWidth: 760, width: "100%", alignSelf: "center" }}>
          <Row>
            {sealed.length > 0 && <Chip label="Alle" on={art === "alle"} onPress={() => setArt("alle")} />}
            {sealed.length > 0 && <Chip label="Karten" on={art === "karten"} onPress={() => setArt("karten")} />}
            {sealed.length > 0 && <Chip label={`📦 Sealed (${sealed.length})`} on={art === "sealed"} onPress={() => { setArt("sealed"); setOhneZustand(false); }} />}
            <BesitzChips leiste={leiste} />
            {art !== "sealed" && <Chip label={`Ohne Zustandspreise (${ohneZustandAnzahl})`} on={ohneZustand} onPress={() => setOhneZustand(!ohneZustand)} />}
          </Row>
          <KartenFilterLeiste leiste={leiste} platzhalter="In der Wunschliste suchen: Name, Nummer oder Set" />
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
            <Sub>{items === null ? "Lade …" : [nK || !nS ? `${nK} Karten` : null, nS ? `${nS} Sealed` : null].filter(Boolean).join(" · ")}</Sub>
            <Txt bold style={{ fontSize: 13 }}>ca. {eur(summe)}</Txt>
          </View>
        </View>
      )}
      <FlatList data={liste} keyExtractor={(z) => z.id} key={layout} numColumns={layout === "raster" ? COLS : 1}
        columnWrapperStyle={layout === "raster" ? { gap: GAP, marginBottom: GAP } : undefined}
        contentContainerStyle={{ padding: 16, paddingTop: 4, maxWidth: 760, width: "100%", alignSelf: "center" }}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={12} windowSize={7}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}
        ListEmptyComponent={<Empty text={items === null ? "Lade …" : leer ? "Noch nichts auf der Wunschliste. Öffne eine Karte und tippe auf „Auf die Wunschliste“." : "Kein passender Wunsch. Setze die Filter zurück oder ändere die Suche."} />}
        ListFooterComponent={liste.length ? <Sub style={{ marginTop: 4 }}>Antippen: Eintrag öffnen. Dort kannst du unter „Wunsch ändern“ mehrere Versionen und Sprachen wählen, Zustand und Kaufpreis eintragen und die Karte nach dem Kauf in die Sammlung übernehmen. Preisfälle und gute eBay-Angebote meldet dir die Glocke oben rechts.</Sub> : undefined}
        renderItem={({ item: z }) => {
          if (z.sealed) {
            const s = z.sealed, p = s.sealed_products, w = sWerte.get(s.id);
            const a = { titel: p.name, unter: sealedArt(p.art).label, preis: w ? eur(w.price) : null, preisArt: w?.quelle === "eigen" ? "von Hand" : w?.quelle === "sprache" ? "ab" : "Ø-Preis", besitzt: meine.has(`s${s.product_id}`), onPress: () => router.push(`/sealed/${s.product_id}` as any) };
            return layout === "raster" ? <KartenKachel {...a} unter={`${a.unter} · ${s.language.toUpperCase()}`} breite={breite} bild={<SealedBild p={p} w={breite} />} /> : <KartenZeile {...a} pills={[s.language.toUpperCase()]} bild={<SealedBild p={p} w={58} />} />;
          }
          const i = z.karte!, v = vals.get(i.id), sprachen = wunschSprachen(i).map((x) => x.toUpperCase()).join("/"), versionen = wunschVersionen(i);
          const namen = variantLabels(i.cards.card_variants ?? []), vText = versionen.map((w) => namen.get(w.variant_id ?? "") ?? FINISH_LABEL[w.finish] ?? w.finish).join(" / ");
          const zustand = i.is_graded ? `${i.grading_company} ${i.grade}` : conditionLabel(i.condition);
          const a = { uri: i.cards.image_url, titel: cardName(i.cards), besitzt: meine.has(i.card_id), preis: v ? eur(v.price) : null, onPress: () => router.push(`/item/${i.id}` as any) };
          const preisArt = [v?.kind === "eigen" ? "von Hand" : v?.kind === "zustand" ? "Zustand" : v?.kind === "ab" ? "Ab-Preis" : "Ø-Preis", v?.lang?.toUpperCase()].filter(Boolean).join(" · ");
          return layout === "raster" ? <KartenKachel {...a} breite={breite} unter={`${zustand} · ${sprachen}`} />
            : <KartenZeile {...a} unter={`${setTitle(i.cards.sets as any)}${i.cards.number ? ` · #${i.cards.number}` : ""}`} unter2={versionen.length > 1 ? vText : undefined} pills={[...(versionen.length > 1 ? [] : [vText]), zustand, sprachen]} preisArt={preisArt} />;
        }} />
    </Screen>
  );
}
