import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, View, useWindowDimensions } from "react-native";
import { Chip, Empty, Field, Row, Screen, Sub, Txt, CardImg } from "../../components/ui";
import { Variant, latestPrices, pickVariant } from "../../lib/data";
import { cardName, variantLabel, setTitle } from "../../lib/labels";
import { SealedListe } from "../../components/SealedListe";
import { SealedTreffer, SEALED_PRODUKT_SELECT, sealedPreis } from "../../lib/sealed";
import { useApp } from "../../lib/session";
import { supabase } from "../../lib/supabase";
import { useTheme } from "../../lib/theme";

type Card = { id: string; number: string; name_en: string | null; name_de: string | null; name_ja: string | null; name_ko?: string | null; name_zh?: string | null; image_url: string | null; card_variants: Variant[] };
type Entry = { key: string; card: Card; variant?: Variant; owned: boolean };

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
  const [owned, setOwned] = useState<{ card_id: string; variant_id: string | null; finish: string; is_first_edition: boolean; is_shadowless: boolean }[]>([]);
  const [master, setMaster] = useState(false);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [onlyOwned, setOnlyOwned] = useState(false);
  const [q, setQ] = useState("");
  const [sealed, setSealed] = useState<SealedTreffer[]>([]);
  const [zeigeSealed, setZeigeSealed] = useState(false);

  useEffect(() => {
    (async () => {
      const s = await supabase.from("sets").select("name_de,name_en,name_ja,name_zh,name_ko,region,cardmarket_expansion_id,logo_url,cover_url").eq("id", id).single();
      setSetName(setTitle(s.data, id));
      const c = await supabase.from("cards").select("id,number,name_en,name_de,name_ja,name_ko,name_zh,image_url,card_variants(id,finish,subtype,stamps,cardmarket_product_id,cm_version,version_name)").eq("set_id", id).limit(1000);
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
    const { data } = await supabase.from("collection_items").select("card_id,variant_id,finish,is_first_edition,is_shadowless")
      .eq("collection_id", active.id).eq("status", "owned").in("card_id", cards.map((c) => c.id));
    setOwned((data ?? []) as any);
  }, [active, cards]);
  useFocusEffect(useCallback(() => { loadOwned(); }, [loadOwned]));

  const entries: Entry[] = useMemo(() => {
    const out: Entry[] = [];
    for (const c of cards) {
      const mine = owned.filter((o) => o.card_id === c.id);
      if (!master || c.card_variants.length <= 1) {
        out.push({ key: c.id, card: c, owned: mine.length > 0 });
      } else {
        for (const v of c.card_variants) {
          out.push({ key: `${c.id}:${v.id}`, card: c, variant: v, owned: mine.some((o) => pickVariant(o, c.card_variants)?.id === v.id) });
        }
      }
    }
    return out;
  }, [cards, owned, master]);

  const have = entries.filter((e) => e.owned).length;
  const needle = q.trim().toLowerCase();
  const shown = entries.filter((e) => {
    if (onlyMissing && e.owned) return false;
    if (onlyOwned && !e.owned) return false;
    if (!needle) return true;
    const c = e.card;
    const hay = [c.name_en, c.name_de, c.name_ja, c.name_ko, c.name_zh, c.number].filter(Boolean).join(" ").toLowerCase();
    return needle.split(/\s+/).every((w) => hay.includes(w));
  });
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
          {!zeigeSealed && <Chip label="Nur fehlende" on={onlyMissing} onPress={() => { setOnlyMissing(!onlyMissing); setOnlyOwned(false); }} />}
          {!zeigeSealed && <Chip label="Nur meine" on={onlyOwned} onPress={() => { setOnlyOwned(!onlyOwned); setOnlyMissing(false); }} />}
        </Row>
        <Field label="" value={q} onChangeText={setQ} placeholder={zeigeSealed ? "Sealed-Produkt suchen" : "Im Set suchen: Pokémon-Name oder Nummer"} autoCorrect={false} />
      </View>
      {zeigeSealed ? <SealedListe rows={sealed.filter((r) => needle.split(/\s+/).every((w2) => r.name.toLowerCase().includes(w2)))} leer="Kein passendes Produkt." /> : <FlatList data={shown} keyExtractor={(e) => e.key} numColumns={cols} key={cols} contentContainerStyle={{ padding: 16, paddingTop: 0 }}
        columnWrapperStyle={{ gap: 8, alignSelf: "center", width: inner }} ListEmptyComponent={<Empty text="Keine Karten." />}
        renderItem={({ item: e }) => (
          <Pressable onPress={() => router.push(`/card/${encodeURIComponent(e.card.id)}`)} style={{ width: w, marginBottom: 10, opacity: e.owned ? 1 : 0.45 }}>
            <CardImg uri={e.card.image_url} width={w} height={w * 1.4} label={cardName(e.card)} sub={e.card.number} />
            <Sub numberOfLines={1}>{e.card.number} {cardName(e.card)}</Sub>
            {e.variant && <Sub numberOfLines={1}>{variantLabel(e.variant)}</Sub>}
            {e.owned && <Txt style={{ position: "absolute", top: 2, right: 4 }}>✅</Txt>}
          </Pressable>
        )}
      />}
    </Screen>
  );
}
