import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Linking, Pressable, RefreshControl, View } from "react-native";
import { AufklappBox, AufklappZeile } from "../components/Aufklapp";
import { EbayFeedback, ebayBewerten } from "../components/EbayFeedback";
import { Btn, Chip, Empty, Field, Pill, Row, Screen, Sub, Thumb, Txt } from "../components/ui";
import { LANGUAGES, cardmarketUrl, cmLanguage, conditionLabel, eur, isFirstEd, reverseAusblenden, reverseFilterApplies, variantLabel, variantLabels } from "../lib/labels";
import { sealedCmUrl } from "../lib/sealed";
import { useApp } from "../lib/session";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";

type Eintrag = { condition: string; language: string; finish: string; is_first_edition: boolean; variant_id: string | null; cards: { set_id: string; cardmarket_url: string | null; card_variants: { id: string; finish: string; subtype: string | null; stamps: string[] | null; cardmarket_product_id: number | null; cm_version: number | null; version_name: string | null }[] } };
type Meldung = {
  schluessel: string; variant_id: string | null; sprache: string | null; // Version und Sprache des gefundenen Angebots
  zustand: string | null; angebote: number | null; collection_items: Eintrag | null;
  id: string; art: "ebay_wunsch" | "ebay_schnaeppchen" | "preisfall" | "guenstiges_angebot"; titel: string; text: string | null; urteil: string | null; preis: number | null; versand: number | null; vergleich: number | null; vergleich_quelle: string | null;
  max_gebot: number | null; auktion: boolean; gebote: number | null; endet_am: string | null; hinweise: string[] | null; bild_url: string | null; url: string | null; card_id: string | null; item_id: string | null; sealed_id: number | null; product_id: number | null; gelesen_am: string | null; geprueft_am: string; created_at: string;
};
type Einst = { ebay_wunsch: boolean; preisfall: boolean; preisfall_prozent: number; schnaeppchen: boolean; schnaeppchen_ab_wert: number; schnaeppchen_bis_preis: number };
const STANDARD: Einst = { ebay_wunsch: true, preisfall: true, preisfall_prozent: 15, schnaeppchen: false, schnaeppchen_ab_wert: 100, schnaeppchen_bis_preis: 60 };
const ART: Record<Meldung["art"], string> = { ebay_wunsch: "eBay · Wunschliste", ebay_schnaeppchen: "eBay · Schnäppchen", preisfall: "Preisfall", guenstiges_angebot: "Cardmarket-Angebot" };
const URTEIL: Record<string, { label: string; tone: "good" | "accent" | "bad" | "muted" }> = { schnaeppchen: { label: "🔥 Schnäppchen", tone: "good" }, gut: { label: "✅ Guter Preis", tone: "good" }, ok: { label: "🟡 In Ordnung", tone: "accent" }, zu_teuer: { label: "❌ Zu teuer", tone: "bad" } };
const version = (i: Eintrag, vid: string | null) => { const vs = i.cards.card_variants, v = vs.find((x) => x.id === (vid ?? i.variant_id)); return v ? variantLabels(vs).get(v.id) ?? variantLabel(v) : variantLabel({ finish: i.finish }); };
const wann = (iso: string) => new Date(iso).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const rest = (iso: string) => { const m = Math.round((new Date(iso).getTime() - Date.now()) / 60000); return m <= 0 ? "beendet" : m < 60 ? `endet in ${m} Min.` : `endet in ${Math.floor(m / 60)} Std. ${m % 60} Min.`; };

