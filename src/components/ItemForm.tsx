import React, { useState } from "react";
import { View } from "react-native";
import type { Variant } from "../lib/data";
import { CONDITIONS, FINISH_LABEL, GRADERS, LANGUAGES, deToIso, isFirstEd, isShadowless, isoToDe, langsForRegion, variantLabel, variantLabels } from "../lib/labels";
import { BOOSTER_ICON, Btn, Chip, Field, Row, Sub } from "./ui";

export type FormValues = {
  variant_id: string | null; finish: string; is_first_edition: boolean; is_shadowless: boolean;
  stamp: string | null; language: string; condition: string; is_graded: boolean;
  grading_company: string | null; grade: number | null; quantity: number;
  purchase_price: number | null; purchased_at: string | null; notes: string | null;
  manual_value: number | null; prefer_manual?: boolean; self_pulled?: boolean; gifted?: boolean; zum_verkauf?: boolean; verkaufspreis_geplant?: number | null;
};

const num = (s: string) => { const n = Number(s.replace(",", ".")); return s.trim() === "" || !Number.isFinite(n) ? null : n; };

export function ItemForm({ variants, initial, onSave, saveLabel, lockVariant, defaultLanguage, region }: {
  variants: Variant[]; initial?: Partial<FormValues>; onSave: (v: FormValues) => Promise<void>;
  saveLabel: string; lockVariant?: boolean; defaultLanguage?: string;
  region?: string | null;   // Region des Sets: bestimmt, welche Sprachen zur Karte passen
}) {
  const allowed = langsForRegion(region);
  const startVariant = variants.find((v) => v.id === initial?.variant_id) ?? variants[0];
  const [variantId, setVariantId] = useState<string | null>(startVariant?.id ?? null);
  const [finish, setFinish] = useState<string>(initial?.finish ?? startVariant?.finish ?? "non_holo");
  // "set-logo" & Co. sind nur eine Bildmarkierung der Datenquelle, kein echter Stempel
  const realStamp = (x?: string | null) => (x && !/^set[\s_-]?(logo|symbol)$/i.test(x.trim()) && !/first|1st/i.test(x) ? x : "");
  const [stamp, setStamp] = useState<string>(realStamp(initial?.stamp) || realStamp(startVariant?.stamps?.[0]));
  const labels = variantLabels(variants);
  const startLang = initial?.language ?? defaultLanguage ?? allowed[0];
  const [lang, setLang] = useState(region && !allowed.includes(startLang) && !initial?.language ? allowed[0] : startLang);
  const [cond, setCond] = useState(initial?.condition ?? "NM");
  const [graded, setGraded] = useState(initial?.is_graded ?? false);
  const knownGrader = (c?: string | null) => !!c && GRADERS.includes(c);
  const [company, setCompany] = useState(initial?.grading_company ? (knownGrader(initial.grading_company) ? initial.grading_company : "Andere") : "PSA");
  const [otherCompany, setOtherCompany] = useState(initial?.grading_company && !knownGrader(initial.grading_company) ? initial.grading_company : "");
  const [grade, setGrade] = useState(initial?.grade != null ? String(initial.grade) : "10");
  const [qty, setQty] = useState(String(initial?.quantity ?? 1));
  const [herkunft, setHerkunft] = useState<"gekauft" | "gezogen" | "geschenkt">(initial?.self_pulled ? "gezogen" : initial?.gifted ? "geschenkt" : "gekauft");
  const pulled = herkunft !== "gekauft";
  const [price, setPrice] = useState(initial?.purchase_price != null ? String(initial.purchase_price) : "");
  const [manual, setManual] = useState(initial?.manual_value != null ? String(initial.manual_value) : "");
  const [date, setDate] = useState(isoToDe(initial?.purchased_at));
  const [verkauf, setVerkauf] = useState(!!initial?.zum_verkauf);
  const [plan, setPlan] = useState(initial?.verkaufspreis_geplant != null ? String(initial.verkaufspreis_geplant).replace(".", ",") : "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const v = variants.find((x) => x.id === variantId);

  const submit = async () => {
    const q = parseInt(qty, 10);
    if (!Number.isFinite(q) || q < 1) return setErr("Anzahl muss mindestens 1 sein.");
    const g = num(grade);
    if (graded && g == null) return setErr("Bitte die Note eintragen (z. B. 10).");
    if (graded && company === "Andere" && !otherCompany.trim()) return setErr("Bitte den Namen der Grading-Firma eintragen.");
    const dateIso = date.trim() ? deToIso(date) : null;
    if (date.trim() && !dateIso) return setErr("Datum bitte als TT.MM.JJJJ eingeben (z. B. 19.11.2026).");
    const p = num(plan);
    if (verkauf && plan.trim() && (p == null || p < 0)) return setErr("Geplanter Verkaufspreis: bitte eine Zahl eingeben, z. B. 12,50.");
    setErr(""); setBusy(true);
    try {
      // Variante passend zur gewählten Foil-Art: die gewählte, sonst die erste mit gleicher Art, sonst keine (Preis kommt dann über die Art)
      const used = v && v.finish === finish ? v : variants.find((x) => x.finish === finish && !isFirstEd(x.subtype, x.stamps) && !isShadowless(x.subtype)) ?? null;
      await onSave({
        variant_id: used?.id ?? null,
        finish,
        is_first_edition: used ? isFirstEd(used.subtype, used.stamps) : initial?.is_first_edition ?? false,
        is_shadowless: used ? isShadowless(used.subtype) : initial?.is_shadowless ?? false,
        stamp: stamp.trim() || null,
        language: lang, condition: graded ? "MT" : cond, is_graded: graded,
        grading_company: graded ? (company === "Andere" ? otherCompany.trim() : company) : null, grade: graded ? g : null,
        quantity: q, self_pulled: herkunft === "gezogen", gifted: herkunft === "geschenkt", purchase_price: pulled ? null : num(price), purchased_at: dateIso, notes: notes.trim() || null, manual_value: num(manual), prefer_manual: num(manual) != null, zum_verkauf: verkauf, verkaufspreis_geplant: num(plan),
      });
    } catch (e: any) { setErr(e.message ?? "Fehler beim Speichern"); }
    setBusy(false);
  };

  return (
    <View>
      {/* Eine einzige Auswahl "Variante" (Namen wie bei Cardmarket); bei nur einer Variante entfällt sie */}
      {variants.length > 1 && (
        <>
          <Sub>Variante</Sub>
          <Row>
            {variants.map((x) => (
              <Chip key={x.id} label={labels.get(x.id) ?? variantLabel(x)} on={x.id === variantId}
                onPress={lockVariant ? undefined : () => { setVariantId(x.id); setFinish(x.finish); setStamp(realStamp(x.stamps?.[0])); }} />
            ))}
          </Row>
        </>
      )}
      {variants.length === 0 && (
        <>
          <Sub>Ausführung</Sub>
          <Row>
            {(["non_holo", "holo", "reverse_holo"] as const).map((f) => (
              <Chip key={f} label={FINISH_LABEL[f] ?? f} on={finish === f} onPress={() => setFinish(f)} />
            ))}
          </Row>
        </>
      )}
      <Field label="Stempel (optional, z. B. Pokémon League, Prerelease)" value={stamp} onChangeText={setStamp} placeholder="leer = ohne Stempel" />
      <Sub>Sprache der Karte</Sub>
      <Row>
        {allowed.map((code) => <Chip key={code} label={LANGUAGES.find((l) => l.code === code)?.label ?? code} on={lang === code} onPress={() => setLang(code)} />)}
        {/* Bestehender Eintrag mit einer Sprache, die es zu dieser Karte nicht gibt: sichtbar lassen, damit man sie korrigieren kann */}
        {!allowed.includes(lang) && <Chip label={`${LANGUAGES.find((l) => l.code === lang)?.label ?? lang} (gibt es zu dieser Karte nicht)`} on onPress={() => {}} />}
      </Row>
      {region === "japan" && <Sub>Das japanische Cardmarket-Produkt gilt für Japanisch und Koreanisch.</Sub>}
      <Sub>Zustand</Sub>
      <Row>
        {CONDITIONS.map((c) => (
          <Chip key={c.code} label={c.label} on={!graded && cond === c.code} onPress={() => { setGraded(false); setCond(c.code); }} />
        ))}
        <Chip label="Graded" on={graded} onPress={() => setGraded(true)} />
      </Row>
      {graded && (
        <>
          <Sub>Grading-Firma (bei Cardmarket zählt Note 9/10 als „Mint“, die Firma steht im Kommentar)</Sub>
          <Row>{GRADERS.map((g) => <Chip key={g} label={g} on={company === g} onPress={() => setCompany(g)} />)}</Row>
          {company === "Andere" && <Field label="Name der Grading-Firma" value={otherCompany} onChangeText={setOtherCompany} />}
          <Field label="Note (z. B. 10, 9.5)" value={grade} onChangeText={setGrade} keyboardType="decimal-pad" />
        </>
      )}
      <Field label="Anzahl" value={qty} onChangeText={setQty} keyboardType="number-pad" />
      <Sub>Herkunft</Sub>
      <Row>
        <Chip label="Gekauft / getauscht" on={herkunft === "gekauft"} onPress={() => setHerkunft("gekauft")} />
        <Chip icon={BOOSTER_ICON} label="Selbst gezogen" on={herkunft === "gezogen"} onPress={() => setHerkunft("gezogen")} />
        <Chip label="🎁 Geschenkt" on={herkunft === "geschenkt"} onPress={() => setHerkunft("geschenkt")} />
      </Row>
      {!pulled && <Field label="Kaufpreis pro Stück (€)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="optional" />}
      <Field label="Eigener Wert pro Stück (€)" value={manual} onChangeText={setManual} keyboardType="decimal-pad" placeholder="optional – hat immer Vorrang vor Cardmarket" />
      <Field label={herkunft === "gezogen" ? "Gezogen am (TT.MM.JJJJ)" : herkunft === "geschenkt" ? "Geschenkt am (TT.MM.JJJJ)" : "Kaufdatum (TT.MM.JJJJ)"} value={date} onChangeText={setDate} placeholder="optional" />
      <Sub>Wofür ist die Karte?</Sub>
      <Row>
        <Chip label="Behalten" on={!verkauf} onPress={() => setVerkauf(false)} />
        <Chip label="🏷️ Zum Verkauf" on={verkauf} onPress={() => setVerkauf(true)} />
      </Row>
      {verkauf && <Field label="Geplanter Verkaufspreis pro Stück (€)" value={plan} onChangeText={setPlan} keyboardType="decimal-pad" placeholder="optional, z. B. dein Cardmarket-Angebot" />}
      <Field label="Notiz" value={notes} onChangeText={setNotes} placeholder="optional" />
      {!!err && <Sub style={{ color: "#b91c1c", marginBottom: 8 }}>{err}</Sub>}
      <Btn title={saveLabel} onPress={submit} busy={busy} />
    </View>
  );
}
