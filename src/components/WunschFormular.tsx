import React, { useState } from "react";
import { View } from "react-native";
import type { Variant } from "../lib/data";
import { CONDITIONS, LANGUAGES, isFirstEd, langsForRegion, variantLabel, variantLabels } from "../lib/labels";
import { Btn, Chip, Row, Sub } from "./ui";

export type WunschWerte = { variant_id: string | null; finish: string; is_first_edition: boolean; language: string; condition: string };

// Was genau gesucht wird: Version (z. B. nur Reverse Holo), Sprache und Zustand. Der Eintrag bleibt auf der Wunschliste.
export function WunschFormular({ variants, region, start, onSave }: { variants: Variant[]; region?: string | null; start: WunschWerte; onSave: (w: WunschWerte) => Promise<void> }) {
  const [vid, setVid] = useState(start.variant_id);
  const [lang, setLang] = useState(start.language);
  const [cond, setCond] = useState(start.condition);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const namen = variantLabels(variants), v = variants.find((x) => x.id === vid);
  const speichern = async () => {
    setBusy(true); setErr("");
    try { await onSave({ variant_id: v?.id ?? start.variant_id, finish: v?.finish ?? start.finish, is_first_edition: v && v.id !== start.variant_id ? isFirstEd(v.subtype, v.stamps) : start.is_first_edition, language: lang, condition: cond }); }
    catch (e: any) { setErr(`Speichern hat nicht geklappt: ${e?.message ?? e}`); }
    setBusy(false);
  };
  return (
    <View>
      <Sub>Welche Version?</Sub>
      <Row>{variants.map((x) => <Chip key={x.id} label={namen.get(x.id) ?? variantLabel(x)} on={x.id === vid} onPress={() => setVid(x.id)} />)}</Row>
      <Sub>Sprache</Sub>
      <Row>{langsForRegion(region).map((c) => <Chip key={c} label={LANGUAGES.find((l) => l.code === c)?.label ?? c} on={lang === c} onPress={() => setLang(c)} />)}</Row>
      <Sub>Zustand mindestens</Sub>
      <Row>{CONDITIONS.map((c) => <Chip key={c.code} label={c.label} on={cond === c.code} onPress={() => setCond(c.code)} />)}</Row>
      {err ? <Sub style={{ color: "#fb7185" }}>{err}</Sub> : null}
      <Btn title="Wunsch speichern" onPress={speichern} busy={busy} />
    </View>
  );
}