export default function Benachrichtigungen() {
  const { session } = useApp();
  const router = useRouter();
  const t = useTheme();
  const nutzer = session?.user.id;
  const [rows, setRows] = useState<Meldung[]>([]);
  const [pfade, setPfade] = useState<Map<number, string>>(new Map()); // Produktnummer -> Adresse der Cardmarket-Seite
  const [busy, setBusy] = useState(true);
  const [fehler, setFehler] = useState("");
  const [filter, setFilter] = useState<"alle" | "ebay" | "cm">("alle");
  const [offen, setOffen] = useState(false);
  const [e, setE] = useState<Einst>(STANDARD);
  const [text, setText] = useState({ pf: "15", ab: "100", bis: "60" });
  const [speichert, setSpeichert] = useState(false);
  const [fbOffen, setFbOffen] = useState<string | null>(null); // Angebot, zu dem gerade Feedback gegeben wird
  const [gelobt, setGelobt] = useState<string[]>([]);

  const [lernOffen, setLernOffen] = useState(false);
  const [lernen, setLernen] = useState<{ id: number; am: string; feedback: number; zusammenfassung: string }[]>([]); // Auswertungen des eigenen Feedbacks
  const laden = useCallback(async () => {
    if (!nutzer) return;
    setBusy(true);
    const [m, s, a] = await Promise.all([
      supabase.from("benachrichtigungen").select("*, collection_items(condition,language,finish,is_first_edition,variant_id,cards(set_id,cardmarket_url,card_variants(id,finish,subtype,stamps,cardmarket_product_id,cm_version,version_name)))").order("created_at", { ascending: false }).limit(300),
      supabase.from("benachrichtigung_einstellungen").select("*").eq("user_id", nutzer).maybeSingle(),
      supabase.from("schnaeppchen_auswertungen").select("id,am,feedback,zusammenfassung").eq("user_id", nutzer).order("am", { ascending: false }).limit(5),
    ]);
    if (!a.error) setLernen((a.data ?? []) as any);
    setFehler(m.error ? `Laden hat nicht geklappt: ${m.error.message}` : "");
    if (!m.error) {
      const l = (m.data ?? []) as any as Meldung[], ids = [...new Set(l.filter((r) => !r.sealed_id && r.product_id).map((r) => Number(r.product_id)))].slice(0, 200);
      setRows(l);
      if (ids.length) { const p = await supabase.from("cm_liste").select("product_id,product_url").in("product_id", ids); setPfade(new Map(((p.data ?? []) as any[]).filter((x) => x.product_url).map((x) => [Number(x.product_id), String(x.product_url)]))); }
    }
    const x = (s.data as Einst | null) ?? STANDARD;
    setE(x); setText({ pf: String(x.preisfall_prozent), ab: String(x.schnaeppchen_ab_wert), bis: String(x.schnaeppchen_bis_preis) });
    setBusy(false);
  }, [nutzer]);
  useFocusEffect(useCallback(() => { laden(); }, [laden]));

  const aktuell = useMemo(() => rows.filter((r) => !r.endet_am || new Date(r.endet_am).getTime() > Date.now()), [rows]); // beendete Auktionen ausblenden
  const liste = useMemo(() => aktuell.filter((r) => filter === "alle" || (filter === "ebay") === r.art.startsWith("ebay")), [aktuell, filter]);
  const neu = aktuell.filter((r) => !r.gelesen_am).length;

  const gelesen = async (ids: string[]) => {
    if (!ids.length) return;
    const jetzt = new Date().toISOString();
    setRows((r) => r.map((x) => (ids.includes(x.id) ? { ...x, gelesen_am: x.gelesen_am ?? jetzt } : x)));
    for (let k = 0; k < ids.length; k += 100) await supabase.from("benachrichtigungen").update({ gelesen_am: jetzt }).in("id", ids.slice(k, k + 100));
  };
  const oeffnen = async (r: Meldung) => {
    gelesen([r.id]);
    const i = r.collection_items, vs = i?.cards.card_variants ?? [], v = vs.find((x) => x.id === (r.variant_id ?? i?.variant_id)), andere = !!v && v.id !== i?.variant_id; // andere: Wunsch mit mehreren Versionen
    // Cardmarket sortiert nach Preis: mit Version, Sprache und Zustand als Filter steht das gemeldete Angebot ganz oben
    const ziel = r.url ?? (r.sealed_id ? sealedCmUrl(r.sealed_id, LANGUAGES.find((l) => l.code === (r.schluessel ?? "").split(":")[2])?.cmId)
      : cardmarketUrl(i ? { productId: r.product_id, pfad: pfade.get(Number(r.product_id)), languageCode: cmLanguage(i.cards.set_id, r.sprache ?? i.language), condition: i.condition, reverse: reverseFilterApplies(andere ? v!.finish : i.finish, vs), ohneReverse: reverseAusblenden(v, vs), firstEd: andere ? isFirstEd(v!.subtype, v!.stamps) : i.is_first_edition } : { productId: r.product_id }));
    if (ziel) Linking.openURL(ziel);
  };
  const karte = (r: Meldung) => { gelesen([r.id]); router.push((r.sealed_id ? `/sealed/${r.sealed_id}` : r.item_id ? `/item/${r.item_id}?bearbeiten=1` : `/card/${encodeURIComponent(r.card_id ?? "")}`) as any); };
  const entfernen = async (r: Meldung, bewertet = false) => {
    // Angebot merken, sonst meldet es die nächste Prüfung gleich wieder (ein gelobtes Angebot behält sein Lob)
    if (!bewertet && !gelobt.includes(r.id)) { try { await ebayBewerten(r, "ausgeblendet"); } catch { /* Entfernen soll trotzdem gehen */ } }
    setRows((l) => l.filter((x) => x.id !== r.id)); await supabase.from("benachrichtigungen").delete().eq("id", r.id); };
  const speichern = async () => {
    const z = (s: string) => Number(s.replace(",", ".")), pf = Math.round(z(text.pf)), ab = z(text.ab), bis = z(text.bis);
    if (!(pf >= 5 && pf <= 80)) return Alert.alert("Bitte prüfen", "Preisfall: Bitte einen Wert zwischen 5 und 80 Prozent eingeben.");
    if (!(ab >= 20) || !(bis > 0) || bis >= ab) return Alert.alert("Bitte prüfen", "Schnäppchen: Der Höchstpreis muss kleiner sein als der Mindestwert, und der Mindestwert mindestens 20 €.");
    setSpeichert(true);
    const { error } = await supabase.from("benachrichtigung_einstellungen").upsert({ ...e, user_id: nutzer, preisfall_prozent: pf, schnaeppchen_ab_wert: ab, schnaeppchen_bis_preis: bis });
    setSpeichert(false);
    if (error) return Alert.alert("Speichern hat nicht geklappt", error.message);
    setOffen(false);
  };
  const anAus = (k: "ebay_wunsch" | "preisfall" | "schnaeppchen") => <Row><Chip label="an" on={e[k]} onPress={() => setE({ ...e, [k]: true })} /><Chip label="aus" on={!e[k]} onPress={() => setE({ ...e, [k]: false })} /></Row>;

  return (
    <Screen>
      <FlatList data={liste} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: 16, maxWidth: 760, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={busy} onRefresh={laden} />}
        ListEmptyComponent={<Empty text={busy ? "Lade …" : fehler || "Gerade nichts Neues. Sobald es bei einer Wunschkarte einen Preisfall oder ein gutes Angebot gibt, steht es hier."} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 10 }}>
            <Row>
              <Chip label="Alle" on={filter === "alle"} onPress={() => setFilter("alle")} />
              <Chip label="eBay" on={filter === "ebay"} onPress={() => setFilter("ebay")} />
              <Chip label="Cardmarket" on={filter === "cm"} onPress={() => setFilter("cm")} />
            </Row>
            {neu > 0 && <Btn kind="ghost" title={`Alle als gelesen markieren (${neu})`} onPress={() => gelesen(rows.filter((r) => !r.gelesen_am).map((r) => r.id))} />}
            <AufklappBox>
              <AufklappZeile title="Einstellungen" sub="Wovon möchtest du benachrichtigt werden?" open={offen} onPress={() => setOffen(!offen)} />
              {offen && (
                <View style={{ padding: 16 }}>
                  <Txt bold>eBay-Angebote für die Wunschliste</Txt>
                  <Sub>Nur Angebote, die inklusive Versand unter dem Cardmarket-Preis liegen.</Sub>
                  {anAus("ebay_wunsch")}
                  <Txt bold style={{ marginTop: 10 }}>Günstige Angebote bei Cardmarket</Txt>
                  <Sub>Nur echte Angebote in deiner Version, Sprache und deinem Zustand (oder besser). Täglich geprüft.</Sub>
                  {anAus("preisfall")}
                  {e.preisfall && <Field label="Mindestens so viel günstiger (%)" value={text.pf} onChangeText={(x) => setText({ ...text, pf: x })} keyboardType="number-pad" />}
                  <Txt bold style={{ marginTop: 10 }}>eBay-Schnäppchen bei wertvollen Karten</Txt>
                  <Sub>Unabhängig von der Wunschliste.</Sub>
                  {anAus("schnaeppchen")}
                  {e.schnaeppchen && (
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <View style={{ flex: 1 }}><Field label="Karte ist wert ab (€)" value={text.ab} onChangeText={(x) => setText({ ...text, ab: x })} keyboardType="decimal-pad" /></View>
                      <View style={{ flex: 1 }}><Field label="Kostet höchstens (€)" value={text.bis} onChangeText={(x) => setText({ ...text, bis: x })} keyboardType="decimal-pad" /></View>
                    </View>
                  )}
                  <Btn title="Speichern" onPress={speichern} busy={speichert} />
                </View>
              )}
              <AufklappZeile title="Das bewirkt dein Feedback" sub="Wird jeden Abend ausgewertet und gilt nur für dich" open={lernOffen} onPress={() => setLernOffen(!lernOffen)} last />
              {lernOffen && (
                <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}>
                  {lernen.length ? lernen.map((l) => <View key={l.id}><Txt bold>{wann(l.am)} · {l.feedback} {l.feedback === 1 ? "Rückmeldung" : "Rückmeldungen"}</Txt><Sub>{l.zusammenfassung}</Sub></View>)
                    : <Sub>Noch keine Auswertung. Bewerte Angebote über „Feedback geben“, dann passen die nächsten besser zu dir.</Sub>}
                </View>
              )}
            </AufklappBox>
          </View>
        }
        renderItem={({ item: r }) => {
          const u = r.urteil ? URTEIL[r.urteil] : null, ebay = r.art.startsWith("ebay"), gesamt = (r.preis ?? 0) + (r.versand ?? 0);
          const i = r.collection_items;
          const pz = r.vergleich && r.preis != null ? Math.round((1 - gesamt / r.vergleich) * 100) : null;
          return (
            <View style={{ backgroundColor: t.card, borderRadius: 18, borderWidth: r.gelesen_am ? 1 : 1.5, borderColor: r.gelesen_am ? t.line : t.accent, padding: 12, marginBottom: 10 }}>
              <Pressable onPress={() => karte(r)} style={{ flexDirection: "row", gap: 12 }}>
                <Thumb uri={r.bild_url} w={58} />
                <View style={{ flex: 1 }}>
                  <Sub>{ART[r.art]} · {wann(ebay ? r.geprueft_am : r.created_at)}</Sub>
                  <Txt bold numberOfLines={2}>{r.titel}</Txt>
                  {i ? <View style={{ flexDirection: "row", flexWrap: "wrap" }}><Pill label={version(i, r.variant_id)} tone="accent" /><Pill label={ebay ? `Gesucht: ab ${conditionLabel(i.condition)}${r.zustand ? ` · laut eBay ${conditionLabel(r.zustand)}` : ""}` : conditionLabel(r.zustand ?? i.condition)} tone="accent" />{ebay && !r.sprache ? null : <Pill label={LANGUAGES.find((l) => l.code === (r.sprache ?? i.language))?.label ?? i.language} tone="accent" />}</View> : null}
                  {r.text ? <Sub numberOfLines={6}>{r.text}</Sub> : null}
                  <Txt bold style={{ fontSize: 18, marginTop: 4 }}>{eur(ebay ? gesamt : r.preis)}{pz != null && pz > 0 ? `  (−${pz} %)` : ""}</Txt>
                  <Sub>{ebay ? `${r.auktion ? "Aktuelles Gebot" : "Sofortkauf"} ${eur(r.preis)}${r.versand != null ? ` + ${eur(r.versand)} Versand` : ""} · ` : ""}{r.vergleich != null ? (ebay ? `Vergleich: ${eur(r.vergleich)} (Cardmarket, ${r.vergleich_quelle ?? ""})` : `${(r.vergleich_quelle ?? "Vergleich").replace(/^./, (c) => c.toUpperCase())}: ${eur(r.vergleich)}`) : ""}{!ebay ? `\nGeprüft ${wann(r.geprueft_am)}${r.angebote ? ` · ${r.angebote} ${r.angebote === 1 ? "Angebot" : "Angebote"}` : ""}` : ""}</Sub>
                  {r.auktion && r.endet_am ? <Txt bold style={{ marginTop: 4 }}>⏰ {rest(r.endet_am)}{r.gebote != null ? ` · ${r.gebote} ${r.gebote === 1 ? "Gebot" : "Gebote"}` : ""}</Txt> : null}
                  {r.max_gebot ? <Sub style={{ color: t.good, fontWeight: "700" }}>Lohnt sich bis höchstens {eur(r.max_gebot)} Gebot.</Sub> : null}
                  <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                    {u ? <Pill label={u.label} tone={u.tone} /> : null}
                    {(r.hinweise ?? []).filter((h) => h.length <= 26).map((h) => <Pill key={h} label={h} />)}
                  </View>
                  {(r.hinweise ?? []).filter((h) => h.length > 26).map((h) => <Sub key={h} style={{ marginTop: 4, color: /Fälschung/.test(h) ? t.bad : t.sub, fontWeight: "600" }}>⚠️ {h}</Sub>)}
                </View>
              </Pressable>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <View style={{ flex: 1 }}><Btn title={ebay ? "Zu eBay" : "Zu Cardmarket"} onPress={() => oeffnen(r)} /></View>
                <View style={{ flex: 1 }}><Btn kind="ghost" title={r.item_id ? "Bearbeiten" : "In der App"} onPress={() => karte(r)} /></View>
                <Btn kind="ghost" title="✕" onPress={() => entfernen(r)} />
              </View>
              {(gelobt.includes(r.id) ? <Sub style={{ marginTop: 8 }}>👍 Danke, dein Feedback ist gespeichert.</Sub>
                : fbOffen === r.id ? <EbayFeedback r={r} onFertig={async (g) => { setFbOffen(null); if (g === "gut") setGelobt((l) => [...l, r.id]); else await entfernen(r, true); }} />
                : <Btn kind="ghost" title="💬 Feedback geben" onPress={() => setFbOffen(r.id)} />)}
            </View>
          );
        }}
      />
    </Screen>
  );
}
