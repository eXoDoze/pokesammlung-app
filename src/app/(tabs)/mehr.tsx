import * as Updates from "expo-updates";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Alert, Platform, ScrollView, Share } from "react-native";
import { getPageFlip, setPageFlip } from "../../lib/binder";
import { buildCollectionCsv } from "../../lib/export";
import { Btn, Chip, Field, H, Row, Screen, Sub, Txt } from "../../components/ui";
import { useApp } from "../../lib/session";
import { supabase } from "../../lib/supabase";

export default function Mehr() {
  const { session, collections, active, setActive, reloadCollections } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [updBusy, setUpdBusy] = useState(false);
  const [updInfo, setUpdInfo] = useState(Platform.OS === "web" ? "Updates gibt es nur in der App." : Updates.isEnabled ? "Neue Versionen werden beim Start automatisch geladen und beim nächsten Öffnen aktiv." : "Update-Funktion in dieser Version nicht aktiv.");
  const checkUpdate = async () => {
    if (Platform.OS === "web" || !Updates.isEnabled) return Alert.alert("Update", "In dieser Version nicht verfügbar.");
    setUpdBusy(true);
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) { setUpdInfo("Du hast die neueste Version."); return; }
      await Updates.fetchUpdateAsync();
      Alert.alert("Update geladen", "Die App startet jetzt neu.", [{ text: "OK", onPress: () => Updates.reloadAsync() }]);
    } catch (e: any) { setUpdInfo("Prüfung fehlgeschlagen: " + (e?.message ?? "unbekannt")); }
    finally { setUpdBusy(false); }
  };

  const [expBusy, setExpBusy] = useState(false);
  const [expKind, setExpKind] = useState<"owned" | "verkauf" | "wishlist" | "closed">("owned");
  const exportCsv = async () => {
    if (!active) return;
    setExpBusy(true);
    try {
      const statuses = expKind === "owned" || expKind === "verkauf" ? ["owned"] : expKind === "wishlist" ? ["wishlist"] : ["sold", "traded"];
      const { csv, rows } = await buildCollectionCsv(active.id, statuses, expKind === "verkauf");
      if (!rows) { Alert.alert("Export", "In dieser Auswahl gibt es keine Einträge."); return; }
      // Als Text teilen: z. B. an Drive, Notizen, E-Mail oder Dateien-App senden und dort als .csv speichern
      await Share.share({ title: `${active.name}.csv`, message: csv });
    } catch (e: any) { Alert.alert("Export fehlgeschlagen", e?.message ?? "unbekannter Fehler"); }
    finally { setExpBusy(false); }
  };

  const [flip, setFlip] = useState(true);
  useEffect(() => { getPageFlip().then(setFlip); }, []);
  const [newName, setNewName] = useState("");
  const rename = async () => {
    if (!active || !newName.trim()) return;
    const { error } = await supabase.from("collections").update({ name: newName.trim() }).eq("id", active.id);
    if (error) return Alert.alert("Fehler", error.message);
    setNewName(""); await reloadCollections();
  };

  const removeCollection = async () => {
    if (!active) return;
    if (collections.length < 2) return Alert.alert("Nicht möglich", "Die letzte Sammlung kann nicht gelöscht werden.");
    const [it, bi] = await Promise.all([
      supabase.from("collection_items").select("id", { count: "exact", head: true }).eq("collection_id", active.id),
      supabase.from("binders").select("id", { count: "exact", head: true }).eq("collection_id", active.id),
    ]);
    if ((it.count ?? 0) > 0 || (bi.count ?? 0) > 0)
      return Alert.alert("Sammlung nicht leer", `„${active.name}“ enthält noch ${it.count ?? 0} Einträge und ${bi.count ?? 0} Binder. Verschiebe sie zuerst in eine andere Sammlung oder lösche sie, dann kannst du die Sammlung löschen.`);
    const rest = collections.find((c) => c.id !== active.id);
    Alert.alert("Sammlung löschen?", `Die leere Sammlung „${active.name}“ wird gelöscht. Das kann nicht rückgängig gemacht werden.`, [
      { text: "Abbrechen", style: "cancel" },
      { text: "Löschen", style: "destructive", onPress: async () => {
        const { error } = await supabase.from("collections").delete().eq("id", active.id);
        if (error) return Alert.alert("Fehler", error.message);
        if (rest) setActive(rest.id);
        await reloadCollections();
      } },
    ]);
  };

  const create = async () => {
    if (!session || !name.trim()) return;
    const { data, error } = await supabase.from("collections").insert({ owner_id: session.user.id, name: name.trim() }).select("id").single();
    if (error) return Alert.alert("Fehler", error.message);
    setName(""); await reloadCollections(); if (data) setActive(data.id);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Sub>Angemeldet als</Sub>
        <Txt bold>{session?.user.email}</Txt>
        <H>Meine Sammlungen</H>
        <Row>{collections.map((c) => <Chip key={c.id} label={c.name} on={c.id === active?.id} onPress={() => setActive(c.id)} />)}</Row>
        {active && (
          <>
            <Field label={`„${active.name}“ umbenennen`} value={newName} onChangeText={setNewName} placeholder="Neuer Name" />
            <Btn title="Umbenennen" kind="ghost" onPress={rename} disabled={!newName.trim()} />
            <Btn title={`„${active.name}“ löschen (nur wenn leer)`} kind="danger" onPress={removeCollection} />
          </>
        )}
        <Field label="Neue Sammlung" value={name} onChangeText={setName} placeholder="z. B. Vintage, Japanisch, Duplikate" />
        <Btn title="Sammlung anlegen" kind="ghost" onPress={create} disabled={!name.trim()} />
        <H>Preise</H>
        <Sub>
          Der Wert einer Karte ist der günstigste Preis im gewählten Zustand (alle Verkäufer, Cardmarket); zusätzlich siehst du den günstigsten Preis von Verkäufern aus Deutschland. Fehlt der Zustandspreis, zeigt die App den Cardmarket-Durchschnitt (Ø 7 Tage; der Ab-Preis ist oft eine schlechte Karte in fremder Sprache), nur bei Karten aus gemischten Sprachprodukten bleibt der Wert leer. Ein selbst gesetzter Wert hat immer Vorrang. Zustandspreise werden wöchentlich (ab 25 €) bzw. monatlich aktualisiert.
        </Sub>
        <H>Export</H>
        <Sub>Exportiert die gewählte Sammlung „{active?.name ?? "–"}“ als CSV-Tabelle (Name, Sprache, Set, Nummer, Zustand, Menge, Marktwert, Cardmarket- und eBay-Link, Bild-URL, Einkaufspreis, Notiz u. a.), z. B. zum Einstellen bei Cardmarket oder eBay. Die Datei teilst du über das Android-Menü, etwa an Google Drive, E-Mail oder Notizen.</Sub>
        <Row><Chip label="Sammlung" on={expKind === "owned"} onPress={() => setExpKind("owned")} /><Chip label="🏷️ Zum Verkauf" on={expKind === "verkauf"} onPress={() => setExpKind("verkauf")} /><Chip label="Wunschliste" on={expKind === "wishlist"} onPress={() => setExpKind("wishlist")} /><Chip label="Verkauft & getauscht" on={expKind === "closed"} onPress={() => setExpKind("closed")} /></Row>
        <Btn title="Als CSV exportieren" kind="ghost" onPress={exportCsv} busy={expBusy} disabled={!active} />
        <H>Binder</H>
        <Sub>Beim Seitenwechsel im Binder (3×3 / 4×3) wie ein Buch umblättern.</Sub>
        <Row><Chip label="Umblätter-Animation: an" on={flip} onPress={() => { setFlip(true); setPageFlip(true); }} /><Chip label="aus" on={!flip} onPress={() => { setFlip(false); setPageFlip(false); }} /></Row>
        <H>Fehlermeldungen</H>
        <Sub>Gemeldete Fehler mit Status und Antwort. Rückfragen kannst du dort direkt beantworten.</Sub>
        <Btn title="Meldungen ansehen" kind="ghost" onPress={() => router.push("/meldungen")} />
        <H>App-Update</H>
        <Sub>{updInfo}</Sub>
        <Btn title="Nach Update suchen" kind="ghost" onPress={checkUpdate} busy={updBusy} />
        <H>Konto</H>
        <Btn title="Abmelden" kind="danger" onPress={() => supabase.auth.signOut()} />
      </ScrollView>
    </Screen>
  );
}
