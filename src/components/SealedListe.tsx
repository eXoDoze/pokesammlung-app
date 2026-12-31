import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { eur } from "../lib/labels";
import { SealedTreffer, sealedArt } from "../lib/sealed";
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

export function SealedListe({ rows, leer, kopf, fuss, onEnde }: { rows: SealedTreffer[]; leer: string; kopf?: React.ReactElement; fuss?: React.ReactElement | null; onEnde?: () => void }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <FlatList data={rows} keyExtractor={(r) => String(r.product_id)} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, maxWidth: 760, width: "100%", alignSelf: "center" }}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onEndReached={onEnde} onEndReachedThreshold={0.6} ListHeaderComponent={kopf} ListFooterComponent={fuss ?? undefined} ListEmptyComponent={<Empty text={leer} />}
      renderItem={({ item: r }) => (
        <Pressable onPress={() => router.push(`/sealed/${r.product_id}` as any)} style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 16, padding: 10, marginBottom: 8 }}>
          <SealedBild p={r} w={64} />
          <View style={{ flex: 1 }}>
            <Txt bold numberOfLines={2}>{r.name}</Txt>
            <Sub numberOfLines={1}>{sealedArt(r.art).label}{r.set_name ? ` · ${r.set_name}` : ""}</Sub>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Txt bold>{r.preis != null ? `Ø ${eur(r.preis)}` : "–"}</Txt>
            {r.ab != null ? <Sub>ab {eur(r.ab)}</Sub> : null}
          </View>
        </Pressable>
      )} />
  );
}
