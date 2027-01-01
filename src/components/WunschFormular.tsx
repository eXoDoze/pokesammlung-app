import React, { useState } from "react";
import { View } from "react-native";
import type { Variant, WunschVersion } from "../lib/data";
import { CONDITIONS, LANGUAGES, isFirstEd, langsForRegion, variantLabel, variantLabels } from "../lib/labels";
import { Btn, Chip, Row, Sub } from "./ui";

export type WunschWerte = { variant_id: string | null; finish: string; is_first_edition: boolean; language: string; wunsch_sprachen: string[] | null; wunsch_versionen: WunschVersion[] | null; condition: string };

// Was genau gesucht wird: Versionen (z. B. Holo und Reverse Holo), Sprachen und Zustand. Der Eintrag bleibt auf der Wunschliste.
export function WunschFormular({ variants, region, start, onSave }: { variants: Variant[]; region?: string | null; start: WunschWerte; onSave: (w: WunschWerte) => Promise<void> }) {
  const alt: WunschVersion[] = start.wunsch_versionen?.length ? start.wunsch_versionen : [{ variant_id: start.variant_id, finish: start.finish, is_first_edition: start.is_first_edition }];
  const [vids, setVids] = useState<(string | null)[]>(alt.map((x) => x.variant_id));
  const versionUmschalten = (x: string) => setVids((l) => (!l.includes(x) ? [...l.filter((y) => variants.some((v) => v.id === y)), x] : l.length > 1 ? l.filter((y) => y !== x) : l)); // eine Version bleibt immer gewählt
  const [langs, setLangs] = useState<string[]>(start.wunsch_sprachen?.length ? start.wunsch_sprachen : [start.language]);
  const umschalten = (c: string) => setLangs((l) => (!l.includes(c) ? [...l, c] : l.length > 1 ? l.filter((x) => x !== c) : l)); // eine Sprache bleibt immer gewählt
  const [cond, setCond] = useState(start.condition);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const namen = variantLabels(variants);
  const speichern = async () => {
    setBusy(true); setErr("");
    // Schon gespeicherte Versionen behalten ihre Angaben, neue kommen aus dem Katalog
    const l = vids.map((id) => { const v = variants.find((x) => x.id === id); return alt.find((x) => x.variant_id === id) ?? { variant_id: id, finish: v?.finish ?? start.finish, is_first_edition: v ? isFirstEd(v.subtype, v.stamps) : false }; });
    try { await onSave({ ...l[0], wunsch_versionen: l.length > 1 ? l : null, language: langs[0], wunsch_sprachen: langs.length > 1 ? langs : null, condition: cond }); }
    catch (e: any) { setErr(`Speichern hat nicht geklappt: ${e?.message ?? e}`); }
    setBusy(false);
  };
  return (
    <View>
      <Sub>{variants.length > 1 ? "Versionen (mehrere möglich)" : "Version"}</Sub>
      <Row>{variants.map((x) => <Chip key={x.id} label={namen.get(x.id) ?? variantLabel(x)} on={vids.includes(x.id)} onPress={() => versionUmschalten(x.id)} />)}</Row>
      <Sub>Sprachen (mehrere möglich)</Sub>
      <Row>{langsForRegion(region).map((c) => <Chip key={c} label={LANGUAGES.find((l) => l.code === c)?.label ?? c} on={langs.includes(c)} onPress={() => umschalten(c)} />)}</Row>
      <Sub>Zustand mindestens</Sub>
      <Row>{CONDITIONS.map((c) => <Chip key={c.code} label={c.label} on={cond === c.code} onPress={() => setCond(c.code)} />)}</Row>
      {err ? <Sub style={{ color: "#fb7185" }}>{err}</Sub> : null}
      <Btn title="Wunsch speichern" onPress={speichern} busy={busy} />
    </View>
  );
}
