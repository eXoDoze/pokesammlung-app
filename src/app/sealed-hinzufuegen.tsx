import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { SealedBild } from "../components/SealedListe";
import { ZielSammlung } from "../components/ZielSammlung";
import { Btn, Chip, Field, Panel, Row, Screen, Sub, Txt } from "../components/ui";
import { LANGUAGES, deToIso, isoToDe } from "../lib/labels";
import { SEALED_PRODUKT_SELECT, SealedItem, SealedProdukt, sealedArt, sealedPreisHolen, sealedSprachen, zahlAusText } from "../lib/sealed";
import { useApp } from "../lib/session";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";

const komma = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

// Sealed-Produkt hinzufügen (?id=Produkt&lang=de) oder einen Eintrag bearbeiten (?id=Produkt&item=Eintrag).
// Liegt das Produkt auf der Wunschliste der Zielsammlung, wird dieser Eintrag in den Bestand übernommen.
export default function SealedHinzufuegen() {
  // lang: von der Produktseite (die holt den Preis selbst), vor: in der Suche gewählte Sprache
  const { id, lang: vorgabe, vor, item: itemId } = useLocalSearchParams<{ id: string; lang?: string; vor?: string; item?: string }>();
  const pid = Number(id);
  const { active, collections } = useApp();
  const router = useRouter();
  const t = useTheme();
  const [ziel, setZiel] = useState<string | null>(null);
  const target = collections.find((c) => c.id === (ziel ?? active?.id)) ?? active;
  const [p, setP] = useState<SealedProdukt | null>(null);
  const [alt, setAlt] = useState<SealedItem | null>(null);
  const [lang, setLang] = useState(vorgabe ?? vor ?? "");
  const [anzahl, setAnzahl] = useState("1");
  const [geschenkt, setGeschenkt] = useState(false);
  const [preis, setPreis] = useState("");
  const [datum, setDatum] = useState("");
  const [wert, setWert] = useState("");
  const [notiz, setNotiz] = useState("");
  const [mehr, setMehr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let da = true;
    (async () => {
      const [a, b] = await Promise.all([
        supabase.from("sealed_products").select(SEALED_PRODUKT_SELECT).eq("product_id", pid).maybeSingle(),
        itemId ? supabase.from("sealed_items").select("*").eq("id", itemId).maybeSingle() : Promise.resolve({ data: null, error: null }),
      ]);
      if (!da) return;
      if (!a.data || (itemId && !b.data)) { setErr("Laden hat nicht geklappt. Bitte zurückgehen und noch einmal versuchen."); return; }
      const x = b.data as SealedItem | null;
      if (x) {
        setAlt(x); setLang(x.language); setAnzahl(String(x.quantity)); setGeschenkt(x.gifted); setPreis(komma(x.purchase_price)); setDatum(isoToDe(x.purchased_at)); setWert(komma(x.manual_value)); setNotiz(x.notes ?? "");
        setMehr(!!(x.purchased_at || x.manual_value != null || x.notes));
      } else { const s = sealedSprachen((a.data as any).region); setLang((l) => (s.includes(l) ? l : s[0])); }
      setP(a.data as any);
    })();
    return () => { da = false; };
  }, [pid, itemId]);

  if (!p) return <Screen><Sub style={{ padding: 16 }}>{err || "Lade …"}</Sub></Screen>;
  const n = parseInt(anzahl, 10) || 0;
  const speichern = async () => {
    const kp = zahlAusText(preis), w = zahlAusText(wert), d = datum.trim() ? deToIso(datum) : null;
    if (n < 1) return setErr("Die Anzahl muss mindestens 1 sein.");
    if (Number.isNaN(kp) || Number.isNaN(w)) return setErr("Bitte Preise als Zahl eingeben, z. B. 129,90.");
    if (datum.trim() && !d) return setErr("Das Datum bitte als TT.MM.JJJJ eingeben.");
    if (!target) return setErr("Keine Sammlung gewählt.");
    setErr(""); setBusy(true);
    const werte = { language: lang, quantity: n, gifted: geschenkt, purchase_price: geschenkt ? null : kp, purchased_at: d, manual_value: w, notes: notiz.trim() || null };
    try {
      let r;
      if (alt) r = await supabase.from("sealed_items").update(werte).eq("id", alt.id);
      else {
        const wunsch = await supabase.from("sealed_items").select("id").eq("collection_id", target.id).eq("product_id", pid).eq("status", "wishlist").limit(1);
        if (wunsch.error) throw new Error(wunsch.error.message);
        const wid = (wunsch.data as any[])?.[0]?.id;
        r = wid ? await supabase.from("sealed_items").update({ ...werte, status: "owned" }).eq("id", wid) : await supabase.from("sealed_items").insert({ ...werte, status: "owned", collection_id: target.id, product_id: pid });
      }
      if (r.error) throw new Error(r.error.message);
      // Über das ＋ in der Liste hinzugefügt: Preis dieser Sprache im Hintergrund holen (die Produktseite macht das sonst selbst)
      if (!alt && !vorgabe && w == null) sealedPreisHolen(pid, lang).catch(() => {});
      if (!alt) Alert.alert("Hinzugefügt", `${n}× ${p.name} liegt jetzt in „${target.name}“.`);
      if (router.canGoBack()) router.back(); else router.replace(`/sealed/${pid}` as any);
    } catch (e: any) { setErr(`Speichern hat nicht geklappt: ${e?.message ?? e}`); setBusy(false); }
  };
  const loeschen = () => Alert.alert("Eintrag löschen?", `${p.name} wird aus der Sammlung entfernt. Das lässt sich nicht rückgängig machen.`, [
    { text: "Abbrechen", style: "cancel" },
    { text: "Löschen", style: "destructive", onPress: async () => { const { error } = await supabase.from("sealed_items").delete().eq("id", alt!.id); if (error) setErr(error.message); else router.back(); } },
  ]);
  const Stufe = (icon: "remove" | "add", f: () => void, aus?: boolean) => (
    <Pressable onPress={f} disabled={aus} accessibilityLabel={icon === "add" ? "Eins mehr" : "Eins weniger"} style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: t.chip, alignItems: "center", justifyContent: "center", opacity: aus ? 0.4 : 1 }}><Ionicons name={icon} size={22} color={t.text} /></Pressable>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: alt ? "Eintrag bearbeiten" : "Zur Sammlung hinzufügen" }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, maxWidth: 760, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <Panel>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center", marginBottom: 14 }}>
            <SealedBild p={p} w={64} />
            <View style={{ flex: 1 }}><Txt bold style={{ fontSize: 17 }}>{p.name}</Txt><Sub>{sealedArt(p.art).label}</Sub></View>
          </View>
          {!alt ? <ZielSammlung value={ziel} onChange={setZiel} /> : null}
          <Sub>Sprache</Sub>
          <Row>{sealedSprachen(p.region).map((c) => <Chip key={c} label={LANGUAGES.find((l) => l.code === c)?.label ?? c} on={lang === c} onPress={() => setLang(c)} />)}</Row>
          <Sub style={{ marginTop: 8 }}>Anzahl</Sub>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 4, marginBottom: 12 }}>
            {Stufe("remove", () => setAnzahl(String(Math.max(1, n - 1))), n <= 1)}
            <Txt bold style={{ fontSize: 22, minWidth: 36, textAlign: "center" }}>{n}</Txt>
            {Stufe("add", () => setAnzahl(String(n + 1)))}
          </View>
          <Row><Chip label="Gekauft / getauscht" on={!geschenkt} onPress={() => setGeschenkt(false)} /><Chip label="🎁 Geschenkt" on={geschenkt} onPress={() => setGeschenkt(true)} /></Row>
          {!geschenkt ? <Field label="Kaufpreis pro Stück (€)" value={preis} onChangeText={setPreis} keyboardType="decimal-pad" placeholder="optional" /> : null}
          <Pressable onPress={() => setMehr(!mehr)} hitSlop={8} style={{ paddingVertical: 10 }}><Txt bold style={{ color: t.accent }}>{mehr ? "Weniger Angaben ▴" : "Datum, eigener Wert, Notiz ▾"}</Txt></Pressable>
          {mehr ? (
            <>
              <Field label={geschenkt ? "Geschenkt am (TT.MM.JJJJ)" : "Kaufdatum (TT.MM.JJJJ)"} value={datum} onChangeText={setDatum} placeholder="optional" />
              <Field label="Eigener Wert pro Stück (€)" value={wert} onChangeText={setWert} keyboardType="decimal-pad" placeholder="optional, hat Vorrang vor Cardmarket" />
              <Field label="Notiz" value={notiz} onChangeText={setNotiz} placeholder="optional" />
            </>
          ) : null}
          {err ? <Sub style={{ color: t.bad, marginBottom: 8 }}>{err}</Sub> : null}
          <Btn title={alt ? "Speichern" : "Hinzufügen"} onPress={speichern} busy={busy} />
          {alt ? <Btn kind="danger" title="Eintrag löschen" onPress={loeschen} /> : null}
        </Panel>
      </ScrollView>
    </Screen>
  );
}
