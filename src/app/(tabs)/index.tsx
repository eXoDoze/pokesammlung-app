import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { AufklappBox, AufklappZeile } from "../../components/Aufklapp";
import { CardTags } from "../../components/CardTags";
import { Empty, H, Panel, Pill, Screen, Segmented, Stat, Sub, Thumb, Txt } from "../../components/ui";
import { HistDay, collectionHistory, fetchItems, itemPriceChange, valuesForItems, verlaufVerlaesslich } from "../../lib/data";
import { bereinigeName, cardName, cardTags, eur, isoToDe, pct } from "../../lib/labels";
import { fetchSealed, sealedSumme, sealedWerte, verlaufMitSealed } from "../../lib/sealed";
import { useApp } from "../../lib/session";
import { supabase } from "../../lib/supabase";
import { useTheme } from "../../lib/theme";

type Mover = { kind: string; card_id: string; name_en: string | null; image_url: string | null; price_then: number; price_now: number; change_pct: number; aus_verlauf?: boolean; variant_label?: string | null; rarity?: string | null; price_trend?: number | null; cardmarket_product_id?: number | null; condition?: string; is_graded?: boolean; grading_company?: string; grade?: number; then_at?: string; now_at?: string };

function MoverList({ rows, own, collectionId, tage = 7 }: { rows: Mover[]; own?: boolean; collectionId?: string; tage?: number }) {
  const t = useTheme();
  const router = useRouter();
  // Meine Sammlung: direkt in die Sammlungskarte springen, Gesamtmarkt: allgemeine Kartenseite
  const oeffne = async (r: Mover) => {
    const karte = `/card/${encodeURIComponent(r.card_id)}`;
    if (!own || !collectionId) { router.push((r.cardmarket_product_id ? `${karte}?produkt=${r.cardmarket_product_id}` : karte) as any); return; }
    const { data } = await supabase.from("collection_items").select("id, condition, is_graded, grading_company, grade").eq("collection_id", collectionId).eq("card_id", r.card_id).eq("status", "owned");
    const l = (data ?? []) as any[];
    const treffer = l.find((x) => (r.is_graded ? x.is_graded && x.grading_company === r.grading_company && x.grade === r.grade : !x.is_graded && x.condition === r.condition)) ?? l[0];
    router.push((treffer ? `/item/${treffer.id}` : karte) as any);
  };
  if (!rows.length) return <Empty text={own ? "Noch keine Daten: Zustandspreise brauchen zwei Messzeitpunkte im gewählten Zeitraum." : "Noch keine Daten."} />;
  return (
    <Panel style={{ padding: 6 }}>
      {rows.map((r, i) => (
        <Pressable key={r.card_id + i + (r.condition ?? "")} onPress={() => oeffne(r)}
          style={{ flexDirection: "row", alignItems: "center", padding: 8, gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: t.line }}>
          <Thumb uri={r.image_url} w={40} />
          <View style={{ flex: 1 }}>
            <Txt bold numberOfLines={1}>{bereinigeName(r.name_en)}</Txt>
            {!own ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {/* "Holo" weglassen, wenn schon ein genauerer Typ (Full Art, SIR, Tag Team …) angezeigt wird */}
                {(r.variant_label ? r.variant_label.split(" · ") : [])
                  .filter((v) => !(v === "Holo" && cardTags({ name_en: r.name_en, rarity: r.rarity }).some((t) => ["tagteam", "sir", "ir", "hyper", "megahyper", "secret", "fullart", "vmax", "vstar"].includes(t.key))))
                  .map((v) => <Pill key={v} label={v} />)}
                <CardTags card={{ name_en: r.name_en, rarity: r.rarity }} />
              </View>
            ) : null}
            <Sub>{own && r.condition ? `${r.is_graded ? `${r.grading_company} ${r.grade}` : r.condition} · ` : ""}{!own ? (r.aus_verlauf === false ? "Ø 30 → Ø 7 Tage: " : `Ø ${tage} Tage: `) : ""}{eur(r.price_then)} → {eur(r.price_now)}</Sub>
          </View>
          <Pill label={pct(r.change_pct)} tone={r.change_pct >= 0 ? "good" : "bad"} />
        </Pressable>
      ))}
    </Panel>
  );
}

