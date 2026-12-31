import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, ScrollView, View } from "react-native";
import { PfeilKreis } from "../../components/Aufklapp";
import { Screen, Sub, Txt } from "../../components/ui";
import { useTheme } from "../../lib/theme";

const ZIELE = [
  { icon: "albums", titel: "Karten", text: "Einzelkarten nach Name, Nummer oder Set", href: "/karten-suche" },
  { icon: "cube", titel: "Sealed", text: "Displays, Top-Trainer-Boxen, Tins, Booster …", href: "/sealed-suche" },
] as const;

// Erst auswählen, was gesucht wird, dann öffnet sich das passende Suchfenster
export default function SucheAuswahl() {
  const t = useTheme();
  const router = useRouter();
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        <Txt bold style={{ fontSize: 18, marginBottom: 2 }}>Was suchst du?</Txt>
        {ZIELE.map((z) => (
          <Pressable key={z.href} onPress={() => router.push(z.href as any)} style={{ flexDirection: "row", alignItems: "center", gap: 16, backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 20, padding: 20 }}>
            <View style={{ width: 60, height: 60, borderRadius: 18, backgroundColor: t.chip, alignItems: "center", justifyContent: "center" }}><Ionicons name={z.icon} size={30} color={t.accent} /></View>
            <View style={{ flex: 1 }}><Txt bold style={{ fontSize: 19 }}>{z.titel}</Txt><Sub>{z.text}</Sub></View>
            <PfeilKreis />
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}
