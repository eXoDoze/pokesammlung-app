import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SEALED_ART, SealedTreffer } from "../lib/sealed";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";
import { SealedListe } from "./SealedListe";
import { Chip, Dropdown, Field, Row, Screen, Sub } from "./ui";

const SEITE = 60;
// Cardmarket führt deutsche und englische Ware als dasselbe Produkt, koreanische meist unter dem japanischen. Nur Chinesisch hat eigene Produkte.
// Die gewählte Sprache wird deshalb an Produktseite und Eingabe weitergegeben.
const SPRACHEN: { value: string; label: string; regionen: string[]; hinweis?: string }[] = [
  { value: "", label: "Alle", regionen: ["all"] },
  { value: "de", label: "Deutsch", regionen: ["international"] },
  { value: "en", label: "Englisch", regionen: ["international"] },
  { value: "ja", label: "Japanisch", regionen: ["japan"] },
  { value: "ko", label: "Koreanisch", regionen: ["korea", "japan"], hinweis: "Koreanische Ware steht bei Cardmarket meist unter dem japanischen Produkt." },
  { value: "zh-cn", label: "Chinesisch", regionen: ["china"] },
];

export function SealedSuche() {
  const t = useTheme();
  const [q, setQ] = useState("");
  const [art, setArt] = useState("all");
  const [lang, setLang] = useState("");
  const sprache = SPRACHEN.find((s) => s.value === lang) ?? SPRACHEN[0];
  const [rows, setRows] = useState<SealedTreffer[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");
  const lauf = useRef(0);
  const zusatz = useRef(0);

  const laden = useCallback(async (ab: number) => {
    const my = ++lauf.current;
    setBusy(true); setErr("");
    // Die letzte Region wird seitenweise geladen; kleine Zusatzregionen (Koreanisch: wenige eigene Produkte) kommen auf Seite 1 komplett dazu
    const { regionen } = SPRACHEN.find((s) => s.value === lang) ?? SPRACHEN[0], haupt = regionen[regionen.length - 1];
    const fragen = (r: string, limit: number, offset: number) => supabase.rpc("search_sealed", { p_q: q.trim(), p_region: r, p_art: art, p_limit: limit, p_offset: offset });
    const [res, ...extra] = await Promise.all([fragen(haupt, SEITE, ab), ...(ab === 0 ? regionen.slice(0, -1).map((r) => fragen(r, 200, 0)) : [])]);
    if (my !== lauf.current) return; // veraltete Antwort
    setBusy(false);
    const fehler = [res, ...extra].find((r) => r.error)?.error;
    if (fehler) { setErr(fehler.message); return; }
    const data = (res.data ?? []) as SealedTreffer[], dazu = extra.flatMap((r) => (r.data ?? []) as SealedTreffer[]);
    if (ab === 0) { zusatz.current = dazu.length; setRows([...dazu, ...data]); setTotal(Number(data[0]?.total ?? 0) + dazu.length); }
    else setRows((c) => [...c, ...data]);
  }, [q, art, lang]);
  useEffect(() => { const h = setTimeout(() => laden(0), 300); return () => clearTimeout(h); }, [laden]);

  return (
    <Screen>
      <View style={{ padding: 16, paddingBottom: 8, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        <Field label="" value={q} onChangeText={setQ} placeholder="z. B. Obsidianflammen Display, Glurak Kollektion" autoCorrect={false} autoCapitalize="none" />
        <Sub>Sprache</Sub>
        <Row>{SPRACHEN.map((s) => <Chip key={s.value} klein label={s.label} on={s.value === lang} onPress={() => setLang(s.value)} />)}</Row>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Dropdown label="Produktart" value={art} options={[{ value: "all", label: "Alle Arten" }, ...SEALED_ART.map((a) => ({ value: a.value, label: `${a.icon} ${a.label}` }))]} onChange={setArt} />
        </View>
        {rows.length ? <Sub style={{ marginTop: 6 }}>{total.toLocaleString("de-DE")} {total === 1 ? "Produkt" : "Produkte"} · {sprache.hinweis ?? "Ø-Preis über alle Sprachen, Preis je Sprache im Produkt"}</Sub> : null}
      </View>
      <SealedListe rows={rows} lang={lang || undefined} leer={busy ? "Suche …" : err ? `Fehler: ${err}` : "Kein Sealed-Produkt gefunden."} onEnde={() => { if (!busy && rows.length && rows.length < total) laden(rows.length - zusatz.current); }}
        fuss={busy && rows.length ? <ActivityIndicator color={t.accent} style={{ marginVertical: 16 }} /> : null} />
    </Screen>
  );
}
