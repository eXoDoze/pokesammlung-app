import React from "react";
import { View } from "react-native";
import { useApp } from "../lib/session";
import { Chip, Row, Sub } from "./ui";

// Auswahl der Ziel-Sammlung beim Hinzufügen (nur sichtbar, wenn es mehr als eine Sammlung gibt).
export function ZielSammlung({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  const { collections, active } = useApp();
  if (collections.length < 2) return null;
  const cur = value ?? active?.id ?? null;
  return (
    <View style={{ marginBottom: 10 }}>
      <Sub>In welche Sammlung?</Sub>
      <Row>{collections.map((c) => <Chip key={c.id} label={c.name} on={c.id === cur} onPress={() => onChange(c.id)} />)}</Row>
    </View>
  );
}
