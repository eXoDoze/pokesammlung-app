import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Updates from "expo-updates";
import React, { useEffect, useRef } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";
import { AppProvider, useApp } from "../lib/session";
import { useTheme } from "../lib/theme";
import { warmUpScanServer } from "../lib/imageScan";
import { installiereFehlerbericht, meldeFehler } from "../lib/fehlerbericht";

installiereFehlerbericht();

// Beim Start nach App-Updates suchen, im Hintergrund laden und dann fragen: später oder jetzt neu starten.
function UpdatePrompt() {
  const { isUpdatePending } = Updates.useUpdates();
  const asked = useRef(false);
  useEffect(() => {
    warmUpScanServer(); // Bildserver beim App-Start wecken, damit er beim Scannen schon bereit ist
    if (!Updates.isEnabled) return;
    (async () => {
      try {
        const started = Date.now();
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) {
          await Updates.fetchUpdateAsync();
          // Kommt das Update in den ersten Sekunden nach dem Start an, startet die App sofort neu (ein Start genügt).
          // Später (z. B. mitten im Scannen) wird nur gefragt, siehe unten.
          if (Date.now() - started < 15000) await Updates.reloadAsync();
        }
      } catch { /* offline o. ä.: ignorieren */ }
    })();
  }, []);
  useEffect(() => {
    if (!isUpdatePending || asked.current) return;
    asked.current = true;
    Alert.alert("Update verfügbar", "Eine neue Version der App ist bereit.", [
      { text: "Später", style: "cancel" },
      { text: "Jetzt installieren", onPress: () => { Updates.reloadAsync().catch(() => {}); } },
    ]);
  }, [isUpdatePending]);
  return null;
}

function Gate() {
  const { session, ready } = useApp();
  const segments = useSegments();
  const router = useRouter();
  const t = useTheme();

  useEffect(() => {
    if (!ready) return;
    const onLogin = segments[0] === "login";
    if (!session && !onLogin) router.replace("/login");
    if (session && onLogin) router.replace("/");
  }, [session, ready, segments]);

  if (!ready) return <View style={{ flex: 1, justifyContent: "center", backgroundColor: t.bg }}><ActivityIndicator /></View>;
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: t.card }, headerTintColor: t.text, contentStyle: { backgroundColor: t.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="set/[setId]" options={{ title: "Set" }} />
      <Stack.Screen name="card/[cardId]" options={{ title: "Karte" }} />
      <Stack.Screen name="item/[itemId]" options={{ title: "Sammlungseintrag" }} />
      <Stack.Screen name="tag/[tagKey]" options={{ title: "Typ" }} />
      <Stack.Screen name="bestand" options={{ title: "Sammlung" }} />
      <Stack.Screen name="scan" options={{ title: "Karte scannen" }} />
      <Stack.Screen name="mastersets" options={{ title: "Mastersets" }} />
      <Stack.Screen name="investiert" options={{ title: "Investiert" }} />
      <Stack.Screen name="benachrichtigungen" options={{ title: "Benachrichtigungen" }} />
      <Stack.Screen name="sealed/[sealedId]" options={{ title: "Sealed" }} />
      <Stack.Screen name="karten-suche" options={{ title: "Karten suchen" }} />
      <Stack.Screen name="sealed-suche" options={{ title: "Sealed suchen" }} />
      <Stack.Screen name="sealed-hinzufuegen" options={{ title: "Zur Sammlung hinzufügen" }} />
      <Stack.Screen name="sealed-bestand" options={{ title: "Sealed" }} />
      <Stack.Screen name="wunschliste" options={{ title: "Wunschliste" }} />
      <Stack.Screen name="karte-hinzufuegen" options={{ title: "Zur Sammlung hinzufügen" }} />
      <Stack.Screen name="card-versions" options={{ title: "Weitere Versionen" }} />
      <Stack.Screen name="binder-liste" options={{ title: "Binder" }} />
      <Stack.Screen name="binder-inhalt" options={{ title: "Binder" }} />
      <Stack.Screen name="binder-karte-waehlen" options={{ title: "Karte auswählen" }} />
      <Stack.Screen name="binder-neue-karte" options={{ title: "Neue Karte suchen" }} />
      <Stack.Screen name="meldungen" options={{ title: "Fehlermeldungen" }} />
      <Stack.Screen name="custom-card" options={{ title: "Eigene Karte anlegen" }} />
    </Stack>
  );
}

// Fängt Darstellungsfehler einzelner Seiten ab, meldet sie und bietet "Nochmal versuchen" statt eines weißen Bildschirms
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => { meldeFehler(error, "seite"); }, [error]);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#1a1040" }}>
      <Text style={{ color: "#fff", fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Hier ist etwas schiefgelaufen</Text>
      <Text style={{ color: "#c9c2f0", textAlign: "center", marginBottom: 16 }}>Der Fehler wurde automatisch gemeldet.</Text>
      <Pressable onPress={() => { retry().catch(() => {}); }} style={{ backgroundColor: "#8b6cf0", paddingVertical: 12, paddingHorizontal: 24, borderRadius: 24 }}>
        <Text style={{ color: "#fff", fontWeight: "700" }}>Nochmal versuchen</Text>
      </Pressable>
    </View>
  );
}

export default function Root() {
  return (
    <AppProvider>
      <StatusBar style="light" />
      <UpdatePrompt />
      <Gate />
    </AppProvider>
  );
}