type GV = { id: string; name: string; image_url: string | null; paid: number; now: number; diff: number; change: number | null };
function GewinnListe({ rows, days }: { rows: GV[]; days: number }) {
  const t = useTheme();
  const router = useRouter();
  if (!rows.length) return <Sub style={{ padding: 16 }}>Keine Karten in dieser Liste.</Sub>;
  return (
    <View style={{ paddingHorizontal: 10, paddingBottom: 6 }}>
      {rows.map((r, i) => (
        <Pressable key={r.id} onPress={() => router.push(`/item/${r.id}` as any)}
          style={{ flexDirection: "row", alignItems: "center", padding: 8, gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: t.line }}>
          <Thumb uri={r.image_url} w={40} />
          <View style={{ flex: 1 }}>
            <Txt bold numberOfLines={1}>{r.name}</Txt>
            <Sub>Gekauft {eur(r.paid)} → jetzt {eur(r.now)}{r.change != null ? ` · ${days} Tage: ${r.change >= 0 ? "+" : ""}${eur(r.change)}` : ""}</Sub>
          </View>
          <Pill label={`${r.diff >= 0 ? "+" : ""}${eur(r.diff)}`} tone={r.diff >= 0 ? "good" : "bad"} />
        </Pressable>
      ))}
    </View>
  );
}

