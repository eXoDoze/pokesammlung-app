import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SEALED_ART, SealedTreffer } from "../lib/sealed";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";
import { SealedListe } from "./SealedListe";
import { Dropdown, Field, Screen, Sub } from "./ui";

const SEITE = 60;
const REGIONEN = [{ value: "all", label: "Alle Sprachen" }, { value: "international", label: "🌍 Europäisch" }, { value: "japan", label: "🇯🇵 Japanisch" }, { value: "korea", label: "🇰🇷 Koreanisch" }, { value: "china", label: "🇨🇳 Chinesisch" }];

export function SealedSuche({ kopf }: { kopf: React.ReactNode }) {
  const t = useTheme();
  const [q, setQ] = useState("");
  const [art, setArt] = useState("all");
  const [region, setRegion] = useState("all");
  const [rows, setRows] = useState<SealedTreffer[]>([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");
  const lauf = useRef(0);

  const laden = useCallback(async (ab: number) => {
    const my = ++lauf.current;
    setBusy(true); setErr("");
    const { data, error } = await supabase.rpc("search_sealed", { p_q: q.trim(), p_region: region, p_art: art, p_limit: SEITE, p_offset: ab });
    if (my !== lauf.current) return; // veraltete Antwort
    setBusy(false);
    if (error) { setErr(error.message); return; }
    setRows((c) => (ab === 0 ? (data ?? []) : [...c, ...(data ?? [])]) as SealedTreffer[]);
  }, [q, art, region]);
  useEffect(() => { const h = setTimeout(() => laden(0), 300); return () => clearTimeout(h); }, [laden]);
  const total = Number(rows[0]?.total ?? 0);

  return (
    <Screen>
      <View style={{ padding: 16, paddingBottom: 8, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        {kopf}
        <Field label="" value={q} onChangeText={setQ} placeholder="z. B. Obsidianflammen Display, Glurak Kollektion" autoCorrect={false} autoCapitalize="none" />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Dropdown label="Produktart" value={art} options={[{ value: "all", label: "Alle Arten" }, ...SEALED_ART.map((a) => ({ value: a.value, label: `${a.icon} ${a.label}` }))]} onChange={setArt} />
          <Dropdown label="Sprache" value={region} options={REGIONEN} onChange={setRegion} />
        </View>
        {rows.length ? <Sub style={{ marginTop: 6 }}>{total.toLocaleString("de-DE")} {total === 1 ? "Produkt" : "Produkte"} · Ø-Preis über alle Sprachen. Antippen für den Preis in deiner Sprache, ＋ zum Hinzufügen.</Sub> : null}
      </View>
      <SealedListe rows={rows} leer={busy ? "Suche …" : err ? `Fehler: ${err}` : "Kein Sealed-Produkt gefunden."} onEnde={() => { if (!busy && rows.length && rows.length < total) laden(rows.length); }}
        fuss={busy && rows.length ? <ActivityIndicator color={t.accent} style={{ marginVertical: 16 }} /> : null} />
    </Screen>
  );
}
