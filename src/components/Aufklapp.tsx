import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, View } from "react-native";
import { useTheme } from "../lib/theme";
import { Sub, Txt } from "./ui";

// Rahmen für mehrere aufklappbare Zeilen (gleiche Karte wie die Panels im Rest der App).
export function AufklappBox({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <View style={{ marginTop: 14, borderRadius: 20, backgroundColor: t.card, borderColor: t.line, borderWidth: 1, overflow: "hidden" }}>{children}</View>;
}

// Runder Pfeil-Knopf. Echtes Symbol statt Textzeichen, damit der Pfeil in jeder Richtung genau mittig sitzt.
export function PfeilKreis({ open }: { open?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.chip, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={open === undefined ? "chevron-forward" : open ? "chevron-up" : "chevron-down"} size={16} color={t.accent} />
    </View>
  );
}

// Eine Zeile mit Titel, optionaler Unterzeile und rundem Pfeil-Knopf. open = undefined: Pfeil nach rechts (öffnet eine andere Seite).
export function AufklappZeile({ title, sub, open, onPress, last }: { title: string; sub?: string; open?: boolean; onPress: () => void; last?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 16, borderBottomColor: t.line, borderBottomWidth: last ? 0 : 1 }}>
      <View style={{ flex: 1 }}><Txt bold>{title}</Txt>{sub ? <Sub>{sub}</Sub> : null}</View>
      <PfeilKreis open={open} />
    </Pressable>
  );
}
