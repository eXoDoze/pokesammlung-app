import React from "react";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "../lib/theme";
import { Sub, Txt } from "./ui";

// Rahmen für mehrere aufklappbare Zeilen (gleiche Karte wie die Panels im Rest der App).
export function AufklappBox({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <View style={{ marginTop: 14, borderRadius: 20, backgroundColor: t.card, borderColor: t.line, borderWidth: 1, overflow: "hidden" }}>{children}</View>;
}

// Eine Zeile mit Titel, optionaler Unterzeile und rundem Pfeil-Knopf. open = undefined: Pfeil nach rechts (öffnet eine andere Seite).
export function AufklappZeile({ title, sub, open, onPress, last }: { title: string; sub?: string; open?: boolean; onPress: () => void; last?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 16, borderBottomColor: t.line, borderBottomWidth: last ? 0 : 1 }}>
      <View style={{ flex: 1 }}><Txt bold>{title}</Txt>{sub ? <Sub>{sub}</Sub> : null}</View>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.chip, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: t.accent, fontSize: 18, fontWeight: "700", transform: [{ rotate: open === undefined ? "0deg" : open ? "-90deg" : "90deg" }] }}>›</Text>
      </View>
    </Pressable>
  );
}
