import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { ItemForm, FormValues } from "../components/ItemForm";
import { Btn, CardImg, Dropdown, Empty, Field, H, Panel, Screen, Sub } from "../components/ui";
import { placeItem } from "../lib/binder";
import type { Variant } from "../lib/data";
import { cardName } from "../lib/labels";
import { useApp } from "../lib/session";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";

const REGIONS = [
  { value: "all", label: "Alle Sprachen" },
  { value: "international", label: "🌍 Europäisch (DE/EN/FR/ES/IT/PT)" },
  { value: "japan", label: "🇯🇵 Japanisch" },
  { value: "korea", label: "🇰🇷 Koreanisch" },
  { value: "china", label: "🇨🇳 Chinesisch (vereinfacht)" },
];

type Hit = { id: string; number: string; name_en: string | null; name_de: string | null; name_ja: string | null; name_ko: string | null; name_zh: string | null; image_url: string | null; set_name: string; region: string; total?: number };
const PAGE = 40;

// Neue Karte direkt aus dem Binder: im Kartenkatalog suchen, Variante/Zustand wählen →
// die Karte wird der Sammlung hinzugefügt UND auf den gewählten Binder-Platz gelegt.
export default function BinderNeueKarte() {
  const { binderId, page, slot } = useLocalSearchParams<{ binderId: string; page: string; slot: string }>();
  const { active } = useApp();
  const router = useRouter();
  const t = useTheme();
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("all");
  const [rows, setRows] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(true);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState("");
  const [card, setCard] = useState<any>(null);
  const [colId, setColId] = useState("");
  const reqId = useRef(0);

  useEffect(() => {
    supabase.from("binders").select("collection_id").eq("id", binderId).single().then(({ data }) => setColId((data as any)?.collection_id ?? active?.id ?? ""));
  }, [binderId, active]);

  const load = async (term: string, reg: string, offset: number) => {
    const my = ++reqId.current;
    setBusy(true); setErr("");
    const { data, error } = await supabase.rpc("search_cards", { p_q: term, p_region: reg, p_limit: PAGE, p_offset: offset });
    if (my !== reqId.current) return;
    setBusy(false);
    if (error) { setErr(error.message); return; }
    const all = (data ?? []) as Hit[];
    const list = all.filter((h) => reg === "all" || h.region === reg);
    setDone(all.length < PAGE);
    if (offset === 0) setTotal(Number(all[0]?.total ?? all.length));
    setRows((prev) => (offset === 0 ? list : [...prev, ...list]));
  };

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { reqId.current++; setRows([]); setBusy(false); setErr(""); setDone(true); setTotal(0); return; }
    const timer = setTimeout(() => load(term, region, 0), 350);
    return () => clearTimeout(timer);
  }, [q, region]); // eslint-disable-line react-hooks/exhaustive-deps

  const more = () => { if (!busy && !done && rows.length > 0) load(q.trim(), region, rows.length); };

  const choose = async (h: Hit) => {
    const { data, error } = await supabase.from("cards")
      .select("id,number,name_en,name_de,name_ja,name_ko,name_zh,sets(region),card_variants(id,finish,subtype,stamps,cardmarket_product_id,cm_version,version_name,asia_product)")
      .eq("id", h.id).single();
    if (error || !data) return Alert.alert("Fehler", error?.message ?? "Karte nicht gefunden");
    setCard(data);
  };

  if (card) {
    const region = card.sets?.region ?? "international";
    const lang = region === "japan" ? "ja" : region === "korea" ? "ko" : region === "china" ? "zh-cn" : region === "taiwan" ? "zh-tw" : "de";
    const save = async (v: FormValues) => {
      if (!colId) throw new Error("Keine Sammlung gefunden.");
      const ins = await supabase.from("collection_items").insert({ ...v, collection_id: colId, card_id: card.id }).select("id").single();
      if (ins.error || !ins.data) throw new Error(ins.error?.message ?? "Speichern fehlgeschlagen");
      const err2 = await placeItem(binderId, Number(page), Number(slot), (ins.data as any).id);
      if (err2) {
        Alert.alert("Binder", `Die Karte liegt jetzt in der Sammlung, konnte aber nicht auf den Platz gelegt werden: ${err2}`);
        return;
      }
      router.back(); router.back();
    };
    return (
      <Screen>
        <Stack.Screen options={{ title: "Neue Karte für den Binder" }} />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, maxWidth: 760, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
          <Panel>
            <H>{cardName(card)} → Seite {Number(page) + 1}, Platz {Number(slot) + 1}</H>
            <Sub>Wird der Sammlung hinzugefügt und direkt in den Binder gelegt.</Sub>
            <ItemForm variants={card.card_variants as Variant[]} onSave={save} saveLabel="Zur Sammlung + in den Binder" defaultLanguage={lang} region={region} />
            <Pressable onPress={() => setCard(null)} style={{ marginTop: 10 }}><Text style={{ color: t.accent, fontWeight: "800" }}>Andere Karte suchen</Text></Pressable>
          </Panel>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Neue Karte suchen" }} />
      <View style={{ padding: 16, paddingBottom: 4, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, marginBottom: 8 }}>
          <Dropdown label="Sprache" value={region} options={REGIONS} onChange={setRegion} />
          <Text style={{ color: t.sub, fontSize: 12, paddingBottom: 12, minWidth: 90, textAlign: "right" }}>{rows.length ? `${total.toLocaleString("de-DE")} Karten` : ""}</Text>
        </View>
        <Field label="" value={q} onChangeText={setQ} placeholder="Karte im Katalog suchen: Name, Nummer oder Set" autoFocus />
        {busy ? <ActivityIndicator color={t.accent} /> : null}
        {err ? <Sub>{err}</Sub> : null}
      </View>
      <FlatList data={rows} keyExtractor={(h) => h.id} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingTop: 4, maxWidth: 760, width: "100%", alignSelf: "center" }}
        onEndReached={more} onEndReachedThreshold={0.6}
        ListFooterComponent={busy && rows.length > 0 ? <ActivityIndicator color={t.accent} style={{ marginVertical: 16 }} /> : (rows.length > 0 && !done ? <Btn title={`Weitere laden (${rows.length} von ${total.toLocaleString("de-DE")})`} onPress={more} /> : undefined)}
        ListEmptyComponent={<Empty text={q.trim().length < 2 ? "Mindestens 2 Zeichen eingeben." : busy ? "Suche …" : "Keine Karte gefunden."} />}
        renderItem={({ item: h }) => (
          <Pressable onPress={() => choose(h)} style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: "row", gap: 12, backgroundColor: t.card, borderRadius: 18, padding: 12, borderColor: t.line, borderWidth: 1 }}>
              <CardImg uri={h.image_url} width={52} height={73} label={cardName(h)} radius={6} />
              <View style={{ flex: 1, justifyContent: "center" }}>
                <Text numberOfLines={1} style={{ color: t.text, fontSize: 15, fontWeight: "800" }}>{cardName(h)}</Text>
                <Text numberOfLines={1} style={{ color: t.sub, fontSize: 12, marginTop: 1 }}>{h.set_name}{h.number ? ` · #${h.number}` : ""}</Text>
              </View>
            </View>
          </Pressable>
        )} />
    </Screen>
  );
}
