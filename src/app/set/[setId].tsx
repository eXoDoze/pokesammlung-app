import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, View, useWindowDimensions } from "react-native";
import { Chip, Empty, Field, Row, Screen, Txt } from "../../components/ui";
import { BesitzChips, FilterKarte, KartenFilterLeiste, KartenKachel, KartenZeile, ausfuehrungen, katalogPreis, oPreis, seltenheitName, useKartenFilter, zustandKey } from "../../components/KartenFilter";
import { PriceRow, Variant, latestPrices, pickVariant } from "../../lib/data";
import { cardName, eur, isFirstEd, isShadowless, setTitle, variantLabel } from "../../lib/labels";
import { SealedListe } from "../../components/SealedListe";
import { SealedTreffer, SEALED_PRODUKT_SELECT, sealedPreis } from "../../lib/sealed";
import { useApp } from "../../lib/session";
import { supabase } from "../../lib/supabase";
import { useTheme } from "../../lib/theme";

type Card = { id: string; number: string; name_en: string | null; name_de: string | null; name_ja: string | null; name_ko?: string | null; name_zh?: string | null; rarity: string | null; image_url: string | null; card_variants: Variant[] };
type Meine = { card_id: string; variant_id: string | null; finish: string; is_first_edition: boolean; is_shadowless: boolean; language: string; condition: string; is_graded: boolean };
type Entry = { key: string; card: Card; variant?: Variant; owned: boolean; mine: Meine[] };

const natural = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

