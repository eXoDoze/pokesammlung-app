import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { AufklappBox, AufklappZeile } from "../../components/Aufklapp";
import { SealedBild } from "../../components/SealedListe";
import { Btn, Chip, Field, H, Panel, Pill, Row, Screen, Stat, Sub, Txt } from "../../components/ui";
import { PriceRow, latestPrices } from "../../lib/data";
import { LANGUAGES, deToIso, eur, isoToDe, setTitle, todayDe } from "../../lib/labels";
import { SEALED_PRODUKT_SELECT, SealedItem, SealedProdukt, SprachPreis, ebayVerkauftUrl, kleinanzeigenUrl, mischpreisPasst, sealedArt, sealedCmUrl, sealedPreis, sealedPreisHolen, sealedSprachen, sprachPreise, zahlAusText } from "../../lib/sealed";
import { useApp } from "../../lib/session";
import { supabase } from "../../lib/supabase";
import { useTheme } from "../../lib/theme";

const sprachName = (c: string) => LANGUAGES.find((l) => l.code === c)?.label ?? c;

export default function SealedSeite() {
  const { sealedId, lang: gewaehlt } = useLocalSearchParams<{ sealedId: string; lang?: string }>();
  const pid = Number(sealedId);
  const { active } = useApp();
  const router = useRouter();
  const t = useTheme();
  const [p, setP] = useState<SealedProdukt | null>(null);
  const [fehlt, setFehlt] = useState("");
  const [px, setPx] = useState<PriceRow | null>(null);
  const [items, setItems] = useState<SealedItem[]>([]);
  const [sp, setSp] = useState<Map<string, SprachPreis> | null>(null);
  const [spr, setSpr] = useState<string | null>(null); // gewählte Sprache in der Preisanzeige
  const [holt, setHolt] = useState<string | null>(null);
  const [meldung, setMeldung] = useState("");
  const [links, setLinks] = useState(false);
  const [wunschBusy, setWunschBusy] = useState(false);
  const [zu, setZu] = useState<{ id: string; n: number; preis: string; datum: string } | null>(null);
  const versucht = useRef(new Set<string>());

  // Preis genau in dieser Sprache live bei Cardmarket holen
  const holen = useCallback(async (l: string) => {
    versucht.current.add(l); setHolt(l); setMeldung("");
    try {
      if ((await sealedPreisHolen(pid, l)) == null) setMeldung(`Auf ${sprachName(l)} gibt es gerade kein Angebot bei Cardmarket.`);
      setSp(await sprachPreise([pid]));
    } catch (e: any) { setMeldung(`Preis konnte nicht geladen werden: ${e?.message ?? e}`); }
    setHolt(null);
  }, [pid]);

  const laden = useCallback(async () => {
    const [a, b, c, d] = await Promise.all([
      supabase.from("sealed_products").select(SEALED_PRODUKT_SELECT).eq("product_id", pid).maybeSingle(), latestPrices([pid]),
      active ? supabase.from("sealed_items").select("*").eq("collection_id", active.id).eq("product_id", pid).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      sprachPreise([pid]),
    ]);
    if (a.data) setP(a.data as any); else setFehlt(a.error ? `Laden hat nicht geklappt: ${a.error.message}` : "Dieses Produkt gibt es nicht im Katalog.");
    const l = (c.data ?? []) as any as SealedItem[];
    setPx(b.get(pid) ?? null); setItems(l); setSp(d);
    // Neuer Eintrag ohne Preis in seiner Sprache: gleich holen (je Sprache nur einmal pro Besuch)
    const offen = d ? l.find((i) => (i.status === "owned" || i.status === "wishlist") && i.manual_value == null && !d.has(`${pid}|${i.language}`) && !versucht.current.has(i.language)) : null;
    if (offen) { setSpr(offen.language); holen(offen.language); }
  }, [pid, active, holen]);
  useFocusEffect(useCallback(() => { laden(); }, [laden]));

  if (!p) return <Screen><Sub style={{ padding: 16 }}>{fehlt || "Lade …"}</Sub></Screen>;
  const preis = sealedPreis(px), wunsch = items.find((i) => i.status === "wishlist"), bestand = items.filter((i) => i.status === "owned"), weg = items.filter((i) => i.status === "sold"), sprachen = sealedSprachen(p.region);
  const lang = spr ?? (gewaehlt && sprachen.includes(gewaehlt) ? gewaehlt : undefined) ?? bestand[0]?.language ?? wunsch?.language ?? sprachen[0], name = sprachName(lang), lp = sp?.get(`${pid}|${lang}`), mix = mischpreisPasst(p.region, lang) ? preis : null;
  const wertVon = (i: SealedItem) => (i.manual_value != null ? Number(i.manual_value) : sp?.get(`${pid}|${i.language}`)?.price ?? (mischpreisPasst(p.region, i.language) ? preis : null));
  const pruefen = (error: { message: string } | null) => { if (error) throw new Error(error.message); };
  const versuche = async (f: () => Promise<void>) => { try { await f(); } catch (e: any) { Alert.alert("Hat nicht geklappt", e?.message ?? "Unbekannter Fehler"); } };
  const wunschUmschalten = async () => {
    setWunschBusy(true);
    await versuche(async () => {
      if (wunsch) pruefen((await supabase.from("sealed_items").delete().eq("id", wunsch.id)).error);
      else if (active) pruefen((await supabase.from("sealed_items").insert({ language: lang, quantity: 1, status: "wishlist", collection_id: active.id, product_id: pid })).error);
      await laden();
    });
    setWunschBusy(false);
  };
  // Verkauft, auch nur ein Teil der Stückzahl: der Rest bleibt im Bestand
  const abschliessen = (i: SealedItem) => versuche(async () => {
    if (!zu) return;
    const v = zahlAusText(zu.preis), d = deToIso(zu.datum);
    if (Number.isNaN(v)) throw new Error("Bitte den Preis als Zahl eingeben, z. B. 129,90.");
    if (!d) throw new Error("Bitte das Datum als TT.MM.JJJJ eingeben.");
    const ende = { status: "sold", closed_at: d, sold_price: v };
    if (zu.n >= i.quantity) pruefen((await supabase.from("sealed_items").update(ende).eq("id", i.id)).error);
    else {
      const { data, error } = await supabase.from("sealed_items").insert({ collection_id: i.collection_id, product_id: i.product_id, language: i.language, quantity: zu.n, purchase_price: i.purchase_price, purchased_at: i.purchased_at, gifted: i.gifted, manual_value: i.manual_value, notes: i.notes, ...ende }).select("id").single();
      pruefen(error);
      const r = await supabase.from("sealed_items").update({ quantity: i.quantity - zu.n }).eq("id", i.id);
      if (r.error) { await supabase.from("sealed_items").delete().eq("id", (data as any).id); throw new Error(r.error.message); } // nichts doppelt zählen
    }
    setZu(null); await laden();
  });
  // Löschen, z. B. weil das Produkt geöffnet wurde. Bei mehreren Stück im Bestand auch nur eins.
  const loeschen = (i: SealedItem) => {
    const weg1 = async () => { pruefen((await supabase.from("sealed_items").update({ quantity: i.quantity - 1 }).eq("id", i.id)).error); await laden(); };
    const alle = async () => { pruefen((await supabase.from("sealed_items").delete().eq("id", i.id)).error); await laden(); };
    const mehrere = i.quantity > 1 && i.status === "owned";
    Alert.alert("Eintrag löschen?", mehrere ? `Du hast ${i.quantity}× ${p.name}. Was soll weg?` : `${p.name} wird entfernt. Das lässt sich nicht rückgängig machen.`, [
      { text: "Abbrechen", style: "cancel" },
      ...(mehrere ? [{ text: "Nur 1 Stück", onPress: () => versuche(weg1) }] : []),
      { text: mehrere ? `Alle ${i.quantity}` : "Löschen", style: "destructive" as const, onPress: () => versuche(alle) },
    ]);
  };
  const bearbeiten = (i: SealedItem) => router.push(`/sealed-hinzufuegen?id=${pid}&item=${i.id}` as any);

  return (
    <Screen>
      <Stack.Screen options={{ title: sealedArt(p.art).label }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, maxWidth: 760, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <SealedBild p={p} w={124} />
          <View style={{ flex: 1 }}>
            <Txt bold style={{ fontSize: 20 }}>{p.name}</Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              <Pill label={sealedArt(p.art).label} tone="accent" />
              {p.sets && p.set_id ? <Pressable onPress={() => router.push(`/set/${encodeURIComponent(p.set_id!)}`)}><Pill label={`${setTitle(p.sets)} ›`} tone="accent" /></Pressable> : null}
            </View>
          </View>
        </View>
        <Panel style={{ marginTop: 14 }}>
          {sprachen.length > 1 ? <Row>{sprachen.map((c) => <Chip key={c} klein label={sprachName(c)} on={c === lang} onPress={() => { setSpr(c); setMeldung(""); }} />)}</Row> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 }}>
            <Txt bold style={{ fontSize: 30, flex: 1 }}>{eur(lp?.price ?? mix)}</Txt>
            {sp ? <Pressable onPress={() => holen(lang)} disabled={!!holt} hitSlop={10} style={{ backgroundColor: t.chip, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}><Txt bold style={{ color: t.accent, fontSize: 13 }}>{holt ? "lädt …" : lp ? "↻ Aktualisieren" : "↻ Preis holen"}</Txt></Pressable> : null}
          </View>
          <Sub>{holt ? `Preis auf ${sprachName(holt)} wird bei Cardmarket geholt, das dauert bis zu einer Minute.`
            : lp ? `Günstigstes Angebot auf ${name} · Stand ${new Date(lp.fetched_at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}`
            : mix != null ? `Vorläufig: Durchschnitt über alle Sprachen. Auf ${name} kann der Preis deutlich abweichen.` : `Noch kein Preis für ${name}.`}</Sub>
          {meldung ? <Sub style={{ color: t.bad }}>{meldung}</Sub> : null}
          <Btn title={bestand.length ? "＋ Weiteres hinzufügen" : wunsch ? "Gekauft? In die Sammlung" : "＋ In die Sammlung"} onPress={() => router.push(`/sealed-hinzufuegen?id=${pid}&lang=${lang}` as any)} />
          <Btn kind="ghost" title={wunsch ? "♥ Auf der Wunschliste (entfernen)" : "♡ Auf die Wunschliste"} onPress={wunschUmschalten} busy={wunschBusy} />
        </Panel>

        {bestand.length > 0 && <H>In deiner Sammlung</H>}
        {bestand.map((i) => {
          const stk = wertVon(i), bez = i.gifted ? 0 : i.purchase_price, g = stk != null && bez != null ? (stk - Number(bez)) * i.quantity : null;
          return (
            <Panel key={i.id} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Txt bold style={{ flex: 1, fontSize: 17 }}>{i.quantity}× {sprachName(i.language)}</Txt>
                <Txt bold style={{ fontSize: 17 }}>{eur(stk != null ? stk * i.quantity : null)}</Txt>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Sub style={{ flex: 1 }}>{i.gifted ? "Geschenkt" : i.purchase_price != null ? `Gekauft für ${eur(i.purchase_price)}${i.quantity > 1 ? " je Stück" : ""}` : "Kein Kaufpreis eingetragen"}{i.purchased_at ? ` · ${isoToDe(i.purchased_at)}` : ""}{i.manual_value != null ? " · eigener Wert" : ""}</Sub>
                {g != null ? <Pill label={`${g >= 0 ? "+" : ""}${eur(g)}`} tone={g >= 0 ? "good" : "bad"} /> : null}
              </View>
              {i.notes ? <Sub>{i.notes}</Sub> : null}
              {zu?.id === i.id ? (
                <View style={{ marginTop: 10 }}>
                  {i.quantity > 1 ? (
                    <><Sub>Wie viele davon?</Sub><Row>{Array.from({ length: Math.min(i.quantity, 10) }, (_, k) => k + 1).map((k) => <Chip key={k} label={k === i.quantity ? `Alle ${k}` : String(k)} on={zu.n === k} onPress={() => setZu({ ...zu, n: k })} />)}{i.quantity > 10 ? <Chip label={`Alle ${i.quantity}`} on={zu.n === i.quantity} onPress={() => setZu({ ...zu, n: i.quantity })} /> : null}</Row></>
                  ) : null}
                  <Field label="Verkaufspreis pro Stück (€)" value={zu.preis} onChangeText={(x) => setZu({ ...zu, preis: x })} keyboardType="decimal-pad" placeholder="optional" />
                  <Field label="Verkauft am (TT.MM.JJJJ)" value={zu.datum} onChangeText={(x) => setZu({ ...zu, datum: x })} />
                  <Btn title="Als verkauft speichern" onPress={() => abschliessen(i)} />
                  <Btn kind="ghost" title="Abbrechen" onPress={() => setZu(null)} />
                </View>
              ) : (
                <Row>
                  <Chip label="✎ Bearbeiten" onPress={() => bearbeiten(i)} />
                  <Chip label="Verkauft" onPress={() => setZu({ id: i.id, n: 1, preis: "", datum: todayDe() })} />
                </Row>
              )}
              {zu?.id !== i.id ? <Btn kind="danger" title="Eintrag löschen" onPress={() => loeschen(i)} /> : null}
            </Panel>
          );
        })}

        {weg.length > 0 && <H>Verkauft</H>}
        {weg.map((i) => (
          <Panel key={i.id} style={{ marginBottom: 10 }}>
            <Txt bold>{i.quantity}× {sprachName(i.language)}</Txt>
            <Sub>Verkauft{i.sold_price != null ? ` für ${eur(i.sold_price)}${i.quantity > 1 ? " je Stück" : ""}` : ""}{i.closed_at ? ` am ${isoToDe(i.closed_at)}` : ""}</Sub>
            <Row>
              <Chip label="Zurück in den Bestand" onPress={() => versuche(async () => { pruefen((await supabase.from("sealed_items").update({ status: "owned", closed_at: null, sold_price: null }).eq("id", i.id)).error); await laden(); })} />
              <Chip label="✎ Bearbeiten" onPress={() => bearbeiten(i)} />
            </Row>
            <Btn kind="danger" title="Eintrag löschen" onPress={() => loeschen(i)} />
          </Panel>
        ))}

        <AufklappBox>
          <AufklappZeile title="Mehr Preise und Links" sub="Cardmarket, eBay, Kleinanzeigen" open={links} onPress={() => setLinks(!links)} last />
          {links ? (
            <View style={{ padding: 16, paddingTop: 0 }}>
              {px ? <><Sub>Über alle Sprachen zusammen:</Sub><View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}><Stat label="Günstigstes" value={eur(px.low)} /><Stat label="Ø 7 Tage" value={eur(px.avg7)} /><Stat label="Ø 30 Tage" value={eur(px.avg30)} /></View></> : null}
              <Btn kind="ghost" title={`Cardmarket (${name})`} onPress={() => Linking.openURL(sealedCmUrl(pid, LANGUAGES.find((l) => l.code === lang)?.cmId))} />
              <Btn kind="ghost" title="eBay: verkaufte Artikel" onPress={() => Linking.openURL(ebayVerkauftUrl(p.name))} />
              <Btn kind="ghost" title="Bei Kleinanzeigen suchen" onPress={() => Linking.openURL(kleinanzeigenUrl(p.name))} />
            </View>
          ) : null}
        </AufklappBox>
      </ScrollView>
    </Screen>
  );
}
