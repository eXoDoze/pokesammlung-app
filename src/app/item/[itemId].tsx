import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { AufklappBox, AufklappZeile } from "../../components/Aufklapp";
import { BinderZuweisen } from "../../components/BinderZuweisen";
import { CardTags } from "../../components/CardTags";
import { HoloFoil } from "../../components/HoloFoil";
import { FehlerMelden } from "../../components/FehlerMelden";
import { FormValues, ItemForm } from "../../components/ItemForm";
import { bildQuelle, BOOSTER_ICON, Btn, CardImg, Chip, Field, H, Panel, Pill, Row, Screen, Segmented, Stat, Sub, Txt } from "../../components/ui";
import { CondPrice, ITEM_SELECT, Item, PriceRow, Value, findCond, latestCondPrices, latestPrices, priceGuideFits, valuesForItems, jaLinkProduct, pickVariant, wunschSprachen, wunschSuchen, wunschVersionen } from "../../lib/data";
import { FINISH_LABEL, LANGUAGES, variantLabels, ebaySoldUrl, ausBesseremZustand, cardName, cardmarketUrl, cmLanguage, reverseFilterApplies, reverseAusblenden, glanzArt, bereinigeName, conditionLabel, ersatzHinweis, deToIso, eur, isoToDe, setTitle, todayDe } from "../../lib/labels";
import { kleinanzeigenUrl } from "../../lib/sealed";
import { AndereAusgaben } from "../../components/AndereAusgaben";
import { WunschFormular, WunschWerte } from "../../components/WunschFormular";
import { useApp } from "../../lib/session";
import { supabase } from "../../lib/supabase";
import { hueFor } from "../../lib/theme";

