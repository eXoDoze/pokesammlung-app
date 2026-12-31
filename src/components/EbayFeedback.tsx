import React, { useState } from "react";
import { View } from "react-native";
import { supabase } from "../lib/supabase";
import { Btn, Chip, Field, Row, Sub, Txt } from "./ui";

export type EbayAngebot = { schluessel: string; art: string; titel: string; text: string | null; url: string | null; bild_url: string | null; card_id: string | null; item_id: string | null; sprache: string | null; zustand: string | null; preis: number | null; versand: number | null; vergleich: number | null };
const GRUENDE = [["gut", "👍 Guter Fund"], ["sprache", "Falsche Sprache"], ["zustand", "Zustand zu schlecht"], ["falsche_karte", "Falsche Karte/Version"], ["faelschung", "Fälschung/Nachdruck"], ["preis", "Preis nicht gut"], ["sonstiges", "Etwas anderes"]] as const;

// Merkt sich das Urteil: bewertete Angebote (außer "gut") meldet die Suche nicht noch einmal
export async function ebayBewerten(r: EbayAngebot, grund: string, notiz?: string) {
  const { error } = await supabase.from("ebay_feedback").upsert({
    schluessel: r.schluessel, grund, notiz: notiz?.trim() || null, art: r.art, titel: r.titel, angebot: r.text, url: r.url, bild_url: r.bild_url, card_id: r.card_id, item_id: r.item_id, sprache: r.sprache, zustand: r.zustand,
    preis: (r.preis ?? 0) + (r.versand ?? 0), vergleich: r.vergleich,
  }, { onConflict: "user_id,schluessel" });
  if (error) throw new Error(error.message);
}

export function EbayFeedback({ r, onFertig }: { r: EbayAngebot; onFertig: (grund: string) => Promise<void> | void }) {
  const [grund, setGrund] = useState<string | null>(null);
  const [notiz, setNotiz] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const senden = async () => {
    if (!grund) return;
    setBusy(true); setErr("");
    try { await ebayBewerten(r, grund, notiz); await onFertig(grund); } catch (e: any) { setErr(`Speichern hat nicht geklappt: ${e?.message ?? e}`); }
    setBusy(false);
  };
  return (
    <View style={{ marginTop: 10 }}>
      <Txt bold>Wie war dieses Angebot?</Txt>
      <Row>{GRUENDE.map(([k, l]) => <Chip key={k} label={l} on={grund === k} onPress={() => setGrund(k)} />)}</Row>
      {grund ? <Field label="Genauer beschreiben (freiwillig)" value={notiz} onChangeText={(x) => setNotiz(x.slice(0, 500))} placeholder="z. B. ist italienisch" /> : null}
      {grund ? <Sub>{grund === "gut" ? "Das Angebot bleibt in der Liste." : "Das Angebot verschwindet und wird nicht noch einmal gemeldet."}</Sub> : null}
      {err ? <Sub style={{ color: "#fb7185" }}>{err}</Sub> : null}
      {grund ? <Btn title="Feedback speichern" onPress={senden} busy={busy} /> : null}
    </View>
  );
}
