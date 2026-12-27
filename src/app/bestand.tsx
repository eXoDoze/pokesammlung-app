import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View, useWindowDimensions } from "react-native";
import { BOOSTER_ICON, CardImg, Chip, Dropdown, Empty, Field, Pill, Row, Screen, Segmented, Sub, Thumb } from "../components/ui";
import { Item, Value, fetchItems, valuesForItems } from "../lib/data";
import { FINISH_LABEL, cardName, conditionLabel, eur, isoToDe, setTitle, stampLabel } from "../lib/labels";
import { useApp } from "../lib/session";
import { useTheme } from "../lib/theme";
import { supabase } from "../lib/supabase";
import { Binder, fetchBinders } from "../lib/binder";

export default function Bestand() {
  const params = useLocalSearchParams<{ view?: string; filter?: string }>();
  const { active } = useApp();
  const router = useRouter();
  const t = useTheme();
  const [items, setItems] = useState<Item[]>([]);
  const [vals, setVals] = useState<Map<string, Value>>(new Map());
  const [levels, setLevels] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [priceFilter, setPriceFilter] = useState<"alle" | "ohne_zustand" | "ohne_kauf" | "verkauf">(params.filter === "verkauf" ? "verkauf" : "alle");
  const [binderFilter, setBinderFilter] = useState<string>("alle"); // alle | keiner | irgendeiner | <Binder-ID>
  const [binders, setBinders] = useState<Binder[]>([]);
  const [inBinders, setInBinders] = useState<Map<string, Set<string>>>(new Map()); // Sammlungseintrag -> Binder-IDs
  const [layout, setLayout] = useState<"liste" | "raster">("liste");
  const [sort, setSort] = useState<"standard" | "az" | "za" | "preis_auf" | "preis_ab">("standard");
  const { width: winW } = useWindowDimensions();
  const GCOLS = 3, GGAP = 10;
  const gridW = Math.floor((Math.min(winW, 760) - 32 - GGAP * (GCOLS - 1)) / GCOLS);
  const [view, setView] = useState<"owned" | "closed">(params.view === "closed" ? "closed" : "owned");

  const load = useCallback(async () => {
    if (!active) return;
    setBusy(true);
    try {
      const it = await fetchItems(active.id, view === "owned" ? ["owned"] : ["sold", "traded"]);
      setItems(it); setVals(await valuesForItems(it));
      if (view === "owned") {
        // In welchen Bindern liegt welche Karte?
        try {
          setBinders(await fetchBinders(active.id));
          const parts: string[][] = [];
          for (let k = 0; k < it.length; k += 100) parts.push(it.slice(k, k + 100).map((x) => x.id));
          const res = await Promise.all(parts.map((p) => supabase.from("binder_slots").select("item_id,binder_id").in("item_id", p).limit(5000)));
          const m = new Map<string, Set<string>>();
          for (const r of res) for (const x of (r.data ?? []) as { item_id: string; binder_id: string }[]) { if (!m.has(x.item_id)) m.set(x.item_id, new Set()); m.get(x.item_id)!.add(x.binder_id); }
          setInBinders(m);
        } catch { /* ohne Binder-Info weiter */ }
      }
      // Level der Karten nachladen (steht nicht in der Sammlungsabfrage)
      const ids = [...new Set(it.map((x) => x.card_id))];
      const lv: Record<string, string> = {};
      for (let k = 0; k < ids.length; k += 100) {
        const { data } = await supabase.from("cards").select("id,level").in("id", ids.slice(k, k + 100));
        for (const r of (data ?? []) as any[]) if (r.level) lv[r.id] = String(r.level);
      }
      setLevels(lv);
    } finally { setBusy(false); }
  }, [active, view]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const out = items.filter((i) => {
      if (view === "owned" && priceFilter !== "alle") {
        const v = vals.get(i.id);
        if (priceFilter === "ohne_zustand" && v?.kind === "zustand") return false;
        if (priceFilter === "verkauf" && !i.zum_verkauf) return false;
        if (priceFilter === "ohne_kauf" && (i.purchase_price != null || i.self_pulled || i.gifted)) return false;
      }
      if (view === "owned" && binderFilter !== "alle") {
        const b = inBinders.get(i.id);
        if (binderFilter === "keiner" && (b?.size || i.zum_verkauf)) return false; // Verkaufskarten kommen nie in einen Binder
        if (binderFilter === "irgendeiner" && !b?.size) return false;
        if (binderFilter !== "keiner" && binderFilter !== "irgendeiner" && !b?.has(binderFilter)) return false;
      }
      return !s || [i.cards.name_en, i.cards.name_de, i.cards.name_ja, i.cards.number, i.cards.sets?.name_de, i.cards.sets?.name_en].some((x) => x?.toLowerCase().includes(s));
    });
    if (sort === "standard") return out;
    // Sortierung: Preis = der in der Zeile angezeigte Betrag (Preis x Anzahl, bei Verkauften der Erlös); Einträge ohne Preis stehen immer am Ende
    const amount = (i: Item): number => {
      if (view === "closed") return i.sold_price != null ? i.sold_price * i.quantity : 0;
      const v = vals.get(i.id); return v ? v.price * i.quantity : 0;
    };
    const name = (i: Item) => cardName(i.cards) || "";
    return [...out].sort((a, b) => {
      if (sort === "az" || sort === "za") { const c = name(a).localeCompare(name(b), "de", { sensitivity: "base", numeric: true }); return sort === "az" ? c : -c; }
      const pa = amount(a), pb = amount(b);
      if (pa === pb) return name(a).localeCompare(name(b), "de", { sensitivity: "base", numeric: true });
      return sort === "preis_auf" ? pa - pb : pb - pa;
    });
  }, [items, q, vals, view, priceFilter, sort, binderFilter, inBinders]);
  const noPriceCount = useMemo(() => items.filter((i) => vals.get(i.id)?.kind !== "zustand").length, [items, vals]);
  const noPurchaseCount = useMemo(() => items.filter((i) => i.purchase_price == null && !i.self_pulled && !i.gifted).length, [items]);

  const verkaufCount = useMemo(() => items.filter((i) => i.zum_verkauf).length, [items]);
  const noBinderCount = useMemo(() => items.filter((i) => !i.zum_verkauf && !inBinders.get(i.id)?.size).length, [items, inBinders]);

  const sum = useMemo(() => {
    let cnt = 0, value = 0, gain = 0, gainN = 0, plan = 0, planN = 0;
    for (const i of list) {
      cnt += i.quantity;
      if (view === "closed") {
        if (i.sold_price != null) {
          value += i.sold_price * i.quantity;
          const c = i.self_pulled || i.gifted ? 0 : i.purchase_price;
          if (i.status === "sold" && c != null) { gain += (i.sold_price - c) * i.quantity; gainN += i.quantity; }
        }
        continue;
      }
      const v = vals.get(i.id); if (v) value += v.price * i.quantity;
      if (i.zum_verkauf && i.verkaufspreis_geplant != null) { plan += i.verkaufspreis_geplant * i.quantity; planN += i.quantity; }
    }
    return { cnt, value, gain, gainN, plan, planN };
  }, [list, vals, view]);

  return (
    <Screen>
      <View style={{ padding: 16, paddingBottom: 4, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        <View style={{ marginBottom: 10 }}>
          <Segmented value={view} onChange={(v) => setView(v as "owned" | "closed")} options={[{ value: "owned", label: "Bestand" }, { value: "closed", label: "Verkauft & getauscht" }]} />
        </View>
        <View style={{ marginBottom: 10 }}>
          <Segmented value={layout} onChange={(v) => setLayout(v as "liste" | "raster")} options={[{ value: "liste", label: "Liste" }, { value: "raster", label: "Raster" }]} />
        </View>
        {view === "owned" && (
          <Row>
            <Chip label="Alle" on={priceFilter === "alle"} onPress={() => setPriceFilter("alle")} />
            <Chip label={`🏷️ Zum Verkauf (${verkaufCount})`} on={priceFilter === "verkauf"} onPress={() => setPriceFilter("verkauf")} />
            <Chip label={`Ohne Zustandspreise (${noPriceCount})`} on={priceFilter === "ohne_zustand"} onPress={() => setPriceFilter("ohne_zustand")} />
            <Chip label={`Ohne Kaufpreis (${noPurchaseCount})`} on={priceFilter === "ohne_kauf"} onPress={() => setPriceFilter("ohne_kauf")} />
          </Row>
        )}
        {view === "owned" && binders.length > 0 && (
          <Row>
            {binders.map((b) => <Chip key={b.id} label={b.name} on={binderFilter === b.id} onPress={() => setBinderFilter(binderFilter === b.id ? "alle" : b.id)} />)}
            <Chip label={`In keinem Binder (${noBinderCount})`} on={binderFilter === "keiner"} onPress={() => setBinderFilter(binderFilter === "keiner" ? "alle" : "keiner")} />
          </Row>
        )}
        <View style={{ flexDirection: "row", marginBottom: 8 }}>
          <Dropdown label="Sortierung" value={sort} onChange={(v) => setSort(v as typeof sort)} options={[
            { value: "standard", label: "Standard" }, { value: "az", label: "A–Z" }, { value: "za", label: "Z–A" },
            { value: "preis_auf", label: "Preis aufsteigend" }, { value: "preis_ab", label: "Preis absteigend" }]} />
        </View>
        <Field label="" value={q} onChangeText={setQ} placeholder="In meiner Sammlung suchen: Name, Nummer oder Set" />
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
          <Sub>{sum.cnt} Karten · {list.length} Einträge{view === "closed" ? " · Erlös" : ""}</Sub>
          <Text style={{ color: t.text, fontWeight: "800", fontSize: 13 }}>{eur(sum.value)}</Text>
        </View>
        {view === "owned" && priceFilter === "verkauf" && sum.planN > 0 && (
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
            <Sub>Geplanter Erlös ({sum.planN} Karten mit Verkaufspreis)</Sub>
            <Text style={{ color: t.text, fontWeight: "800", fontSize: 13 }}>{eur(sum.plan)}</Text>
          </View>
        )}
        {view === "closed" && sum.gainN > 0 && (
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
            <Sub>Gewinn/Verlust ({sum.gainN} Karten mit bekanntem Einkaufspreis)</Sub>
            <Text style={{ color: sum.gain >= 0 ? t.good : t.bad, fontWeight: "800", fontSize: 13 }}>{sum.gain >= 0 ? "+" : ""}{eur(sum.gain)}</Text>
          </View>
        )}
      </View>
      <FlatList data={list} keyExtractor={(i) => i.id} key={layout} numColumns={layout === "raster" ? GCOLS : 1}
        columnWrapperStyle={layout === "raster" ? { gap: GGAP, marginBottom: GGAP } : undefined}
        contentContainerStyle={{ padding: 16, paddingTop: 4, maxWidth: 760, width: "100%", alignSelf: "center" }}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}
        ListEmptyComponent={<Empty text={view === "closed" ? "Noch nichts verkauft oder getauscht." : "Noch nichts in der Sammlung. Suche ein Pokémon oder öffne ein Set."} />}
        renderItem={({ item: i }) => {
          const v = vals.get(i.id);
          const cost = i.self_pulled || i.gifted ? 0 : i.purchase_price;
          const profit = i.status === "sold" || i.status === "traded"
            ? (i.status === "sold" && i.sold_price != null && cost != null ? (i.sold_price - cost) * i.quantity : null)
            : v && (i.self_pulled || i.gifted) ? v.price * i.quantity : v && i.purchase_price != null ? (v.price - i.purchase_price) * i.quantity : null;
          const setName = setTitle(i.cards.sets as any);
          if (layout === "raster") {
            return (
              <Pressable onPress={() => router.push(`/item/${i.id}`)} style={{ width: gridW }}>
                <View>
                  <CardImg uri={i.cards.image_url} width={gridW} height={Math.round(gridW * 1.4)} label={cardName(i.cards)} radius={8} />
                  {i.quantity > 1 && (
                    <View style={{ position: "absolute", top: 4, left: 4, backgroundColor: t.accent, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
                      <Text style={{ color: t.accentText, fontSize: 11, fontWeight: "800" }}>{i.quantity}×</Text>
                    </View>
                  )}
                  {i.zum_verkauf && view === "owned" && (
                    <View style={{ position: "absolute", top: 4, right: 4, backgroundColor: "rgba(11,8,32,0.85)", borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2 }}><Text style={{ fontSize: 12 }}>🏷️</Text></View>
                  )}
                  <View style={{ position: "absolute", bottom: 4, right: 4, backgroundColor: "rgba(11,8,32,0.85)", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                    <Text style={{ color: t.text, fontSize: 11, fontWeight: "800" }}>{i.status === "sold" ? (i.sold_price != null ? eur(i.sold_price * i.quantity) : "–") : v ? eur(v.price * i.quantity) : "–"}</Text>
                  </View>
                </View>
                <Text numberOfLines={1} style={{ color: t.text, fontSize: 11.5, fontWeight: "700", marginTop: 4 }}>{cardName(i.cards)}</Text>
                <Text numberOfLines={1} style={{ color: t.sub, fontSize: 10.5 }}>{i.is_graded ? `${i.grading_company} ${i.grade}` : conditionLabel(i.condition)} · {i.language.toUpperCase()}</Text>
              </Pressable>
            );
          }
          return (
            <Pressable onPress={() => router.push(`/item/${i.id}`)} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: "row", gap: 12, backgroundColor: t.card, borderRadius: 18, padding: 12, borderColor: t.line, borderWidth: 1 }}>
                <Thumb uri={i.cards.image_url} w={58} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: t.text, fontSize: 15, fontWeight: "800" }}>{i.quantity > 1 ? `${i.quantity}× ` : ""}{cardName(i.cards)}</Text>
                  <Text numberOfLines={1} style={{ color: t.sub, fontSize: 12, marginTop: 1 }}>{setName}{i.cards.number ? ` · #${i.cards.number}` : ""}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                    <Pill label={FINISH_LABEL[i.finish] ?? i.finish} />
                    <Pill label={i.is_graded ? `${i.grading_company} ${i.grade}` : conditionLabel(i.condition)} tone="accent" />
                    <Pill label={i.language.toUpperCase()} />
                    {levels[i.card_id] ? <Pill label={`Lv.${levels[i.card_id]}`} /> : null}
                    {i.self_pulled ? <Pill icon={BOOSTER_ICON} label="selbst gezogen" tone="good" /> : null}
                    {i.gifted ? <Pill label="🎁 geschenkt" tone="good" /> : null}
                    {i.zum_verkauf && view === "owned" ? <Pill label={`🏷️ Zum Verkauf${i.verkaufspreis_geplant != null ? ` · ${eur(i.verkaufspreis_geplant)}` : ""}`} tone="accent" /> : null}
                    {i.is_first_edition ? <Pill label="1st Edition" tone="accent" /> : null}
                    {i.is_shadowless ? <Pill label="Shadowless" /> : null}
                    {view === "owned" && binders.length > 0 && !i.zum_verkauf && !inBinders.get(i.id)?.size ? <Pill label="in keinem Binder" /> : null}
                    {stampLabel(i.stamp) ? <Pill label={stampLabel(i.stamp)} /> : null}
                  </View>
                </View>
                <View style={{ alignItems: "flex-end", justifyContent: "center", minWidth: 74 }}>
                  {i.status && i.status !== "owned"
                    ? <Pill label={i.status === "sold" ? "Verkauft" : "Getauscht"} tone={i.status === "sold" ? "good" : "accent"} />
                    : null}
                  <Text style={{ color: t.text, fontSize: 15, fontWeight: "800" }}>{i.status === "sold" ? (i.sold_price != null ? eur(i.sold_price * i.quantity) : "–") : v ? eur(v.price * i.quantity) : "–"}</Text>
                  <Text style={{ color: t.sub, fontSize: 10.5, marginTop: 1 }}>{i.status === "sold" ? isoToDe(i.closed_at) : v?.kind === "eigen" ? "von Hand" : v?.kind === "zustand" ? "Zustand" : v?.kind === "ab" ? "Ab-Preis" : v?.kind === "markt" ? "Ø-Preis" : "kein Preis"}</Text>
                  {profit != null && <Text style={{ color: profit >= 0 ? t.good : t.bad, fontSize: 12, fontWeight: "700", marginTop: 3 }}>{profit >= 0 ? "+" : ""}{eur(profit)}</Text>}
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