export default function Start() {
  const { active } = useApp();
  const [days, setDays] = useState(7);
  const [sum, setSum] = useState<{ count: number; invested: number; value: number; pricedValue: number; missing: number; own: number; manual: number; verkaufN: number; verkaufWert: number; sealedN: number; sealedWert: number } | null>(null);
  const [market, setMarket] = useState<Mover[]>([]);
  const [own, setOwn] = useState<Mover[]>([]);
  const [busy, setBusy] = useState(false);
  const [gv, setGv] = useState<GV[]>([]);
  const [offen, setOffen] = useState<"mover" | "markt" | "gewinn" | "verlust" | null>("mover");
  const [sel, setSel] = useState<number | null>(null);
  const [chartW, setChartW] = useState(0);
  const [hist, setHist] = useState<HistDay[]>([]);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      if (active) {
        const items = await fetchItems(active.id);
        const vals = await valuesForItems(items);
        let invested = 0, pricedValue = 0, value = 0, missing = 0, count = 0, ownPrice = 0, manual = 0, verkaufN = 0, verkaufWert = 0;
        for (const i of items) {
          count += i.quantity;
          if (i.zum_verkauf) { verkaufN += i.quantity; verkaufWert += (vals.get(i.id)?.price ?? 0) * i.quantity; }
          if (i.purchase_price != null) invested += i.purchase_price * i.quantity;
          const v = vals.get(i.id);
          if (v && (i.purchase_price != null || i.self_pulled || i.gifted)) pricedValue += v.price * i.quantity;
          if (v) { value += v.price * i.quantity; if (v.kind === "zustand") ownPrice += 1; if (v.kind === "eigen") manual += 1; } else missing += 1;
        }
        // Sealed-Produkte zählen beim Sammlungswert, bei "Investiert" und bei Gewinn/Verlust mit
        const sealed = await fetchSealed(active.id).catch(() => []);
        const sWerte = await sealedWerte(sealed), s = sealedSumme(sealed, sWerte);
        value += s.wert; invested += s.investiert; pricedValue += s.wertMitKosten;
        setSum({ count, invested, pricedValue, value, missing, own: ownPrice, manual, verkaufN, verkaufWert, sealedN: s.n, sealedWert: s.wert });
        const ch = await itemPriceChange(items.filter((i) => i.purchase_price != null), days);
        // Gewinn/Verlust = derselbe Wert wie auf der Kartenseite (Wert minus Kaufpreis); die Veränderung im Zeitraum kommt aus der prozentualen Marktpreisänderung
        setGv(items.filter((i) => i.purchase_price != null && vals.get(i.id)).map((i) => {
          const now = vals.get(i.id)!.price * i.quantity;
          const c = ch.get(i.id);
          const change = c && verlaufVerlaesslich([c.then, c.now], now) ? now - now * (c.then / c.now) : null;
          return { id: i.id, name: `${i.quantity > 1 ? `${i.quantity}× ` : ""}${cardName(i.cards)}`, image_url: i.cards.image_url, paid: Number(i.purchase_price) * i.quantity, now, diff: now - Number(i.purchase_price) * i.quantity, change };
        }));
        // Balken = Wert der heutigen Sammlung, Linie = Gewinn/Verlust; an allen Tagen dieselben Karten
        setHist(await verlaufMitSealed(await collectionHistory(items, vals, 14, 7), sealed, sWerte));
        const o = await supabase.rpc("collection_movers", { p_collection: active.id, p_days: days, p_limit: 5 });
        setOwn((o.data ?? []) as Mover[]);
      }
      const m = await supabase.rpc("market_movers", { p_days: days, p_limit: 5, p_min_price: 5 });
      setMarket((m.data ?? []) as Mover[]);
    } catch {
      // Offline oder Serverfehler: die zuletzt angezeigten Werte bleiben stehen (nach unten ziehen lädt neu)
    } finally { setBusy(false); }
  }, [active, days]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  const t = useTheme();
  const router = useRouter();
  // Pille unter dem Sammlungswert: Wert aller Karten minus Investiert; Kachel „Gewinn/Verlust“: nur Karten mit Kaufpreis
  const diffAll = sum ? sum.value - sum.invested : 0;
  const diff = sum ? sum.pricedValue - sum.invested : 0;

  // Skala: zeigt mindestens 10 % Spannweite, damit kleine Schwankungen nicht wie ein Absturz aussehen
  const skala = (werte: number[]) => {
    if (!werte.length) return { lo: 0, hi: 0 };
    const min = Math.min(...werte), max = Math.max(...werte), fehlt = Math.max(0, Math.abs(max) * 0.1 - (max - min)) / 2;
    return { lo: min - fehlt, hi: max + fehlt };
  };
  const { lo, hi } = skala(hist.map((h) => h.value));
  const { lo: pLo, hi: pHi } = skala(hist.map((h) => h.profit));
  const lineY = (v: number) => (pHi === pLo ? 28 : 56 - ((v - pLo) / (pHi - pLo)) * 48);
  const GAP = 3;
  const barH = (v: number) => 10 + (hi === lo ? 28 : ((v - lo) / (hi - lo)) * 44);
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16, maxWidth: 760, width: "100%", alignSelf: "center" }} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
        <Sub>{active ? active.name : "Keine Sammlung"}</Sub>
        {sum && (
          <Panel style={{ marginTop: 8, borderColor: t.accent + "88" }}>
            <Sub>Sammlungswert</Sub>
            <Txt bold style={{ fontSize: 36, marginTop: 2, letterSpacing: -0.5 }}>{eur(sum.value)}</Txt>
            <View style={{ flexDirection: "row", marginBottom: 12 }}>
              <Pill tone={diffAll >= 0 ? "good" : "bad"} label={`${diffAll >= 0 ? "▲" : "▼"} ${eur(Math.abs(diffAll))} zum eingesetzten Geld`} />
            </View>
            {hist.length >= 2 ? (
              <View>
                <View style={{ height: 64, position: "relative" }} onLayout={(e) => setChartW(e.nativeEvent.layout.width)}>
                  <View style={{ flexDirection: "row", alignItems: "flex-end", height: 64, gap: GAP }}>
                    {hist.map((h, k) => (
                      <Pressable key={h.date} onPressIn={() => setSel(k)} onPressOut={() => setSel(null)} style={{ flex: 1, height: 64, justifyContent: "flex-end" }}>
                        <View style={{ borderRadius: 3, backgroundColor: sel === k || (sel == null && k === hist.length - 1) ? t.accent : t.accent2 + "99", height: barH(h.value) }} />
                      </Pressable>
                    ))}
                  </View>
                  {chartW > 0 && (() => {
                    const w = (chartW - GAP * (hist.length - 1)) / hist.length;
                    const pts = hist.map((h, k) => ({ x: k * (w + GAP) + w / 2, y: lineY(h.profit) }));
                    return (
                      <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: chartW, height: 64 }}>
                        {pts.slice(1).map((pt, k) => {
                          const q = pts[k], len = Math.hypot(pt.x - q.x, pt.y - q.y), ang = Math.atan2(pt.y - q.y, pt.x - q.x);
                          return <View key={k} style={{ position: "absolute", left: (q.x + pt.x) / 2 - len / 2, top: (q.y + pt.y) / 2 - 1, width: len, height: 2, borderRadius: 1, backgroundColor: t.text + "cc", transform: [{ rotate: `${ang}rad` }] }} />;
                        })}
                        {pts.map((pt, k) => <View key={k} style={{ position: "absolute", left: pt.x - 3, top: pt.y - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: t.text }} />)}
                      </View>
                    );
                  })()}
                </View>
                <Sub style={{ marginTop: 6 }}>{sel != null && hist[sel] ? `${isoToDe(hist[sel].date)}: Wert ${eur(hist[sel].value)} · Gewinn/Verlust ${eur(hist[sel].profit)}` : `Preisverlauf deiner heutigen Karten, letzte ${hist.length} Stände. Balken: Wert, Linie: Gewinn/Verlust (Balken gedrückt halten für die Werte)`}</Sub>
              </View>
            ) : (
              <Sub>Der Verlauf erscheint nach dem zweiten Tag mit Preisen.</Sub>
            )}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
              <Pressable onPress={() => router.push("/bestand" as any)} style={{ flex: 1 }}>
                <Stat label="Karten ›" value={String(sum.count)} />
              </Pressable>
              <Pressable onPress={() => router.push("/investiert" as any)} style={{ flex: 1 }}>
                <Stat label="Investiert ›" value={eur(sum.invested)} />
              </Pressable>
              <Pressable onPress={() => router.push("/investiert" as any)} style={{ flex: 1 }}>
                <Stat label="Gewinn/Verlust ›" value={eur(diff)} color={diff >= 0 ? t.good : t.bad} />
              </Pressable>
            </View>
            {sum.sealedN > 0 && (
              <Pressable onPress={() => router.push("/sealed-bestand" as any)} style={{ marginTop: 10 }}>
                <Sub>📦 Sealed: {sum.sealedN} {sum.sealedN === 1 ? "Produkt" : "Produkte"}, {eur(sum.sealedWert)} (im Sammlungswert enthalten) ›</Sub>
              </Pressable>
            )}
            {sum.verkaufN > 0 && (
              <Pressable onPress={() => router.push("/bestand?filter=verkauf" as any)} style={{ marginTop: 10 }}>
                <Sub>🏷️ Zum Verkauf: {sum.verkaufN} {sum.verkaufN === 1 ? "Karte" : "Karten"}, {eur(sum.verkaufWert)} (im Sammlungswert enthalten) ›</Sub>
              </Pressable>
            )}
            <Sub style={{ marginTop: 10 }}>
              {sum.own} Einträge mit Zustandspreis, übrige mit Marktwert (Cardmarket-Trend).
              {sum.manual > 0 ? ` ${sum.manual} mit selbst gesetztem Wert.` : ""}{sum.missing > 0 ? ` ${sum.missing} ohne Preis, nicht in der Summe.` : ""}
            </Sub>
          </Panel>
        )}
        <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
          {([["scan", "Scannen", "/scan"], ["ribbon", "Mastersets", "/mastersets"], ["search", "Suchen", "/suche"], ["albums", "Sammlung", "/bestand"]] as const).map(([ic, label, href]) => (
            <Pressable key={label} onPress={() => router.push(href as any)}
              style={{ flex: 1, backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 16, paddingVertical: 12, alignItems: "center", gap: 4 }}>
              <Ionicons name={ic} size={22} color={t.accent} />
              <Text style={{ color: t.text, fontSize: 12, fontWeight: "700" }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ marginTop: 18 }}>
          <Segmented value={String(days)} onChange={(v) => setDays(Number(v))} options={[{ value: "7", label: "7 Tage" }, { value: "30", label: "30 Tage" }]} />
        </View>
        <AufklappBox>
          <AufklappZeile title="Top-Mover: Meine Sammlung" sub={`Preisänderung der letzten ${days} Tage`} open={offen === "mover"} onPress={() => setOffen(offen === "mover" ? null : "mover")} />
          {offen === "mover" && (
            <View style={{ padding: 10 }}>
              <MoverList rows={own} own collectionId={active?.id} />
            </View>
          )}
          <AufklappZeile title="Top-Mover: Gesamtmarkt" sub={`Preisänderung der letzten ${days} Tage`} open={offen === "markt"} onPress={() => setOffen(offen === "markt" ? null : "markt")} />
          {offen === "markt" && (
            <View style={{ padding: 10 }}>
              <Sub style={{ marginBottom: 8 }}>Veränderung des Cardmarket-Durchschnittspreises (Ø 7 bzw. 30 Tage, wie auf der Kartenseite), alle Zustände gemischt, Karten ab 5 €.</Sub>
              <MoverList rows={market} tage={days} />
            </View>
          )}
          <AufklappZeile title="Top-Investments: Gewinner" sub="Karten mit dem größten Gewinn zum Kaufpreis" open={offen === "gewinn"} onPress={() => setOffen(offen === "gewinn" ? null : "gewinn")} />
          {offen === "gewinn" && <GewinnListe days={days} rows={gv.filter((r) => r.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 10)} />}
          <AufklappZeile title="Top-Investments: Verlierer" sub="Karten mit dem größten Verlust zum Kaufpreis" open={offen === "verlust"} onPress={() => setOffen(offen === "verlust" ? null : "verlust")} last />
          {offen === "verlust" && <GewinnListe days={days} rows={gv.filter((r) => r.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 10)} />}
        </AufklappBox>
      </ScrollView>
    </Screen>
  );
}
