import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, View } from "react-native";
import { Btn, Empty, Field, Pill, Screen, Sub, Thumb, Txt } from "../components/ui";
import { cardName, setTitle } from "../lib/labels";
import { useApp } from "../lib/session";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";

type Nachricht = { von: "claude" | "nutzer"; text: string; am: string | null };
type Meldung = { id: string; user_id: string | null; verlauf: Nachricht[] | null; erstellt_am: string; card_id: string | null; art: string; text: string | null; status: string; antwort: string | null; bearbeitet_am: string | null };

const STATUS: Record<string, { label: string; tone: "accent" | "good" | "bad" | "muted" }> = {
  offen: { label: "Offen", tone: "accent" },
  erledigt: { label: "Erledigt", tone: "good" },
  abgelehnt: { label: "Kein Fehler gefunden", tone: "muted" },
  rueckfrage: { label: "Rückfrage", tone: "bad" },
};
const datum = (iso: string) => {
  const d = new Date(iso), z = (n: number) => String(n).padStart(2, "0");
  return `${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}`;
};

// Antwortfeld: schickt die Antwort ab; die Meldung ist danach wieder offen und wird erneut geprüft.
function Antworten({ m, onDone }: { m: Meldung; onDone: () => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [offen, setOffen] = useState(m.status === "rueckfrage");
  const senden = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("fehlermeldung_antworten", { p_id: m.id, p_text: text.trim() });
    if (error) { setBusy(false); Alert.alert("Senden hat nicht geklappt", error.message); return; }
    await onDone(); setBusy(false);
  };
  if (!offen) return <Btn kind="ghost" title="Stimmt nicht? Antworten" onPress={() => setOffen(true)} />;
  return (
    <View style={{ marginTop: 10 }}>
      <Field label="Deine Antwort" value={text} onChangeText={setText} multiline maxLength={2000} />
      <Btn title="Antwort senden" onPress={senden} disabled={!text.trim()} busy={busy} />
    </View>
  );
}

// Fehlermeldungen mit Status, Antworten und Rückfragen (erreichbar über "Mehr"). Rückfragen stehen oben, sonst neueste zuerst.
// Wer welche Meldungen sieht, regelt die Datenbank (Policy fm_select): Leander alle, sonst jeder nur die eigenen.
export default function Meldungen() {
  const { session } = useApp();
  const router = useRouter();
  const t = useTheme();
  const userId = session?.user.id;
  const [rows, setRows] = useState<Meldung[]>([]);
  const [karten, setKarten] = useState<Map<string, any>>(new Map());
  const [busy, setBusy] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);

  const laden = useCallback(async () => {
    if (!userId) return;
    setBusy(true);
    const { data, error } = await supabase.from("fehlermeldungen").select("id,user_id,verlauf,erstellt_am,card_id,art,text,status,antwort,bearbeitet_am")
      .order("erstellt_am", { ascending: false }).limit(200);
    if (error) { setFehler(error.message); setBusy(false); return; }
    const alle = (data ?? []) as Meldung[];
    const liste = [...alle.filter((m) => m.status === "rueckfrage"), ...alle.filter((m) => m.status !== "rueckfrage")];
    const ids = [...new Set(liste.map((m) => m.card_id).filter((x): x is string => !!x))];
    const map = new Map<string, any>();
    for (let i = 0; i < ids.length; i += 100) {
      const { data: k } = await supabase.from("cards").select("id,number,name_en,name_de,name_ja,name_ko,name_zh,image_url,sets(name_en,name_de,name_ja,name_ko,name_zh,region)").in("id", ids.slice(i, i + 100));
      for (const c of (k ?? []) as any[]) map.set(c.id, c);
    }
    setFehler(null); setKarten(map); setRows(liste); setBusy(false);
  }, [userId]);
  useFocusEffect(useCallback(() => { laden(); }, [laden]));

  return (
    <Screen>
      <FlatList data={rows} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={busy && rows.length > 0} onRefresh={laden} tintColor={t.accent} />}
        ListHeaderComponent={fehler && rows.length ? <Sub style={{ marginBottom: 10 }}>Aktualisieren hat nicht geklappt: {fehler}</Sub> : undefined}
        ListEmptyComponent={<Empty text={busy ? "Lade …" : fehler ? `Laden hat nicht geklappt: ${fehler}` : "Du hast noch keine Fehler gemeldet. Das geht ganz unten auf jeder Kartenseite."} />}
        renderItem={({ item: m }) => {
          const k = m.card_id ? karten.get(m.card_id) : null;
          const s = STATUS[m.status] ?? { label: m.status, tone: "muted" as const };
          return (
            <Pressable disabled={!k} onPress={() => router.push(`/card/${encodeURIComponent(k.id)}`)}
              style={{ backgroundColor: t.card, borderRadius: 14, borderColor: t.line, borderWidth: 1, padding: 12, marginBottom: 10 }}>
              <View style={{ flexDirection: "row", gap: 12 }}>
                {k ? <Thumb uri={k.image_url} /> : null}
                <View style={{ flex: 1 }}>
                  <Txt bold>{k ? cardName(k) : "Karte nicht gefunden"}</Txt>
                  {k ? <Sub>{[setTitle(k.sets), k.number ? `Nr. ${k.number}` : null].filter(Boolean).join(" · ")}</Sub> : null}
                  <Sub>Gemeldet am {datum(m.erstellt_am)}{m.user_id === userId ? " von dir" : " von einem anderen Konto"}</Sub>
                  <View style={{ flexDirection: "row", flexWrap: "wrap" }}><Pill label={s.label} tone={s.tone} /><Pill label={m.art} /></View>
                </View>
              </View>
              {m.text ? <Txt style={{ marginTop: 10 }}>{m.text}</Txt> : null}
              {(m.verlauf ?? []).map((n, i) => (
                <View key={i} style={{ marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: n.von === "claude" ? t.card2 : t.chip, marginLeft: n.von === "claude" ? 0 : 24 }}>
                  <Sub>{n.von === "claude" ? "Claude" : "Antwort"}{n.am ? ` am ${datum(n.am)}` : ""}</Sub>
                  <Txt style={{ marginTop: 2 }}>{n.text}</Txt>
                </View>
              ))}
              <View style={{ marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: t.card2 }}>
                {m.antwort ? <>
                  <Sub>Claude{m.bearbeitet_am ? ` am ${datum(m.bearbeitet_am)}` : ""}</Sub>
                  <Txt style={{ marginTop: 2 }}>{m.antwort}</Txt>
                </> : <Sub>{m.status === "offen" ? m.verlauf?.length ? "Die Antwort ist angekommen und wird automatisch geprüft." : "Noch keine Antwort. Die Meldung wird automatisch geprüft." : "Keine Antwort hinterlegt."}</Sub>}
              </View>
              {m.status === "rueckfrage" || m.status === "abgelehnt" ? <Antworten m={m} onDone={laden} /> : null}
            </Pressable>
          );
        }} />
    </Screen>
  );
}
