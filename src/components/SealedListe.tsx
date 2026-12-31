import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { eur } from "../lib/labels";
import { SealedTreffer, sealedArt } from "../lib/sealed";
import { useApp } from "../lib/session";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";
import { Empty, Sub, Txt } from "./ui";

// Produktbild; ohne Bild das Set-Logo, sonst ein Symbol für die Produktart
export function SealedBild({ p, w }: { p: { art: string; image_url: string | null; logo_url?: string | null; sets?: { logo_url: string | null; cover_url: string | null } | null }; w: number }) {
  const t = useTheme();
  const [kaputt, setKaputt] = React.useState(false);
  const uri = p.image_url && !kaputt ? p.image_url : p.logo_url ?? p.sets?.logo_url ?? p.sets?.cover_url ?? null;
  return (
    <View style={{ width: w, height: w, borderRadius: Math.min(16, w / 6), backgroundColor: p.image_url && !kaputt ? "#ffffff" : t.chip, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {uri ? <Image source={{ uri }} onError={() => setKaputt(true)} style={{ width: "88%", height: p.image_url && !kaputt ? "88%" : "55%" }} contentFit="contain" /> : null}
      {!p.image_url || kaputt ? <Text style={{ fontSize: Math.max(12, w * (uri ? 0.2 : 0.45)) }}>{sealedArt(p.art).icon}</Text> : null}
    </View>
  );
}

export function SealedListe({ rows, leer, kopf, fuss, onEnde, lang }: { lang?: string; rows: SealedTreffer[]; leer: string; kopf?: React.ReactElement; fuss?: React.ReactElement | null; onEnde?: () => void }) {
  const t = useTheme();
  const router = useRouter();
  const { active } = useApp();
  // Was liegt schon in der Sammlung? (Produkt -> Stückzahl)
  const [meine, setMeine] = React.useState<Map<number, number>>(new Map());
  useFocusEffect(React.useCallback(() => {
    if (!active) return;
    supabase.from("sealed_items").select("product_id,quantity").eq("collection_id", active.id).eq("status", "owned").limit(1000).then(({ data }) => {
      const m = new Map<number, number>();
      for (const r of (data ?? []) as any[]) m.set(Number(r.product_id), (m.get(Number(r.product_id)) ?? 0) + r.quantity);
      setMeine(m);
    });
  }, [active]));
  return (
    <FlatList data={rows} keyExtractor={(r) => String(r.product_id)} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, maxWidth: 760, width: "100%", alignSelf: "center" }}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onEndReached={onEnde} onEndReachedThreshold={0.6} ListHeaderComponent={kopf} ListFooterComponent={fuss ?? undefined} ListEmptyComponent={<Empty text={leer} />}
      renderItem={({ item: r }) => (
        <Pressable onPress={() => router.push(`/sealed/${r.product_id}${lang ? `?lang=${lang}` : ""}` as any)} style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 16, padding: 10, marginBottom: 8 }}>
          <SealedBild p={r} w={64} />
          <View style={{ flex: 1 }}>
            <Txt bold numberOfLines={2}>{r.name}</Txt>
            <Sub numberOfLines={1}>{sealedArt(r.art).label}{r.set_name ? ` · ${r.set_name}` : ""}</Sub>
            <Sub numberOfLines={1}>{r.preis != null ? `Ø ${eur(r.preis)}` : "Kein Preis"}{r.ab != null ? ` · ab ${eur(r.ab)}` : ""}</Sub>
          </View>
          <View style={{ alignItems: "center", gap: 4 }}>
            <Pressable onPress={() => router.push(`/sealed-hinzufuegen?id=${r.product_id}${lang ? `&vor=${lang}` : ""}` as any)} hitSlop={8} accessibilityLabel={`${r.name} zur Sammlung hinzufügen`} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: t.accent, alignItems: "center", justifyContent: "center" }}><Ionicons name="add" size={24} color="#fff" /></Pressable>
            {meine.get(Number(r.product_id)) ? <Sub style={{ color: t.good, fontWeight: "700" }}>{meine.get(Number(r.product_id))}× da</Sub> : null}
          </View>
        </Pressable>
      )} />
  );
}
