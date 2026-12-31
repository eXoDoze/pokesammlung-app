import { Stack, useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Empty, Field, Panel, Pill, Screen, Segmented, Stat, Sub, Thumb, Txt } from "../components/ui";
import { SealedBild } from "../components/SealedListe";
import { Item, Value, fetchItems, valuesForItems } from "../lib/data";
import { cardName, conditionLabel, eur, isoToDe, setTitle } from "../lib/labels";
import { SealedItem, SealedWert, fetchSealed, sealedWerte } from "../lib/sealed";
import { useApp } from "../lib/session";
import { useTheme } from "../lib/theme";

export default function InvestedScreen() {
  const { active } = useApp();
  const router = useRouter();
  const t = useTheme();
  const [items, setItems] = useState<Item[] | null>(null);
  const [vals, setVals] = useState<Map<string, Value>>(new Map());
  const [sealed, setSealed] = useState<SealedItem[]>([]);
  const [sWerte, setSWerte] = useState<Map<string, SealedWert>>(new Map());
  const [sort, setSort] = useState("paid");
  const [q, setQ] = useState("");

  useFocusEffect(useCallback(() => {
    if (!active) return;
    (async () => {
      const all = await fetchItems(active.id, ["owned", "sold"]);
      const list = all.filter((i) => i.purchase_price != null || i.self_pulled || i.gifted);
      const s = (await fetchSealed(active.id, ["owned", "sold"]).catch(() => [])).filter((i) => i.purchase_price != null || i.gifted);
      setSWerte(await sealedWerte(s.filter((i) => i.status === "owned"))); setSealed(s);
      setItems(list);
      const offen = list.filter((i) => i.status !== "sold");
      setVals(offen.length ? await valuesForItems(offen) : new Map());
    })();
  }, [active]));

  // Alle Einträge mit Kosten und heutigem Wert bzw. Erlös; Summen hängen nicht von der Suche ab
  const alle = useMemo(() => (items ?? []).map((i) => {
    const paid = i.self_pulled || i.gifted ? 0 : Number(i.purchase_price) * i.quantity;
    const v = vals.get(i.id);
    const now = i.status === "sold" ? (i.sold_price != null ? i.sold_price * i.quantity : null) : v ? v.price * i.quantity : null;
    return { i, paid, now, diff: now != null ? now - paid : null };
  }), [items, vals]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const r = alle.filter(({ i }) => !s || [i.cards.name_en, i.cards.name_de, i.cards.name_ja, i.cards.number, i.cards.sets?.name_de, i.cards.sets?.name_en].some((x) => x?.toLowerCase().includes(s)));
    r.sort((a, b) =>
      sort === "diff_asc" ? (a.diff ?? 1e12) - (b.diff ?? 1e12)
      : sort === "diff_desc" ? (b.diff ?? -1e12) - (a.diff ?? -1e12)
      : b.paid - a.paid);
    return r;
  }, [alle, sort, q]);

  const sZeilen = useMemo(() => sealed.map((i) => {
    const paid = i.gifted ? 0 : Number(i.purchase_price) * i.quantity, w = sWerte.get(i.id);
    const now = i.status === "sold" ? (i.sold_price != null ? Number(i.sold_price) * i.quantity : null) : w ? w.price * i.quantity : null;
    return { i, paid, now, diff: now != null ? now - paid : null };
  }), [sealed, sWerte]);

  const summe = (l: { paid: number; now: number | null }[]) => {
    const priced = l.filter((r) => r.now != null);
    const now = priced.reduce((s, r) => s + (r.now ?? 0), 0);
    return { n: l.length, ohne: l.length - priced.length, paid: l.reduce((s, r) => s + r.paid, 0), now, diff: now - priced.reduce((s, r) => s + r.paid, 0) };
  };
  const bestand = summe([...alle.filter((r) => r.i.status !== "sold"), ...sZeilen.filter((r) => r.i.status !== "sold")]);
  const verkauft = summe([...alle.filter((r) => r.i.status === "sold"), ...sZeilen.filter((r) => r.i.status === "sold")]);

  return (
    <Screen>
      <Stack.Screen options={{ title: "Investiert" }} />
      <ScrollView contentContainerStyle={{ padding: 16, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        {items === null && <Sub>Lade …</Sub>}
        {items && items.length === 0 && sealed.length === 0 && <Empty text="Noch keine Karte mit Kaufpreis. Trage beim Eintrag einen Kaufpreis ein." />}
        {items && (items.length > 0 || sealed.length > 0) && (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Stat label="Investiert" value={eur(bestand.paid)} />
              <Stat label="Aktueller Wert" value={eur(bestand.now)} />
              <Stat label="Gewinn/Verlust" value={eur(bestand.diff)} color={bestand.diff >= 0 ? t.good : t.bad} />
            </View>
            <Sub style={{ marginTop: 8 }}>Bestand: {bestand.n} Einträge mit Kaufpreis, selbst gezogen oder geschenkt{bestand.ohne ? ` · ${bestand.ohne} ohne aktuellen Preis (nicht in Wert und Gewinn/Verlust)` : ""}.</Sub>
            {verkauft.n > 0 && (
              <>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                  <Stat label="Einkauf" value={eur(verkauft.paid)} />
                  <Stat label="Erlös" value={eur(verkauft.now)} />
                  <Stat label="Gewinn/Verlust" value={eur(verkauft.diff)} color={verkauft.diff >= 0 ? t.good : t.bad} />
                </View>
                <Sub style={{ marginTop: 8 }}>Verkauft: {verkauft.n} Einträge mit Kaufpreis, selbst gezogen oder geschenkt{verkauft.ohne ? ` · ${verkauft.ohne} ohne Verkaufspreis` : ""}.</Sub>
              </>
            )}
            <View style={{ marginTop: 10 }}>
              <Field label="" value={q} onChangeText={setQ} placeholder="Karte suchen: Name, Nummer oder Set" />
              <Segmented value={sort} onChange={setSort} options={[{ value: "paid", label: "Kaufpreis" }, { value: "diff_asc", label: "Verlust zuerst" }, { value: "diff_desc", label: "Gewinn zuerst" }]} />
            </View>
            {rows.length === 0 && <Sub style={{ marginTop: 10 }}>Keine Karte gefunden.</Sub>}
            <Panel style={{ marginTop: 10 }}>
              {rows.map(({ i, paid, now, diff }) => (
                <Pressable key={i.id} onPress={() => router.push(`/item/${i.id}` as any)} style={{ flexDirection: "row", gap: 12, paddingVertical: 8, alignItems: "center" }}>
                  <Thumb uri={i.cards.image_url} w={44} />
                  <View style={{ flex: 1 }}>
                    <Txt bold numberOfLines={1}>{i.quantity > 1 ? `${i.quantity}× ` : ""}{cardName(i.cards)}</Txt>
                    <Sub numberOfLines={1}>{setTitle(i.cards.sets as any)}{i.cards.number ? ` · #${i.cards.number}` : ""} · {i.is_graded ? `${i.grading_company} ${i.grade}` : conditionLabel(i.condition)} · {i.language.toUpperCase()}</Sub>
                    <Sub numberOfLines={1}>{i.self_pulled ? "Selbst gezogen · Kosten 0 €" : i.gifted ? "Geschenkt · Kosten 0 €" : `Gekauft für ${eur(Number(i.purchase_price))}${i.quantity > 1 ? ` je Stück (${eur(paid)})` : ""}`}{i.purchased_at ? ` · ${isoToDe(i.purchased_at)}` : ""}{i.status === "sold" ? ` · verkauft ${isoToDe(i.closed_at)}` : ""}</Sub>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    {i.status === "sold" ? <Pill label="Verkauft" tone="good" /> : null}
                    <Txt bold>{now != null ? eur(now) : "–"}</Txt>
                    {diff != null ? <Pill label={`${diff >= 0 ? "+" : ""}${eur(diff)}`} tone={diff >= 0 ? "good" : "bad"} /> : null}
                  </View>
                </Pressable>
              ))}
            </Panel>
            {sZeilen.length > 0 && !q.trim() && (
              <Panel style={{ marginTop: 10 }}>
                <Txt bold>📦 Sealed</Txt>
                {sZeilen.map(({ i, paid, now, diff }) => (
                  <Pressable key={i.id} onPress={() => router.push(`/sealed/${i.product_id}` as any)} style={{ flexDirection: "row", gap: 12, paddingVertical: 8, alignItems: "center" }}>
                    <SealedBild p={i.sealed_products} w={44} />
                    <View style={{ flex: 1 }}>
                      <Txt bold numberOfLines={2}>{i.quantity > 1 ? `${i.quantity}× ` : ""}{i.sealed_products.name}</Txt>
                      <Sub>{i.gifted ? "Geschenkt · Kosten 0 €" : `Gekauft für ${eur(paid)}`}</Sub>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      {i.status === "sold" ? <Pill label="Verkauft" tone="good" /> : null}
                      <Txt bold>{now != null ? eur(now) : "–"}</Txt>
                      {diff != null ? <Pill label={`${diff >= 0 ? "+" : ""}${eur(diff)}`} tone={diff >= 0 ? "good" : "bad"} /> : null}
                    </View>
                  </Pressable>
                ))}
              </Panel>
            )}
            <Sub style={{ marginTop: 8 }}>Antippen öffnet den Eintrag, dort kannst du den Kaufpreis prüfen und ändern.</Sub>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
