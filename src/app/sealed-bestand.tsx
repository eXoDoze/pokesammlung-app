import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { SealedBild } from "../components/SealedListe";
import { Btn, Empty, Field, Pill, Screen, Segmented, Stat, Sub, Txt } from "../components/ui";
import { eur, isoToDe } from "../lib/labels";
import { SealedItem, SealedWert, fetchSealed, sealedArt, sealedSumme, sealedWerte } from "../lib/sealed";
import { useApp } from "../lib/session";
import { useTheme } from "../lib/theme";

// Eigene Sealed-Produkte: Bestand sowie verkaufte und geöffnete
export default function SealedBestand() {
  const { active } = useApp();
  const router = useRouter();
  const t = useTheme();
  const [ansicht, setAnsicht] = useState<"owned" | "zu">("owned");
  const [items, setItems] = useState<SealedItem[]>([]);
  const [werte, setWerte] = useState<Map<string, SealedWert>>(new Map());
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");

  const laden = useCallback(async () => {
    if (!active) return;
    setBusy(true); setErr("");
    try { const l = await fetchSealed(active.id, ansicht === "owned" ? ["owned"] : ["sold", "opened"]); setWerte(await sealedWerte(l)); setItems(l); }
    catch (e: any) { setErr(e?.message ?? "Laden hat nicht geklappt"); }
    finally { setBusy(false); }
  }, [active, ansicht]);
  useFocusEffect(useCallback(() => { laden(); }, [laden]));

  const liste = useMemo(() => { const w = q.trim().toLowerCase().split(/\s+/); return items.filter((i) => w.every((x) => `${i.sealed_products.name} ${sealedArt(i.sealed_products.art).label} ${i.sealed_products.sets?.name_de ?? ""}`.toLowerCase().includes(x))); }, [items, q]);
  const s = sealedSumme(items, werte), gewinn = s.wertMitKosten - s.investiert;

  return (
    <Screen>
      <FlatList data={liste} keyExtractor={(i) => i.id} contentContainerStyle={{ padding: 16, maxWidth: 760, width: "100%", alignSelf: "center" }} refreshControl={<RefreshControl refreshing={busy} onRefresh={laden} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 10 }}>
            <Segmented value={ansicht} onChange={(v) => setAnsicht(v as "owned" | "zu")} options={[{ value: "owned", label: "Bestand" }, { value: "zu", label: "Verkauft & geöffnet" }]} />
            {ansicht === "owned" && items.length > 0 && (
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <Stat label="Wert" value={eur(s.wert)} /><Stat label="Investiert" value={eur(s.investiert)} /><Stat label="Gewinn/Verlust" value={eur(gewinn)} color={gewinn >= 0 ? t.good : t.bad} />
              </View>
            )}
            <View style={{ marginTop: 10 }}>{items.length > 5 ? <Field label="" value={q} onChangeText={setQ} placeholder="In meinen Sealed-Produkten suchen" /> : null}</View>
            <Btn kind="ghost" title="Sealed-Produkt suchen und hinzufügen" onPress={() => router.push("/sealed-suche" as any)} />
          </View>
        }
        ListEmptyComponent={<Empty text={busy ? "Lade …" : err || (ansicht === "owned" ? "Noch keine Sealed-Produkte. Suche oben ein Display, eine Box oder einen Booster und füge es hinzu." : "Noch nichts verkauft oder geöffnet.")} />}
        renderItem={({ item: i }) => {
          const w = werte.get(i.id), kosten = i.gifted ? 0 : i.purchase_price;
          const jetzt = i.status === "sold" ? (i.sold_price != null ? Number(i.sold_price) * i.quantity : null) : i.status === "opened" ? null : w ? w.price * i.quantity : null;
          const g = jetzt != null && kosten != null ? jetzt - Number(kosten) * i.quantity : null;
          return (
            <Pressable onPress={() => router.push(`/sealed/${i.product_id}` as any)} style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 18, padding: 12, marginBottom: 10 }}>
              <SealedBild p={i.sealed_products} w={64} />
              <View style={{ flex: 1 }}>
                <Txt bold numberOfLines={2}>{i.quantity > 1 ? `${i.quantity}× ` : ""}{i.sealed_products.name}</Txt>
                <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                  <Pill label={sealedArt(i.sealed_products.art).label} tone="accent" /><Pill label={i.language.toUpperCase()} />
                  {i.gifted ? <Pill label="🎁 geschenkt" tone="good" /> : null}
                  {i.status !== "owned" ? <Pill label={`${i.status === "sold" ? "Verkauft" : "Geöffnet"}${i.closed_at ? ` ${isoToDe(i.closed_at)}` : ""}`} /> : null}
                </View>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Txt bold>{eur(jetzt)}</Txt>
                {i.status === "owned" ? <Sub>{!w ? "Preis folgt" : w.quelle === "eigen" ? "von Hand" : w.quelle === "sprache" ? `ab, ${i.language.toUpperCase()}` : "Ø alle Sprachen"}</Sub> : null}
                {g != null ? <Pill label={`${g >= 0 ? "+" : ""}${eur(g)}`} tone={g >= 0 ? "good" : "bad"} /> : null}
              </View>
            </Pressable>
          );
        }} />
    </Screen>
  );
}