export default function ItemScreen() {
  const { itemId: id, bearbeiten } = useLocalSearchParams<{ itemId: string; bearbeiten?: string }>();
  const router = useRouter();
  const [item, setItem] = useState<Item | null>(null);
  const [jaProduct, setJaProduct] = useState<number | null>(null);
  const [closeKind, setCloseKind] = useState<"sold" | "traded">("sold");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState(todayDe());
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState(false);
  const [rarity, setRarity] = useState<string | null>(null);
  const [val, setVal] = useState<Value>(null);
  const [row, setRow] = useState<PriceRow | null>(null);
  const [cond, setCond] = useState<CondPrice[]>([]);
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveMsg, setLiveMsg] = useState("");
  const [openFehler, setOpenFehler] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [openWunsch, setOpenWunsch] = useState(!!bearbeiten);
  const [wunschInfo, setWunschInfo] = useState("");
  const [preisEdit, setPreisEdit] = useState<string | null>(null);
  const [planEdit, setPlanEdit] = useState<string | null>(null);
  const [openBinder, setOpenBinder] = useState(false);
  const [openPreise, setOpenPreise] = useState(false);
  const { collections } = useApp();
  const [moving, setMoving] = useState(false);
  // Ersatzanzeige: günstigstes Angebot aus dem Cardmarket-Katalog (cm_liste). Wird nur angezeigt, nie in Summen gerechnet.
  const [katalog, setKatalog] = useState<{ price: number; at: string | null } | null>(null);

  useEffect(() => {
    supabase.from("collection_items").select(ITEM_SELECT).eq("id", id).single().then(async ({ data }) => { setItem(data as any); if (data) setJaProduct(await jaLinkProduct((data as any).card_id)); });
  }, [id]);

  useEffect(() => {
    if (!item) return;
    (async () => {
      const c = await supabase.from("cards").select("rarity").eq("id", item.card_id).single();
      setRarity((c.data as any)?.rarity ?? null);
      setVal((await valuesForItems([item])).get(item.id) ?? null);
      setCond(await latestCondPrices([item.card_id]));
      const pv = pickVariant(item, item.cards.card_variants ?? []);
      if (pv?.cardmarket_product_id) setRow((await latestPrices([Number(pv.cardmarket_product_id)])).get(Number(pv.cardmarket_product_id)) ?? null);
      setKatalog(null);
      if (pv?.cardmarket_product_id && priceGuideFits(item.language, pv) && !item.is_graded && !item.is_first_edition) {
        const k = await supabase.from("cm_liste").select("price_from,price_from_rev,fetched_at").eq("product_id", Number(pv.cardmarket_product_id)).maybeSingle();
        const kd = k.data as { price_from: number | null; price_from_rev: number | null; fetched_at: string | null } | null;
        const kp = kd ? (item.finish === "reverse_holo" ? kd.price_from_rev : kd.price_from) : null;
        if (kd && kp != null) setKatalog({ price: Number(kp), at: kd.fetched_at });
      }
    })();
  }, [item]);

  if (!item) return <Screen><Sub style={{ padding: 16 }}>Lade …</Sub></Screen>;
  const variants = item.cards.card_variants ?? [];
  // Wunsch mit mehreren Versionen/Sprachen: gezeigt wird die günstigste Kombination, je Kombination gibt es einen eigenen Link
  const zeig = item.status === "wishlist" && val?.version ? { ...item, ...val.version } : item;
  const suchen = item.status === "wishlist" ? wunschSuchen(item) : [item], vNamen = variantLabels(variants), mehrVersionen = item.status === "wishlist" && wunschVersionen(item).length > 1;
  const vName = (x: { variant_id: string | null; finish: string }) => vNamen.get(x.variant_id ?? "") ?? FINISH_LABEL[x.finish] ?? x.finish;
  const sucheName = (x: { variant_id: string | null; finish: string; language: string }) => (mehrVersionen ? `${vName(x)} · ` : "") + sprName(x.language);
  const sucheUrl = (x: typeof item) => { const xv = pickVariant(x, variants); return cardmarketUrl({ ...urlOpts, productId: xv?.cardmarket_product_id ?? jaProduct, languageCode: cmLanguage(item.cards.set_id, x.language), reverse: reverseFilterApplies(x.finish, variants), ohneReverse: reverseAusblenden(xv, variants), firstEd: x.is_first_edition }); };
  const v = pickVariant(zeig, variants);
  const sprachen = item.status === "wishlist" ? wunschSprachen(item) : [item.language], spr = val?.lang ?? item.language, sprName = (c: string) => LANGUAGES.find((l) => l.code === c)?.label ?? c;
  const urlOpts = { directUrl: item.cards.cardmarket_url, productId: v?.cardmarket_product_id ?? jaProduct, languageCode: cmLanguage(item.cards.set_id, spr), condition: item.is_graded ? "MT" : item.condition, reverse: reverseFilterApplies(zeig.finish, variants), ohneReverse: reverseAusblenden(v, variants), firstEd: zeig.is_first_edition };
  const url = cardmarketUrl(urlOpts);
  const urlDe = cardmarketUrl({ ...urlOpts, germanOnly: true });
  const rev = zeig.finish === "reverse_holo";
  const glanz = glanzArt(zeig.finish, v?.finish === zeig.finish ? v?.subtype : null, rarity);
  const fits = priceGuideFits(item.language, v);
  const trend = row && fits ? (rev ? row.trend_foil : row.trend) : null;
  const low = row && fits ? (rev ? row.low_foil : row.low) : null;
  const urlPlain = cardmarketUrl({ productId: v?.cardmarket_product_id ?? jaProduct, directUrl: item.cards.cardmarket_url });
  const deCond = findCond({ ...zeig, language: spr }, cond, "DE");
  const kindLabel = val
    ? val.kind === "zustand" && item.status === "wishlist" && (val.priceCondition === item.condition || ausBesseremZustand(item.condition, val.priceCondition)) ? `Günstigstes Angebot ab ${conditionLabel(item.condition)} · dieses ist ${conditionLabel(val.priceCondition ?? item.condition)}`
    : val.kind === "zustand" ? `${ausBesseremZustand(item.condition, val.priceCondition) ? `Höchstens · günstigstes Angebot in ${conditionLabel(val.priceCondition!)}` : val.priceCondition ? `Median der Angebote · ${conditionLabel(val.priceCondition)}` : `Günstigstes Angebot · ${conditionLabel(item.condition)}`} · alle Verkäufer${val.at ? ` · Stand ${new Date(val.at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}` : ""}`
      : val.kind === "ab" ? "Günstigstes Angebot · alle Zustände · alle Verkäufer"
      : val.kind === "markt" ? (val.scope === "TCGplayer" ? "TCGplayer-Marktpreis" : "Cardmarket-Durchschnitt (Ø 7 Tage, alle Zustände)")
      : "Eigener Wert (hat Vorrang vor Cardmarket)"
    : "";

  const save = async (vals: FormValues) => {
    const { error } = await supabase.from("collection_items").update(isWish ? { ...vals, status: "owned", wunsch_sprachen: null, wunsch_versionen: null } : vals).eq("id", item.id);
    if (error) throw new Error(error.message);
    if (isWish) Alert.alert("In der Sammlung", `${cardName(item.cards)} liegt jetzt in deiner Sammlung.`);
    router.back();
  };
  // Wunsch ändern (Version, Sprache, Zustand); bleibt auf der Wunschliste
  const wunschSpeichern = async (w: WunschWerte) => {
    const { error } = await supabase.from("collection_items").update(w).eq("id", item.id);
    if (error) throw new Error(error.message);
    const { data } = await supabase.from("collection_items").select(ITEM_SELECT).eq("id", item.id).single();
    if (data) setItem(data as any);
    setWunschInfo("Gespeichert. Die Glocke achtet ab jetzt genau darauf."); setLiveMsg("");
  };
  const refreshLive = async () => {
    setLiveBusy(true); setLiveMsg("");
    try {
      const erg = await Promise.all(suchen.map(async (x) => {
        const { data, error } = await supabase.functions.invoke("live-price", {
          body: { card_id: item.card_id, variant_id: pickVariant(x, variants)?.id ?? null, language: cmLanguage(item.cards.set_id, x.language), condition: item.condition, finish: x.finish, first_ed: x.is_first_edition },
        });
        if (error) throw new Error(error.message);
        if ((data as any)?.error) throw new Error((data as any).error);
        return { x, d: data as { all: number | null; de: number | null; offers: number; fallback?: boolean; price_condition?: string } };
      }));
      setCond(await latestCondPrices([item.card_id]));
      setVal((await valuesForItems([item])).get(item.id) ?? null);
      setLiveMsg(erg.map(({ x, d }) => (erg.length > 1 ? `${sucheName(x)}: ` : "") + (d.all == null ? "Aktuell kein Angebot in diesem Zustand auf Cardmarket." : `Aktualisiert: ${eur(d.all)} (alle Verkäufer, ${d.offers} Angebote)${d.de != null ? ` · ${eur(d.de)} (nur Deutschland)` : ""}${d.fallback && d.price_condition ? ` · ${ersatzHinweis(item.condition, d.price_condition)}` : ""}`)).join("\n"));
    } catch (e: any) { setLiveMsg(`Preis konnte nicht geladen werden: ${e.message ?? e}`); }
    setLiveBusy(false);
  };
  const close = async () => {
    const p = price.trim() === "" ? null : Number(price.replace(",", "."));
    if (p != null && !isFinite(p)) { Alert.alert("Preis ungültig", "Bitte eine Zahl eingeben, z. B. 12,50"); return; }
    const dateIso = deToIso(date);
    if (!dateIso) { Alert.alert("Datum ungültig", "Format: TT.MM.JJJJ (z. B. 19.11.2026)"); return; }
    const { error } = await supabase.from("collection_items").update({
      status: closeKind, closed_at: dateIso, sold_price: closeKind === "sold" ? p : null, closed_note: note.trim() || null, zum_verkauf: false,
    }).eq("id", item.id);
    if (error) { Alert.alert("Fehler", error.message); return; }
    router.back();
  };
  const reopen = async () => {
    const { error } = await supabase.from("collection_items").update({ status: "owned", closed_at: null, sold_price: null, closed_note: null }).eq("id", item.id);
    if (error) { Alert.alert("Fehler", error.message); return; }
    router.back();
  };
  const verkaufUmschalten = async () => {
    const neu = !item.zum_verkauf;
    const { error } = await supabase.from("collection_items").update({ zum_verkauf: neu }).eq("id", item.id);
    if (error) { Alert.alert("Fehler", error.message); return; }
    setItem({ ...item, zum_verkauf: neu });
    setPlanEdit(neu && item.verkaufspreis_geplant == null ? "" : null); // beim Vormerken gleich nach dem Preis fragen
  };
  const otherCols = collections.filter((c) => c.id !== item.collection_id);
  const moveTo = (c: { id: string; name: string }) =>
    Alert.alert("Karte verschieben?", `${cardName(item.cards)} in die Sammlung „${c.name}“ verschieben? Aus Bindern der bisherigen Sammlung wird die Karte entfernt.`, [
      { text: "Abbrechen", style: "cancel" },
      { text: "Verschieben", onPress: async () => {
        // Erst verschieben, dann den Binderplatz lösen: schlägt das Verschieben fehl, bleibt alles wie es war
        const { data, error } = await supabase.from("collection_items").update({ collection_id: c.id }).eq("id", item.id).select("id");
        if (error || !data?.length) { Alert.alert("Nicht verschoben", error?.message ?? "Die Karte konnte nicht verschoben werden."); return; }
        const slots = await supabase.from("binder_slots").delete().eq("item_id", item.id);
        if (slots.error) Alert.alert("Karte verschoben", "Der Platz im bisherigen Binder konnte nicht gelöst werden. Bitte entferne die Karte dort von Hand.");
        router.back();
      } },
    ]);
  const isWish = item.status === "wishlist";
  const isClosed = item.status === "sold" || item.status === "traded";
  const remove = () =>
    Alert.alert(isWish ? "Von der Wunschliste entfernen?" : "Eintrag löschen?", `${cardName(item.cards)} ${isWish ? "von der Wunschliste" : "aus der Sammlung"} entfernen? Das kann nicht rückgängig gemacht werden.`, [
      { text: "Abbrechen", style: "cancel" },
      { text: "Löschen", style: "destructive", onPress: async () => { await supabase.from("collection_items").delete().eq("id", item.id); router.back(); } },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: cardName(item.cards) }} />
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", borderRadius: 24, paddingVertical: 20, backgroundColor: `hsl(${hueFor(item.cards.set_id)}, 42%, 17%)` }}>
          {item.cards.image_url
            ? <View style={{ width: 240, height: 336 }}>
                <Image source={bildQuelle(item.cards.image_url)} style={{ width: 240, height: 336 }} contentFit="contain" />
                {(item.cards as any).bild_ersatz ? <View style={{ position: "absolute", left: 14, right: 14, bottom: 22, backgroundColor: "#d62b2b", borderRadius: 14, paddingVertical: 3, paddingHorizontal: 8, alignItems: "center" }}><Txt bold style={{ color: "#fff", fontSize: 11 }}>{(item.cards as any).bild_ersatz}</Txt></View> : null}
                {glanz ? <HoloFoil key={glanz} art={glanz} width={240} height={336} /> : null}
              </View>
            : <CardImg uri={null} width={240} height={336} radius={12} label={cardName(item.cards)} />}
        </View>
        <Txt bold style={{ fontSize: 22, marginTop: 14 }}>{item.quantity > 1 ? `${item.quantity}× ` : ""}{cardName(item.cards)}</Txt>
        {item.cards.name_en && bereinigeName(item.cards.name_en) !== cardName(item.cards) ? <Sub>{bereinigeName(item.cards.name_en)}</Sub> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 2 }}>
          <Pressable onPress={() => router.push(`/set/${encodeURIComponent(item.cards.set_id)}`)}><Pill label={`${setTitle(item.cards.sets as any)} ›`} tone="accent" /></Pressable>
          {item.cards.number ? <Pill label={`#${item.cards.number}`} /> : null}
          {(isWish ? wunschSprachen(item) : [item.language]).map((sp) => <Pill key={sp} tone="good" label={{ de: "🇩🇪 Deutsch", en: "🇬🇧 Englisch", ja: "🇯🇵 Japanisch", ko: "🇰🇷 Koreanisch", fr: "🇫🇷 Französisch", es: "🇪🇸 Spanisch", it: "🇮🇹 Italienisch", pt: "🇵🇹 Portugiesisch", "zh-cn": "🇨🇳 Chinesisch (vereinfacht)", "zh-tw": "🇹🇼 Chinesisch (traditionell)" }[String(sp).toLowerCase()] ?? String(sp).toUpperCase()} />)}
          {item.status === "wishlist" ? <Pill tone="accent" label={`mindestens ${conditionLabel(item.condition)}`} /> : null}
          {item.status !== "wishlist" ? <Pill tone="accent" label={item.is_graded ? `${item.grading_company ?? ""} ${item.grade ?? ""}`.trim() : conditionLabel(item.condition)} /> : null}
          {rarity && rarity !== "None" ? <Pill label={rarity} /> : null}
          {item.self_pulled ? <Pill icon={BOOSTER_ICON} label="selbst gezogen" tone="good" /> : null}
          {item.gifted ? <Pill label="🎁 geschenkt" tone="good" /> : null}
          {item.zum_verkauf && !isClosed && !isWish ? <Pill label="🏷️ Zum Verkauf" tone="accent" /> : null}
          <CardTags card={{ name_en: item.cards.name_en, rarity }} />
        </View>

        <H>Aktueller Wert</H>
        <Panel>
          {val ? (
            <>
              <Txt bold style={{ fontSize: 24 }}>{eur(val.price)}{item.quantity > 1 ? `  ·  ${eur(val.price * item.quantity)} gesamt` : ""}</Txt>
              <Sub>{suchen.length > 1 && val.lang ? `${sucheName({ ...zeig, language: val.lang })} · ` : ""}{kindLabel}</Sub>
              {suchen.length > 1 && val.kind !== "eigen" ? <Sub>{suchen.map((x) => { const c = findCond(x, cond, "alle"); return `${sucheName(x)}: ${c ? eur(Number(c.price)) : "noch kein Angebot gemessen"}`; }).join("\n")}</Sub> : null}
              {val?.kind === "zustand" && val.priceCondition ? <Sub style={{ color: "#c2410c", fontWeight: "600" }}>{ersatzHinweis(item.condition, val.priceCondition)}</Sub> : null}
            </>
          ) : <Sub>{row && !fits ? "Kein Preis angezeigt: Cardmarket führt diese Karte nur als gemeinsames Produkt für mehrere Sprachen, ein Preis wäre ungenau. Schau über den Link ohne Filter nach und trag unten einen eigenen Wert ein." : "Kein Preis vorhanden. Du kannst unten einen eigenen Wert eintragen."}</Sub>}
          {!val && katalog ? (
            <Sub style={{ marginTop: 6 }}>Katalog-Preis: ab {eur(katalog.price)} (günstigstes Angebot laut Cardmarket-Katalog{katalog.at ? `, Stand ${isoToDe(katalog.at.slice(0, 10))}` : ""}). Das ist kein Preis für „{conditionLabel(item.condition)}" und zählt nicht zum Sammlungswert.</Sub>
          ) : null}
          {!item.is_graded && (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <Stat label={`Nur Verkäufer aus Deutschland · ${ausBesseremZustand(item.condition, deCond?.price_condition) ? `höchstens, Angebot in ${conditionLabel(deCond!.price_condition!)}` : conditionLabel(item.condition)}`} value={eur(deCond ? Number(deCond.price) : null)} />
            </View>
          )}
          {!isWish && (() => {
            const kosten = item.self_pulled || item.gifted ? 0 : item.purchase_price;
            if (kosten == null) return null;
            const gv = val ? (val.price - kosten) * item.quantity : null;
            return (
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <Pressable style={{ flex: 1 }} disabled={!!(item.self_pulled || item.gifted)} onPress={() => setPreisEdit(String(kosten).replace(".", ","))}>
                  <Stat label={item.self_pulled ? "Selbst gezogen" : item.gifted ? "Geschenkt" : "Gekauft für ✎"} value={eur(kosten)} />
                </Pressable>
                <Stat label="Gewinn / Verlust" value={gv == null ? "–" : `${gv >= 0 ? "+" : "−"}${eur(Math.abs(gv))}`} />
              </View>
            );
          })()}
          {preisEdit !== null && (
            <View style={{ marginTop: 8 }}>
              <Field label="Kaufpreis pro Stück (€)" value={preisEdit} onChangeText={setPreisEdit} keyboardType="decimal-pad" />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}><Btn title="Speichern" onPress={async () => {
                  const n = Number(preisEdit.replace(",", "."));
                  if (!isFinite(n) || n < 0) { Alert.alert("Preis ungültig", "Bitte eine Zahl eingeben, z. B. 12,50"); return; }
                  const { error } = await supabase.from("collection_items").update({ purchase_price: n }).eq("id", item.id);
                  if (error) { Alert.alert("Fehler", error.message); return; }
                  setItem({ ...item, purchase_price: n });
                  setPreisEdit(null);
                }} /></View>
                <View style={{ flex: 1 }}><Btn kind="ghost" title="Abbrechen" onPress={() => setPreisEdit(null)} /></View>
              </View>
            </View>
          )}
          {item.zum_verkauf && !isWish && !isClosed && (() => {
            const plan = item.verkaufspreis_geplant ?? null;
            const kosten = item.self_pulled || item.gifted ? 0 : item.purchase_price;
            const g = plan != null && kosten != null ? (plan - kosten) * item.quantity : null;
            return (
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <Pressable style={{ flex: 1 }} onPress={() => setPlanEdit(plan != null ? String(plan).replace(".", ",") : "")}>
                  <Stat label="🏷️ Geplanter Verkaufspreis ✎" value={plan != null ? eur(plan) : "eintragen"} />
                </Pressable>
                <Stat label="Gewinn / Verlust bei Verkauf" value={g == null ? "–" : `${g >= 0 ? "+" : "−"}${eur(Math.abs(g))}`} />
              </View>
            );
          })()}
          {planEdit !== null && (
            <View style={{ marginTop: 8 }}>
              <Field label="Geplanter Verkaufspreis pro Stück (€), leer = keiner" value={planEdit} onChangeText={setPlanEdit} keyboardType="decimal-pad" placeholder="z. B. 12,50" />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}><Btn title="Speichern" onPress={async () => {
                  const n = planEdit.trim() === "" ? null : Number(planEdit.replace(",", "."));
                  if (n != null && (!isFinite(n) || n < 0)) { Alert.alert("Preis ungültig", "Bitte eine Zahl eingeben, z. B. 12,50"); return; }
                  const { error } = await supabase.from("collection_items").update({ verkaufspreis_geplant: n }).eq("id", item.id);
                  if (error) { Alert.alert("Fehler", error.message); return; }
                  setItem({ ...item, verkaufspreis_geplant: n });
                  setPlanEdit(null);
                }} /></View>
                <View style={{ flex: 1 }}><Btn kind="ghost" title="Abbrechen" onPress={() => setPlanEdit(null)} /></View>
              </View>
            </View>
          )}
          {val?.kind === "markt" && val.scope !== "TCGplayer" && !item.is_graded && !rev ? <Sub style={{ marginTop: 6 }}>Der Preis für „{conditionLabel(item.condition)}" wird beim nächsten Preis-Update ergänzt. Bis dahin gilt der Cardmarket-Durchschnitt (Ø 7 Tage) über alle Zustände.</Sub> : null}
          {(trend != null || low != null) && (
            <Sub style={{ marginTop: 8, fontSize: 12 }}>
              {low != null ? `Ab (alle Zustände): ${eur(low)}` : ""}{low != null && trend != null ? "  ·  " : ""}{trend != null ? `Trend (Mischzustände): ${eur(trend)}` : ""}
            </Sub>
          )}
          {!item.is_graded && <Btn title="Preis jetzt aktualisieren" onPress={refreshLive} busy={liveBusy} />}
          {liveMsg ? <Sub style={{ marginTop: 4 }}>{liveMsg}</Sub> : null}
        </Panel>

        {isClosed ? (
          <Panel>
            <Pill label={item.status === "sold" ? "Verkauft" : "Getauscht"} tone={item.status === "sold" ? "good" : "accent"} />
            <Sub>{isoToDe(item.closed_at)}{item.sold_price != null ? ` · ${item.sold_price.toFixed(2).replace(".", ",")} € pro Karte` : ""}</Sub>
            {item.closed_note ? <Sub>{item.closed_note}</Sub> : null}
            {item.status === "sold" && item.sold_price != null && (item.self_pulled || item.gifted || item.purchase_price != null) ? (() => {
              const g = (item.sold_price - (item.self_pulled || item.gifted ? 0 : (item.purchase_price ?? 0))) * item.quantity;
              return <Sub>{g >= 0 ? "Gewinn" : "Verlust"}: {g >= 0 ? "+" : ""}{eur(g)} (Erlös minus Einkaufspreis)</Sub>;
            })() : null}
            <Btn kind="ghost" title="Zurück in den Bestand" onPress={reopen} />
          </Panel>
        ) : closing ? (
          <Panel>
            <H>Verkaufen oder tauschen</H>
            <Segmented value={closeKind} onChange={(x) => setCloseKind(x as "sold" | "traded")} options={[{ value: "sold", label: "Verkauft" }, { value: "traded", label: "Getauscht" }]} />
            {closeKind === "sold" && <Field label="Verkaufspreis pro Karte (€)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="z. B. 12,50" />}
            <Field label="Datum (TT.MM.JJJJ)" value={date} onChangeText={setDate} />
            <Field label={closeKind === "sold" ? "Notiz (Käufer, Plattform …)" : "Notiz (Tauschpartner, gegen was …)"} value={note} onChangeText={setNote} />
            <Btn title="Speichern" onPress={close} />
            <Btn kind="ghost" title="Abbrechen" onPress={() => setClosing(false)} />
          </Panel>
        ) : null}
        <AufklappBox>
          {isWish && <AufklappZeile title="Wunsch ändern" sub="Version (z. B. nur Reverse Holo), Sprachen, Zustand" open={openWunsch} onPress={() => setOpenWunsch((x) => !x)} />}
          {isWish && openWunsch && (
            <View style={{ padding: 16 }}>
              <WunschFormular key={item.id} variants={variants} region={item.cards.sets?.region ?? "international"} start={{ variant_id: pickVariant(item, variants)?.id ?? null, finish: item.finish, is_first_edition: item.is_first_edition, language: item.language, wunsch_sprachen: item.wunsch_sprachen ?? null, wunsch_versionen: item.wunsch_versionen ?? null, condition: item.condition }} onSave={wunschSpeichern} />
              {wunschInfo ? <Sub>{wunschInfo}</Sub> : null}
              <AndereAusgaben item={item} />
            </View>
          )}
          <AufklappZeile title={isWish ? "Gekauft? In die Sammlung übernehmen" : "Eintrag bearbeiten"} sub={isWish ? "Mit Zustand, Kaufpreis und Datum" : "Version, Zustand, Anzahl, Herkunft, Kaufpreis, Verkaufspreis, Notiz"} open={openEdit} onPress={() => setOpenEdit((x) => !x)} />
          {openEdit && (
            <View style={{ padding: 16 }}>
              {isWish && <Sub>Diese Karte steht auf deiner Wunschliste. Mit „In Sammlung übernehmen“ wandert sie samt Zustand, Kaufpreis und Datum in deine Sammlung.</Sub>}
              <ItemForm variants={variants} region={item.cards.sets?.region ?? "international"} initial={{ ...item, ...(isWish ? { condition: "NM" } : {}), variant_id: v?.id ?? null }} onSave={save} saveLabel={isWish ? "In Sammlung übernehmen" : "Speichern"} />
            </View>
          )}
          {!isWish && !isClosed && (
            <>
          <AufklappZeile title="Binder" open={openBinder} onPress={() => setOpenBinder((x) => !x)} />
              {openBinder && <View style={{ padding: 16 }}><BinderZuweisen itemId={item.id} /></View>}
            </>
          )}
          <AufklappZeile title="Preise & Cardmarket" sub="Links zu Cardmarket, eBay und Kleinanzeigen" open={openPreise} onPress={() => setOpenPreise((x) => !x)} />
          {openPreise && (
            <View style={{ padding: 16 }}>
          {url && suchen.length === 1 && <Btn kind="ghost" title="Auf Cardmarket ansehen (alle Verkäufer)" onPress={() => Linking.openURL(url)} />}
          {url && suchen.length > 1 && suchen.map((x) => <Btn key={`${x.variant_id}|${x.language}`} kind="ghost" title={`Auf Cardmarket ansehen (${sucheName(x)})`} onPress={() => { const u = sucheUrl(x); if (u) Linking.openURL(u); }} />)}
          {urlDe && <Btn kind="ghost" title="Auf Cardmarket ansehen (nur Deutschland)" onPress={() => Linking.openURL(urlDe)} />}
          {urlPlain && !val && <Btn kind="ghost" title="Auf Cardmarket ansehen (ohne Filter)" onPress={() => Linking.openURL(urlPlain)} />}
          <Btn kind="ghost" title="eBay: verkaufte Artikel" onPress={() => Linking.openURL(ebaySoldUrl(item.cards.name_en ?? cardName(item.cards), item.cards.number, item.cards.sets?.name_en))} />
          <Btn kind="ghost" title="Bei Kleinanzeigen suchen" onPress={() => Linking.openURL(kleinanzeigenUrl(`pokemon ${cardName(item.cards)} ${item.cards.number ?? ""}`))} />
            </View>
          )}
          <AufklappZeile title="Fehler melden" sub="Preis, Version, Set, Bild, Sprache … falsch?" open={openFehler} onPress={() => setOpenFehler((x) => !x)} />
          {openFehler && <FehlerMelden cardId={item.card_id} variantId={v?.id ?? null} itemId={item.id} />}
        </AufklappBox>
        <View style={{ height: 14 }} />
        {isWish || isClosed || closing ? null : <Btn title="Verkauft / getauscht …" onPress={() => { if (!price && item.zum_verkauf && item.verkaufspreis_geplant != null) setPrice(String(item.verkaufspreis_geplant).replace(".", ",")); setClosing(true); }} />}
        {isWish || isClosed || closing ? null : <Btn kind="ghost" title={item.zum_verkauf ? "Nicht mehr zum Verkauf" : "🏷️ Zum Verkauf vormerken"} onPress={verkaufUmschalten} />}
        {otherCols.length > 0 && !closing && (moving
          ? <Panel>
              <H>In welche Sammlung verschieben?</H>
              <Row>{otherCols.map((c) => <Chip key={c.id} label={c.name} onPress={() => moveTo(c)} />)}</Row>
              <Btn kind="ghost" title="Abbrechen" onPress={() => setMoving(false)} />
            </Panel>
          : <Btn kind="ghost" title="In andere Sammlung verschieben …" onPress={() => setMoving(true)} />)}
        <Btn kind="danger" title={isWish ? "Von der Wunschliste entfernen" : "Eintrag löschen"} onPress={remove} />
      </ScrollView>
    </Screen>
  );
}