export default function SetScreen() {
  const { setId: raw } = useLocalSearchParams<{ setId: string }>();
  const id = decodeURIComponent(String(raw));
  const { active } = useApp();
  const router = useRouter();
  const t = useTheme();
  const { width } = useWindowDimensions();
  const [setName, setSetName] = useState("");
  const [cards, setCards] = useState<Card[]>([]);
  const [owned, setOwned] = useState<Meine[]>([]);
  const [master, setMaster] = useState(false);
  const [preise, setPreise] = useState<Map<number, PriceRow>>(new Map());
  const [q, setQ] = useState(""); // Suche bei den Sealed-Produkten
  const [sealed, setSealed] = useState<SealedTreffer[]>([]);
  const [zeigeSealed, setZeigeSealed] = useState(false);

  useEffect(() => {
    (async () => {
      const s = await supabase.from("sets").select("name_de,name_en,name_ja,name_zh,name_ko,region,cardmarket_expansion_id,logo_url,cover_url").eq("id", id).single();
      setSetName(setTitle(s.data, id));
      const c = await supabase.from("cards").select("id,number,rarity,name_en,name_de,name_ja,name_ko,name_zh,image_url,card_variants(id,finish,subtype,stamps,cardmarket_product_id,cm_version,version_name)").eq("set_id", id).limit(1000);
      setCards(((c.data ?? []) as any as Card[]).sort((a, b) => natural(a.number, b.number)));
      // Sealed-Produkte derselben Cardmarket-Erweiterung
      const x = (s.data as any)?.cardmarket_expansion_id;
      if (!x) return;
      const p = await supabase.from("sealed_products").select(SEALED_PRODUKT_SELECT).eq("expansion_id", x).order("name").limit(500);
      const l = (p.data ?? []) as any[]; if (!l.length) return;
      const px = await latestPrices(l.map((r) => Number(r.product_id)));
      setSealed(l.map((r) => ({ ...r, set_name: null, logo_url: (s.data as any).logo_url ?? (s.data as any).cover_url ?? null, preis: sealedPreis(px.get(Number(r.product_id))), ab: px.get(Number(r.product_id))?.low ?? null, total: l.length })));
    })();
  }, [id]);

  const loadOwned = useCallback(async () => {
    if (!active || cards.length === 0) return;
    const { data } = await supabase.from("collection_items").select("card_id,variant_id,finish,is_first_edition,is_shadowless,language,condition,is_graded")
      .eq("collection_id", active.id).eq("status", "owned").in("card_id", cards.map((c) => c.id));
    setOwned((data ?? []) as any);
  }, [active, cards]);
  useFocusEffect(useCallback(() => { loadOwned(); }, [loadOwned]));
  // Durchschnittspreise für Anzeige und Sortierung im Hintergrund nachladen
  useEffect(() => {
    const ids = cards.flatMap((c) => c.card_variants.map((v) => Number(v.cardmarket_product_id))).filter((x) => x > 0);
    let weg = false;
    if (ids.length) latestPrices(ids).then((m) => { if (!weg) setPreise(m); }).catch(() => {});
    return () => { weg = true; };
  }, [cards]);

  const entries: Entry[] = useMemo(() => {
    const out: Entry[] = [];
    for (const c of cards) {
      const mine = owned.filter((o) => o.card_id === c.id);
      if (!master || c.card_variants.length <= 1) {
        out.push({ key: c.id, card: c, owned: mine.length > 0, mine });
      } else {
        for (const v of c.card_variants) {
          const davon = mine.filter((o) => pickVariant(o, c.card_variants)?.id === v.id);
          out.push({ key: `${c.id}:${v.id}`, card: c, variant: v, owned: davon.length > 0, mine: davon });
        }
      }
    }
    return out;
  }, [cards, owned, master]);

  const have = entries.filter((e) => e.owned).length;
  const beschreibe = useCallback((e: Entry): FilterKarte => {
    const c = e.card, vs = e.variant ? [e.variant] : c.card_variants;
    return {
      name: cardName(c), suche: [c.name_en, c.name_de, c.name_ja, c.name_ko, c.name_zh], nummer: c.number, set: setName, seltenheit: seltenheitName(c.rarity), preis: katalogPreis(vs, preise), meine: e.owned,
      ausfuehrungen: [...new Set(vs.flatMap((v) => ausfuehrungen({ finish: v.finish, is_first_edition: isFirstEd(v.subtype, v.stamps), is_shadowless: isShadowless(v.subtype) })))],
      sprachen: [...new Set(e.mine.map((o) => o.language))], zustaende: [...new Set(e.mine.map(zustandKey))],
    };
  }, [preise, setName]);
  const { liste: shown, leiste, layout } = useKartenFilter(entries, beschreibe, "raster");
  const needle = q.trim().toLowerCase();
  const cols = width > 900 ? 5 : 3;
  const inner = Math.min(width, 900) - 32;
  const w = (inner - (cols - 1) * 8) / cols;

  return (
    <Screen>
      <Stack.Screen options={{ title: setName || "Set" }} />
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <Txt bold>{have} / {entries.length} {master ? "Varianten (Masterset)" : "Karten"}</Txt>
        <View style={{ height: 6, backgroundColor: t.chip, borderRadius: 3, marginVertical: 8 }}>
          <View style={{ height: 6, width: `${entries.length ? (have / entries.length) * 100 : 0}%`, backgroundColor: t.accent, borderRadius: 3 }} />
        </View>
        <Row>
          <Chip label="Karten" on={!master && !zeigeSealed} onPress={() => { setMaster(false); setZeigeSealed(false); }} />
          <Chip label="Masterset" on={master && !zeigeSealed} onPress={() => { setMaster(true); setZeigeSealed(false); }} />
          {sealed.length > 0 && <Chip label={`📦 Sealed (${sealed.length})`} on={zeigeSealed} onPress={() => setZeigeSealed(true)} />}
          {!zeigeSealed && <BesitzChips leiste={leiste} />}
        </Row>
        {zeigeSealed ? <Field label="" value={q} onChangeText={setQ} placeholder="Sealed-Produkt suchen" autoCorrect={false} /> : <KartenFilterLeiste leiste={leiste} platzhalter="Im Set suchen: Pokémon-Name oder Nummer" />}
      </View>
      {zeigeSealed ? <SealedListe rows={sealed.filter((r) => needle.split(/\s+/).every((w2) => r.name.toLowerCase().includes(w2)))} leer="Kein passendes Produkt." /> : <FlatList data={shown} keyExtractor={(e) => e.key} numColumns={layout === "raster" ? cols : 1} key={`${layout}${cols}`}
        contentContainerStyle={{ padding: 16, paddingTop: 0, maxWidth: layout === "raster" ? undefined : 760, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        columnWrapperStyle={layout === "raster" ? { gap: 8, alignSelf: "center", width: inner, marginBottom: 10 } : undefined} ListEmptyComponent={<Empty text="Keine passenden Karten." />}
        renderItem={({ item: e }) => {
          const p = katalogPreis(e.variant ? [e.variant] : e.card.card_variants, preise), version = e.variant ? variantLabel(e.variant) : undefined;
          const a = { uri: e.card.image_url, besitzt: e.owned, blass: !e.owned, onPress: () => router.push(`/card/${encodeURIComponent(e.card.id)}`) };
          return layout === "raster" ? <KartenKachel {...a} breite={w} titel={`${e.card.number} ${cardName(e.card)}`} unter={version} preis={oPreis(p)} />
            : <KartenZeile {...a} titel={cardName(e.card)} unter={`#${e.card.number} · ${seltenheitName(e.card.rarity)}`} pills={version ? [version] : []} preis={p ? eur(p) : null} preisArt="Ø-Preis" />;
        }}
      />}
    </Screen>
  );
}
