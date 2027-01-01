import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { Btn, Chip, Empty, Pill, Row, Screen, Segmented, Sub, Thumb } from "../components/ui";
import { FilterKarte, KartenFilterLeiste, ausfuehrungen, seltenheitName, useKartenFilter, zustandKey } from "../components/KartenFilter";
import { Slot, moveSlot, placeItem } from "../lib/binder";
import { Item } from "../lib/data";
import { FINISH_LABEL, cardName, conditionLabel, setTitle } from "../lib/labels";
import { useApp } from "../lib/session";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";

type Tab = "ohne" | "platz" | "sammlung";
type Zeile = { key: string; item: Item; slotRow?: Slot };
const beschreibe = ({ item: i }: Zeile): FilterKarte => ({
  name: cardName(i.cards), suche: [i.cards.name_en, i.cards.name_de, i.cards.name_ja, i.cards.sets?.name_de, i.cards.sets?.name_en], nummer: i.cards.number, set: setTitle(i.cards.sets as any), seltenheit: seltenheitName(i.cards.rarity),
  sprachen: [i.language], ausfuehrungen: ausfuehrungen(i), zustaende: [zustandKey(i)],
});

// Schlanke Abfrage nur für diese Auswahl (ohne alle Kartenvarianten) – sonst wird das Handy bei vielen Karten sehr langsam
const PICK_SELECT = "id,quantity,finish,is_first_edition,is_shadowless,condition,language,is_graded,grading_company,grade,cards(id,name_en,name_de,name_ja,name_ko,name_zh,number,rarity,image_url,sets(name_en,name_de,name_ja,name_ko,name_zh,region))";

