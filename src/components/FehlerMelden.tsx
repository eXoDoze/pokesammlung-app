import React, { useState } from "react";
import { Alert, View } from "react-native";
import { supabase } from "../lib/supabase";
import { Btn, Chip, Field, Sub, Txt } from "./ui";

export const FEHLER_ARTEN = [
  "Preis falsch", "Zustandspreis falsch", "Version falsch", "Set falsch", "Bild falsch", "Sprache falsch",
  "Name falsch", "Nummer falsch", "Seltenheit falsch", "Holo-Effekt falsch", "Doppelte Karte", "Sonstiges",
];

// Meldeformular für Fehler auf einer Karten- oder Eintragsseite. Die Meldung landet in der Tabelle "fehlermeldungen".
export function FehlerMelden({ cardId, variantId, itemId }: { cardId?: string | null; variantId?: string | null; itemId?: string | null }) {
  const [art, setArt] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function senden() {
    if (!art) return;
    setBusy(true);
    const { error } = await supabase.from("fehlermeldungen").insert({ card_id: cardId ?? null, variant_id: variantId ?? null, item_id: itemId ?? null, art, text: text.trim() || null });
    setBusy(false);
    if (error) { Alert.alert("Senden hat nicht geklappt", error.message); return; }
    setDone(true); setArt(null); setText("");
  }

  if (done) return (
    <View style={{ padding: 16 }}>
      <Txt bold>Danke, die Meldung ist angekommen.</Txt>
      <Sub>Sie wird automatisch geprüft und bei einem echten Fehler korrigiert.</Sub>
      <View style={{ height: 8 }} /><Btn kind="ghost" title="Noch einen Fehler melden" onPress={() => setDone(false)} />
    </View>
  );
  return (
    <View style={{ padding: 16 }}>
      <Sub style={{ marginBottom: 8 }}>Was stimmt nicht?</Sub>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {FEHLER_ARTEN.map((a) => <Chip key={a} label={a} on={art === a} onPress={() => setArt(a)} />)}
      </View>
      <Field label="Kurze Beschreibung (optional, z. B. was richtig wäre)" value={text} onChangeText={setText} multiline />
      <Btn title="Fehler senden" onPress={senden} disabled={!art} busy={busy} />
    </View>
  );
}
