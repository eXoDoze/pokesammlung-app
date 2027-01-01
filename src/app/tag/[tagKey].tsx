import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { FlatList, View, useWindowDimensions } from "react-native";
import { Chip, Empty, Row, Screen, Txt } from "../../components/ui";
import { BesitzChips, FilterKarte, KartenFilterLeiste, KartenKachel, KartenZeile, ausfuehrungen, katalogPreis, oPreis, seltenheitName, useKartenFilter, zustandKey } from "../../components/KartenFilter";
import { PriceRow, Variant, latestPrices } from "../../lib/data";
import { cardName, eur, isFirstEd, isShadowless, setTitle, tagByKey } from "../../lib/labels";
import { useApp } from "../../lib/session";
import { supabase } from "../../lib/supabase";

type Karte = { id: string; number: string; rarity: string | null; card_variants: Variant[]; name_en: string | null; name_de: string | null; name_ja: string | null; name_ko: string | null; name_zh: string | null; image_url: string | null; sets: any };
type Meine = { card_id: string; language: string; condition: string; is_graded: boolean };

// Alle Karten eines Typs (z. B. Tag Team, SIR) über alle Sets hinweg
export default function TagScreen() {
  const { tagKey: key } = useLocalSearchParams<{ tagKey: string }>();
  const tag = tagByKey(String(key));
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [rows, setRows] = useState<Karte[]>([]);
  const [busy, setBusy] = useState(true);
  const [preise, setPreise] = useState<Map<number, PriceRow>>(new Map());
  const [meine, setMeine] = useState<Map<string, Meine[]>>(new Map());
  const { active } = useApp();
  const [region, setRegion] = useState<string>("international");   // Sprachfilter: Karten nach Herkunft des Sets

  useEffect(() => {
    if (!tag) return;
    (async () => {
      setBusy(true);
      let query = supabase.from("cards")
        .select("id,number,rarity,name_en,name_de,name_ja,name_ko,name_zh,image_url,card_variants(id,finish,subtype,stamps,cardmarket_product_id),sets!inner(name_en,name_de,name_ja,name_ko,name_zh,region,release_date)")
        .limit(600);
      if (region !== "all") query = query.eq("sets.region", region); else query = query.neq("sets.region", "taiwan");
      const pats = Array.isArray(tag.pat) ? tag.pat : [tag.pat];
      if (pats.length === 1) query = tag.op === "like" ? query.like(tag.col, pats[0]) : query.ilike(tag.col, pats[0]);
      else query = query.or(pats.map((p) => `${tag.col}.${tag.op}.${p.replace(/%/g, "*")}`).join(","));
      const { data } = await query;
      const list = ((data ?? []) as any as Karte[]).sort((a, b) => String(b.sets?.release_date ?? "").localeCompare(String(a.sets?.release_date ?? "")));
      setRows(list); setBusy(false);
    })();
  }, [key, region]);

  useEffect(() => {
    let weg = false;
    const ids = rows.flatMap((r) => r.card_variants.map((v) => Number(v.cardmarket_product_id))).filter((x) => x > 0);
    if (ids.length) latestPrices(ids).then((m) => { if (!weg) setPreise(m); }).catch(() => {});
    return () => { weg = true; };
  }, [rows]);
  useFocusEffect(useCallback(() => {
    if (!active || !rows.length) return;
    let weg = false;
    (async () => {
      const m = new Map<string, Meine[]>();
      for (let k = 0; k < rows.length; k += 100) {
        const { data } = await supabase.from("collection_items").select("card_id,language,condition,is_graded").eq("collection_id", active.id).eq("status", "owned").in("card_id", rows.slice(k, k + 100).map((r) => r.id));
        for (const o of (data ?? []) as any as Meine[]) m.set(o.card_id, [...(m.get(o.card_id) ?? []), o]);
      }
      if (!weg) setMeine(m);
    })();
    return () => { weg = true; };
  }, [active, rows]));
  const beschreibe = useCallback((r: Karte): FilterKarte => {
    const ich = meine.get(r.id) ?? [];
    return {
      name: cardName(r), suche: [r.name_en, r.name_de, r.name_ja, r.name_ko, r.name_zh, r.sets?.name_en], nummer: r.number, set: setTitle(r.sets), seltenheit: seltenheitName(r.rarity), preis: katalogPreis(r.card_variants, preise), meine: ich.length > 0,
      ausfuehrungen: [...new Set(r.card_variants.flatMap((v) => ausfuehrungen({ finish: v.finish, is_first_edition: isFirstEd(v.subtype, v.stamps), is_shadowless: isShadowless(v.subtype) })))],
      sprachen: [...new Set(ich.map((o) => o.language))], zustaende: [...new Set(ich.map(zustandKey))],
    };
  }, [preise, meine]);
  const { liste: shown, leiste, layout } = useKartenFilter(rows, beschreibe, "raster");
  const cols = width > 900 ? 5 : 3;
  const inner = Math.min(width, 900) - 32;
  const w = (inner - (cols - 1) * 8) / cols;

  return (
    <Screen>
      <Stack.Screen options={{ title: tag?.label ?? "Typ" }} />
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <Txt bold>{busy ? "Lade …" : `${shown.length} Karten`}{rows.length >= 600 ? " (die ersten 600)" : ""}</Txt>
        <Row>
          {[["all", "Alle"], ["international", "Europäisch"], ["japan", "Japanisch"], ["korea", "Koreanisch"], ["china", "Chinesisch"]].map(([k, l]) => (
            <Chip key={k} label={l} on={region === k} onPress={() => setRegion(k)} />
          ))}
          <BesitzChips leiste={leiste} />
        </Row>
        <KartenFilterLeiste leiste={leiste} />
      </View>
      <FlatList data={shown} keyExtractor={(r) => r.id} numColumns={layout === "raster" ? cols : 1} key={`${layout}${cols}`} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: 16, paddingTop: 0, maxWidth: layout === "raster" ? undefined : 760, width: "100%", alignSelf: "center" }} columnWrapperStyle={layout === "raster" ? { gap: 8, alignSelf: "center", width: inner, marginBottom: 10 } : undefined}
        ListEmptyComponent={<Empty text={busy ? "Lade …" : "Keine Karten gefunden."} />}
        renderItem={({ item: r }) => {
          const p = katalogPreis(r.card_variants, preise), a = { uri: r.image_url, titel: cardName(r), unter: `${setTitle(r.sets)} · ${r.number}`, besitzt: meine.has(r.id), onPress: () => router.push(`/card/${encodeURIComponent(r.id)}`) };
          return layout === "raster" ? <KartenKachel {...a} breite={w} preis={oPreis(p)} /> : <KartenZeile {...a} unter2={seltenheitName(r.rarity)} preis={p ? eur(p) : null} preisArt="Ø-Preis" />;
        }}
      />
    </Screen>
  );
}