// Karte für einen leeren Binder-Platz auswählen:
//  "Ohne Platz"  = Karten, die schon im Binder liegen, aber noch keinen Platz haben (einsortieren)
//  "Im Binder"   = schon einsortierte Karten (verschieben)
//  "Sammlung"    = Karten aus der Sammlung (auch aus anderen Sammlungen), neu in den Binder legen
export default function BinderKarteWaehlen() {
  const { binderId, page, slot } = useLocalSearchParams<{ binderId: string; page: string; slot: string }>();
  const { collections } = useApp();
  const router = useRouter();
  const t = useTheme();
  const [tab, setTab] = useState<Tab>("sammlung");
  const [tabSet, setTabSet] = useState(false);
  const [colId, setColId] = useState<string>("");   // "" = alle Sammlungen
  const [items, setItems] = useState<Item[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [total, setTotal] = useState<Map<string, number>>(new Map());
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.from("binders").select("collection_id").eq("id", binderId).single().then(({ data }) => { setColId((data as any)?.collection_id ?? ""); setReady(true); });
  }, [binderId]);

  const colKey = collections.map((c) => c.id).join(",");
  const [loadErr, setLoadErr] = useState("");
  const [reloadNr, setReloadNr] = useState(0);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      setBusy(true); setLoadErr("");
      try {
        const sl: Slot[] = [];
        for (let from = 0; ; from += 1000) {
          const { data, error } = await supabase.from("binder_slots").select(`id,binder_id,page,slot,item_id,item:collection_items(${PICK_SELECT})`)
            .eq("binder_id", binderId).order("page").order("slot").range(from, from + 999);
          if (error) throw new Error(error.message);
          sl.push(...((data ?? []) as any));
          if (!data || data.length < 1000) break;
        }
        if (cancelled) return;
        setSlots(sl);
        if (!tabSet) { setTabSet(true); if (sl.some((x) => x.page == null)) setTab("ohne"); }
        const ids = colId ? [colId] : colKey ? colKey.split(",") : [];
        const its: Item[] = [];
        for (const id of ids) {
          for (let from = 0; ; from += 1000) {
            const { data, error } = await supabase.from("collection_items").select(PICK_SELECT)
              .eq("collection_id", id).eq("status", "owned").eq("zum_verkauf", false).order("created_at", { ascending: false }).range(from, from + 999);
            if (error) throw new Error(error.message);
            its.push(...((data ?? []) as any));
            if (!data || data.length < 1000) break;
          }
        }
        if (cancelled) return;
        // wie oft liegt jede Karte schon in Bindern (alle Binder)
        const m = new Map<string, number>();
        const parts: string[][] = [];
        for (let i = 0; i < its.length; i += 100) parts.push(its.slice(i, i + 100).map((x) => x.id));
        const res = await Promise.all(parts.map((p) => supabase.from("binder_slots").select("item_id").in("item_id", p).limit(5000)));
        for (const r of res) for (const x of (r.data ?? []) as { item_id: string }[]) m.set(x.item_id, (m.get(x.item_id) ?? 0) + 1);
        if (cancelled) return;
        setItems(its); setTotal(m);
      } catch (e: any) { if (!cancelled) setLoadErr(e?.message ?? "Unbekannter Fehler"); } finally { if (!cancelled) setBusy(false); }
    })();
    return () => { cancelled = true; };
  }, [ready, colId, colKey, binderId, reloadNr]);

  const placedCount = useMemo(() => { const m = new Map<string, number>(); for (const s of slots) m.set(s.item_id, (m.get(s.item_id) ?? 0) + 1); return m; }, [slots]);
  const nOhne = slots.filter((s) => s.page == null).length;
  const nPlatz = slots.length - nOhne;

  const auswahl = useMemo<Zeile[]>(() => {
    if (tab === "sammlung") return items.filter((i) => (total.get(i.id) ?? 0) < i.quantity).map((i) => ({ key: i.id, item: i }));
    return slots.filter((s) => s.item && (tab === "ohne" ? s.page == null : s.page != null))
      .sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || (a.slot ?? 0) - (b.slot ?? 0))
      .map((s) => ({ key: s.id, item: s.item as Item, slotRow: s }));
  }, [tab, items, slots, total]);
  const { liste: rows, leiste } = useKartenFilter(auswahl, beschreibe);

  const pick = async (r: { item: Item; slotRow?: Slot }) => {
    const p = Number(page), sl = Number(slot);
    const err = r.slotRow ? await moveSlot(binderId, r.slotRow, p, sl, null) : await placeItem(binderId, p, sl, r.item.id);
    if (err) return Alert.alert("Binder", err);
    router.back();
  };

  return (
    <Screen>
      <View style={{ padding: 16, paddingBottom: 4, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        <View style={{ marginBottom: 8 }}>
          <Segmented value={tab} onChange={(v) => setTab(v as Tab)} options={[{ value: "ohne", label: `Ohne Platz (${nOhne})` }, { value: "platz", label: `Im Binder (${nPlatz})` }, { value: "sammlung", label: "Sammlung" }]} />
        </View>
        {tab === "sammlung" && collections.length > 1 && (
          <Row>
            {collections.map((c) => <Chip key={c.id} label={c.name} on={colId === c.id} onPress={() => setColId(c.id)} />)}
            <Chip label="Alle Sammlungen" on={colId === ""} onPress={() => setColId("")} />
          </Row>
        )}
        <Btn kind="ghost" title="＋ Neue Karte im Katalog suchen und hinzufügen" onPress={() => router.push(`/binder-neue-karte?binderId=${binderId}&page=${page}&slot=${slot}` as any)} />
        <KartenFilterLeiste leiste={leiste} platzhalter="Karte suchen: Name, Nummer oder Set" ohnePreis ohneLayout />
        <Sub>Platz {Number(slot) + 1} auf Seite {Number(page) + 1} · {rows.length} Karten{tab === "platz" ? " · Tippen verschiebt die Karte hierher" : tab === "ohne" ? " · Tippen sortiert die Karte hier ein" : ""}</Sub>
      </View>
      <FlatList data={rows} keyExtractor={(r) => r.key} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: 16, paddingTop: 4, maxWidth: 760, width: "100%", alignSelf: "center" }}
        ListEmptyComponent={loadErr ? <Pressable onPress={() => setReloadNr((n) => n + 1)}><Empty text={`Laden fehlgeschlagen: ${loadErr}\nTippen zum erneuten Versuch.`} /></Pressable> : <Empty text={busy ? "Lade …" : tab === "ohne" ? "Keine Karten ohne Platz. Füge unter „Sammlung“ welche hinzu." : tab === "sammlung" ? "Keine passende Karte (Ausgeblendet sind Karten zum Verkauf und Karten, die schon so oft in Bindern liegen, wie du sie besitzt)." : "Keine passende Karte."} />}
        initialNumToRender={12} maxToRenderPerBatch={12} windowSize={7} removeClippedSubviews
        renderItem={({ item: r }) => {
          const i = r.item, n = total.get(i.id) ?? placedCount.get(i.id) ?? 0, sr = r.slotRow;
          return (
            <Pressable onPress={() => pick(r)} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: "row", gap: 12, backgroundColor: t.card, borderRadius: 18, padding: 12, borderColor: t.line, borderWidth: 1 }}>
                <Thumb uri={i.cards.image_url} w={52} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: t.text, fontSize: 15, fontWeight: "800" }}>{i.quantity > 1 ? `${i.quantity}× ` : ""}{cardName(i.cards)}</Text>
                  <Text numberOfLines={1} style={{ color: t.sub, fontSize: 12, marginTop: 1 }}>{setTitle(i.cards.sets as any)}{i.cards.number ? ` · #${i.cards.number}` : ""}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                    <Pill label={FINISH_LABEL[i.finish] ?? i.finish} />
                    <Pill label={i.is_graded ? `${i.grading_company} ${i.grade}` : conditionLabel(i.condition)} tone="accent" />
                    <Pill label={i.language.toUpperCase()} />
                    {sr && sr.page != null ? <Pill label={`jetzt S. ${sr.page + 1} · P. ${(sr.slot ?? 0) + 1}`} tone="good" /> : null}
                    {!sr && n > 0 ? <Pill label={`schon ${n}× in Bindern (von ${i.quantity}×)`} tone="good" /> : null}
                  </View>
                </View>
              </View>
            </Pressable>
          );
        }} />
    </Screen>
  );
}
