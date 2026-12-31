import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { SealedBild } from "../../components/SealedListe";
import { Btn, Chip, Field, H, Panel, Pill, Row, Screen, Stat, Sub, Txt } from "../../components/ui";
import { PriceRow, latestPrices } from "../../lib/data";
import { LANGUAGES, deToIso, eur, isoToDe, setTitle, todayDe } from "../../lib/labels";
import { SEALED_PRODUKT_SELECT, SealedItem, SealedProdukt, ebayVerkauftUrl, kleinanzeigenUrl, mischpreisPasst, sealedArt, sealedCmUrl, sealedPreis, sealedSprachen, SprachPreis, sprachPreise } from "../../lib/sealed";
import { useApp } from "../../lib/session";
import { supabase } from "../../lib/supabase";

const zahl = (s: string) => { const n = Number(s.replace(",", ".")); return s.trim() === "" ? null : Number.isFinite(n) && n >= 0 ? n : NaN; };
const komma = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

// Formular für einen Eintrag (neu oder bearbeiten)
function SealedFormular({ region, start, onSave, onAbbruch }: { region: string | null; start?: SealedItem; onSave: (w: any) => Promise<void>; onAbbruch: () => void }) {
  const sprachen = sealedSprachen(region);
  const [lang, setLang] = useState(start?.language ?? sprachen[0]);
  const [anzahl, setAnzahl] = useState(String(start?.quantity ?? 1));
  const [geschenkt, setGeschenkt] = useState(!!start?.gifted);
  const [preis, setPreis] = useState(komma(start?.purchase_price));
  const [datum, setDatum] = useState(isoToDe(start?.purchased_at));
  const [wert, setWert] = useState(komma(start?.manual_value));
  const [notiz, setNotiz] = useState(start?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const senden = async () => {
    const n = parseInt(anzahl, 10), p = zahl(preis), w = zahl(wert), d = datum.trim() ? deToIso(datum) : null;
    if (!(n >= 1)) return setErr("Anzahl muss mindestens 1 sein.");
    if (Number.isNaN(p) || Number.isNaN(w)) return setErr("Bitte Preise als Zahl eingeben, z. B. 129,90.");
    if (datum.trim() && !d) return setErr("Datum bitte als TT.MM.JJJJ eingeben.");
    setErr(""); setBusy(true);
    try { await onSave({ language: lang, quantity: n, gifted: geschenkt, purchase_price: geschenkt ? null : p, purchased_at: d, manual_value: w, notes: notiz.trim() || null }); }
    catch (e: any) { setErr(e?.message ?? "Speichern hat nicht geklappt"); setBusy(false); }
  };
  return (
    <View>
      <Sub>Sprache</Sub>
      <Row>{sprachen.map((c) => <Chip key={c} label={LANGUAGES.find((l) => l.code === c)?.label ?? c} on={lang === c} onPress={() => setLang(c)} />)}</Row>
      <Field label="Anzahl" value={anzahl} onChangeText={setAnzahl} keyboardType="number-pad" />
      <Sub>Herkunft</Sub>
      <Row><Chip label="Gekauft / getauscht" on={!geschenkt} onPress={() => setGeschenkt(false)} /><Chip label="🎁 Geschenkt" on={geschenkt} onPress={() => setGeschenkt(true)} /></Row>
      {!geschenkt && <Field label="Kaufpreis pro Stück (€)" value={preis} onChangeText={setPreis} keyboardType="decimal-pad" placeholder="optional" />}
      <Field label={geschenkt ? "Geschenkt am (TT.MM.JJJJ)" : "Kaufdatum (TT.MM.JJJJ)"} value={datum} onChangeText={setDatum} placeholder="optional" />
      <Field label="Eigener Wert pro Stück (€)" value={wert} onChangeText={setWert} keyboardType="decimal-pad" placeholder="optional, hat Vorrang vor Cardmarket" />
      <Field label="Notiz" value={notiz} onChangeText={setNotiz} placeholder="optional" />
      {err ? <Sub style={{ color: "#fb7185", marginBottom: 8 }}>{err}</Sub> : null}
      <Btn title="Speichern" onPress={senden} busy={busy} />
      <Btn kind="ghost" title="Abbrechen" onPress={onAbbruch} />
    </View>
  );
}

export default function SealedSeite() {
  const { sealedId } = useLocalSearchParams<{ sealedId: string }>();
  const pid = Number(sealedId);
  const { active } = useApp();
  const router = useRouter();
  const [p, setP] = useState<SealedProdukt | null>(null);
  const [fehlt, setFehlt] = useState("");
  const [px, setPx] = useState<PriceRow | null>(null);
  const [items, setItems] = useState<SealedItem[]>([]);
  const [sp, setSp] = useState<Map<string, SprachPreis> | null>(null);
  const [spr, setSpr] = useState<string | null>(null); // gewählte Sprache in der Preisanzeige
  const [holt, setHolt] = useState(false);
  const [meldung, setMeldung] = useState("");
  const [neu, setNeu] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [zu, setZu] = useState<{ id: string; art: "sold" | "opened"; preis: string; datum: string } | null>(null);

  const laden = useCallback(async () => {
    const [a, b, c, d] = await Promise.all([
      supabase.from("sealed_products").select(SEALED_PRODUKT_SELECT).eq("product_id", pid).maybeSingle(), latestPrices([pid]),
      active ? supabase.from("sealed_items").select("*").eq("collection_id", active.id).eq("product_id", pid).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      sprachPreise([pid]),
    ]);
    if (a.data) setP(a.data as any); else setFehlt(a.error ? `Laden hat nicht geklappt: ${a.error.message}` : "Dieses Produkt gibt es nicht im Katalog.");
    setPx(b.get(pid) ?? null); setItems((c.data ?? []) as any); setSp(d);
  }, [pid, active]);
  useFocusEffect(useCallback(() => { laden(); }, [laden]));

  if (!p) return <Screen><Sub style={{ padding: 16 }}>{fehlt || "Lade …"}</Sub></Screen>;
  const preis = sealedPreis(px), wunsch = items.find((i) => i.status === "wishlist"), sprachen = sealedSprachen(p.region);
  const lang = spr ?? items.find((i) => i.status === "owned" || i.status === "wishlist")?.language ?? sprachen[0], sprache = LANGUAGES.find((l) => l.code === lang), lp = sp?.get(`${pid}|${lang}`);
  const mix = mischpreisPasst(p.region, lang) ? preis : null;
  const wertVon = (i: SealedItem) => (i.manual_value != null ? Number(i.manual_value) : sp?.get(`${pid}|${i.language}`)?.price ?? (mischpreisPasst(p.region, i.language) ? preis : null));
  // Preis genau in dieser Sprache live bei Cardmarket holen
  const holen = async (l: string) => {
    setHolt(true); setMeldung("");
    try {
      const { data, error } = await supabase.functions.invoke("live-sealed-price", { body: { product_id: pid, language: l } });
      if (error) throw new Error(error.message);
      if ((data as any)?.error) throw new Error((data as any).error);
      if ((data as any)?.price == null) setMeldung("In dieser Sprache gibt es gerade kein Angebot auf Cardmarket.");
      setSp(await sprachPreise([pid]));
    } catch (e: any) { setMeldung(`Preis konnte nicht geladen werden: ${e?.message ?? e}`); }
    setHolt(false);
  };
  const pruefen = (error: { message: string } | null) => { if (error) throw new Error(error.message); };
  const anlegen = async (w: any, status: "owned" | "wishlist") => {
    if (!active) throw new Error("Keine Sammlung ausgewählt");
    // Vom Wunschzettel in den Bestand: denselben Eintrag übernehmen
    pruefen((status === "owned" && wunsch ? await supabase.from("sealed_items").update({ ...w, status }).eq("id", wunsch.id) : await supabase.from("sealed_items").insert({ ...w, status, collection_id: active.id, product_id: pid })).error);
    setNeu(false); setSpr(w.language ?? null); await laden();
    if (sp && w.language && !sp.has(`${pid}|${w.language}`)) holen(w.language); // Sprachpreis gleich mitziehen
  };
  const aendern = async (id: string, w: any) => { pruefen((await supabase.from("sealed_items").update(w).eq("id", id)).error); setEdit(null); setZu(null); await laden(); };
  const versuche = (f: Promise<void>) => f.catch((e) => Alert.alert("Hat nicht geklappt", e?.message ?? "Unbekannter Fehler"));
  const loeschen = (i: SealedItem) => Alert.alert("Eintrag löschen?", `${p.name} wird entfernt. Das kann nicht rückgängig gemacht werden.`, [{ text: "Abbrechen", style: "cancel" }, { text: "Löschen", style: "destructive", onPress: () => versuche((async () => { pruefen((await supabase.from("sealed_items").delete().eq("id", i.id)).error); await laden(); })()) }]);
  const abschliessen = () => {
    if (!zu) return;
    const v = zahl(zu.preis), d = deToIso(zu.datum);
    if (Number.isNaN(v)) return Alert.alert("Preis ungültig", "Bitte eine Zahl eingeben, z. B. 129,90");
    if (!d) return Alert.alert("Datum ungültig", "Format: TT.MM.JJJJ");
    versuche(aendern(zu.id, { status: zu.art, closed_at: d, sold_price: zu.art === "sold" ? v : null }));
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: sealedArt(p.art).label }} />
      <ScrollView contentContainerStyle={{ padding: 16, maxWidth: 760, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center" }}><SealedBild p={p} w={240} /></View>
        <Txt bold style={{ fontSize: 22, marginTop: 14 }}>{p.name}</Txt>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          <Pill label={`${sealedArt(p.art).icon} ${sealedArt(p.art).label}`} tone="accent" />
          {p.sets && p.set_id ? <Pressable onPress={() => router.push(`/set/${encodeURIComponent(p.set_id!)}`)}><Pill label={`${setTitle(p.sets)} ›`} tone="accent" /></Pressable> : null}
        </View>
        <H>Marktpreis</H>
        <Panel>
          {sprachen.length > 1 ? <Row>{sprachen.map((c) => <Chip key={c} klein label={LANGUAGES.find((l) => l.code === c)?.label ?? c} on={c === lang} onPress={() => { setSpr(c); setMeldung(""); }} />)}</Row> : null}
          <Txt bold style={{ fontSize: 24 }}>{eur(lp?.price ?? mix)}</Txt>
          <Sub>{lp ? `Günstigstes Angebot auf ${sprache?.label ?? lang}${lp.sample_size ? ` · ${lp.sample_size} Angebote` : ""} · Stand ${new Date(lp.fetched_at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}` : mix != null ? `Vorläufig: Durchschnitt über alle Sprachen. Auf ${sprache?.label ?? lang} kann der Preis deutlich abweichen.` : `Noch kein Preis für ${sprache?.label ?? lang}. Ein Durchschnitt über alle Sprachen wäre hier irreführend.`}</Sub>
          {sp ? <Btn title={`Preis auf ${sprache?.label ?? lang} jetzt holen`} onPress={() => holen(lang)} busy={holt} /> : null}
          {meldung ? <Sub>{meldung}</Sub> : null}
          {px ? <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}><Stat label="Ab (alle Sprachen)" value={eur(px.low)} /><Stat label="Ø 30 Tage (alle Sprachen)" value={eur(px.avg30)} /></View> : null}
          <Btn kind="ghost" title={`Auf Cardmarket ansehen${sprache ? ` (${sprache.label})` : ""}`} onPress={() => Linking.openURL(sealedCmUrl(pid, sprache?.cmId))} />
          <Btn kind="ghost" title="Verkaufte Artikel bei eBay" onPress={() => Linking.openURL(ebayVerkauftUrl(p.name))} />
          <Btn kind="ghost" title="Bei Kleinanzeigen suchen" onPress={() => Linking.openURL(kleinanzeigenUrl(p.name))} />
        </Panel>
        <View style={{ height: 10 }} />
        {neu ? <Panel><H>In die Sammlung</H><SealedFormular region={p.region} start={wunsch} onSave={(w) => anlegen(w, "owned")} onAbbruch={() => setNeu(false)} /></Panel> : (
          <>
            <Btn title={wunsch ? "Gekauft? In die Sammlung übernehmen" : "In die Sammlung"} onPress={() => setNeu(true)} />
            {wunsch ? <Btn kind="ghost" title="Von der Wunschliste entfernen" onPress={() => loeschen(wunsch)} /> : <Btn kind="ghost" title="Auf die Wunschliste" onPress={() => versuche(anlegen({ language: lang, quantity: 1 }, "wishlist"))} />}
          </>
        )}
        {items.some((i) => i.status !== "wishlist") && <H>Deine Einträge</H>}
        {items.filter((i) => i.status !== "wishlist").map((i) => {
          const stk = wertVon(i), g = i.status === "owned" && stk != null && (i.gifted || i.purchase_price != null) ? (Number(stk) - (i.gifted ? 0 : Number(i.purchase_price))) * i.quantity : null;
          return (
            <Panel key={i.id} style={{ marginBottom: 10 }}>
              <Txt bold>{i.quantity}× {LANGUAGES.find((l) => l.code === i.language)?.label ?? i.language}{i.status === "sold" ? " · Verkauft" : i.status === "opened" ? " · Geöffnet" : ""}</Txt>
              <Sub>{i.gifted ? "Geschenkt" : i.purchase_price != null ? `Gekauft für ${eur(i.purchase_price)} je Stück` : "Ohne Kaufpreis"}{i.purchased_at ? ` · ${isoToDe(i.purchased_at)}` : ""}</Sub>
              {i.manual_value != null ? <Sub>Eigener Wert: {eur(i.manual_value)} je Stück</Sub> : null}
              {i.status === "sold" ? <Sub>Verkauft für {eur(i.sold_price)} je Stück{i.closed_at ? ` · ${isoToDe(i.closed_at)}` : ""}</Sub> : i.closed_at ? <Sub>Geöffnet am {isoToDe(i.closed_at)}</Sub> : null}
              {i.notes ? <Sub>{i.notes}</Sub> : null}
              {g != null ? <Row><Pill label={`${g >= 0 ? "+" : ""}${eur(g)}`} tone={g >= 0 ? "good" : "bad"} /></Row> : null}
              {edit === i.id ? <SealedFormular region={p.region} start={i} onSave={(w) => aendern(i.id, w)} onAbbruch={() => setEdit(null)} /> : zu?.id === i.id ? (
                <View style={{ marginTop: 8 }}>
                  <Row><Chip label="Verkauft" on={zu.art === "sold"} onPress={() => setZu({ ...zu, art: "sold" })} /><Chip label="Geöffnet" on={zu.art === "opened"} onPress={() => setZu({ ...zu, art: "opened" })} /></Row>
                  {zu.art === "sold" ? <Field label="Verkaufspreis pro Stück (€)" value={zu.preis} onChangeText={(x) => setZu({ ...zu, preis: x })} keyboardType="decimal-pad" /> : null}
                  <Field label="Datum (TT.MM.JJJJ)" value={zu.datum} onChangeText={(x) => setZu({ ...zu, datum: x })} />
                  {i.quantity > 1 ? <Sub>Gilt für alle {i.quantity} Stück dieses Eintrags.</Sub> : null}
                  <Btn title="Speichern" onPress={abschliessen} /><Btn kind="ghost" title="Abbrechen" onPress={() => setZu(null)} />
                </View>
              ) : (
                <View style={{ marginTop: 6 }}>
                  {i.status === "owned" ? <><Btn kind="ghost" title="Bearbeiten" onPress={() => setEdit(i.id)} /><Btn kind="ghost" title="Verkauft / geöffnet …" onPress={() => setZu({ id: i.id, art: "sold", preis: "", datum: todayDe() })} /></>
                    : <Btn kind="ghost" title="Zurück in den Bestand" onPress={() => versuche(aendern(i.id, { status: "owned", closed_at: null, sold_price: null }))} />}
                  <Btn kind="danger" title="Eintrag löschen" onPress={() => loeschen(i)} />
                </View>
              )}
            </Panel>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
