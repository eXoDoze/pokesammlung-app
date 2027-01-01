import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import type { Item } from "../lib/data";
import { cardName, isFirstEd, isShadowless, wunschStart } from "../lib/labels";
import { supabase } from "../lib/supabase";
import { Btn, Sub, Thumb, Txt } from "./ui";

type Ausgabe = { id: string; number: string | null; name_en: string | null; name_de: string | null; name_ja: string | null; name_ko: string | null; name_zh: string | null; image_url: string | null; set_id: string; set_name: string; region: string };
const NAME: Record<string, string> = { international: "Deutsch/Englisch …", japan: "Japanisch", korea: "Koreanisch", china: "Chinesisch" };

// Japanische und europäische Karten sind bei Cardmarket getrennte Produkte: die andere Ausgabe kommt als eigener Wunsch dazu.
// nurWennBekannt: auf der Kartenseite nichts anzeigen, wenn es kein Gegenstück gibt
export function AndereAusgaben({ item, nurWennBekannt }: { item: Item; nurWennBekannt?: boolean }) {
  const router = useRouter();
  const [liste, setListe] = useState<Ausgabe[] | null>(null);
  const [wunsch, setWunsch] = useState<Map<string, string>>(new Map()); // Karte -> vorhandener Wunsch
  const [busy, setBusy] = useState<string | null>(null);
  const region = item.cards.sets?.region ?? "international";
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc("card_versions", { p_card_id: item.card_id });
      if (error) return;
      const l = ((data ?? []) as Ausgabe[]).filter((v) => v.region !== region && NAME[v.region]);
      if (l.length) {
        const w = await supabase.from("collection_items").select("id,card_id").eq("collection_id", item.collection_id).eq("status", "wishlist").in("card_id", l.map((v) => v.id));
        setWunsch(new Map(((w.data ?? []) as any[]).map((x) => [x.card_id, x.id])));
      }
      setListe(l);
    })();
  }, [item.card_id, item.collection_id, region]);

  const dazu = async (a: Ausgabe) => {
    setBusy(a.id);
    const { data: vs, error: e1 } = await supabase.from("card_variants").select("id,finish,subtype,stamps,cardmarket_product_id").eq("card_id", a.id);
    const l = ((vs ?? []) as any[]).filter((x) => x.cardmarket_product_id), v = l.find((x) => x.finish === item.finish) ?? l[0] ?? (vs ?? [])[0];
    const { data, error } = e1 ? { data: null, error: e1 } : await supabase.from("collection_items").insert({
      collection_id: item.collection_id, card_id: a.id, status: "wishlist", quantity: 1, condition: item.condition, ...wunschStart(a.region, a.set_id), is_graded: false,
      variant_id: v?.id ?? null, finish: v?.finish ?? "non_holo", is_first_edition: v ? isFirstEd(v.subtype, v.stamps) : false, is_shadowless: v ? isShadowless(v.subtype) : false,
    }).select("id").single();
    setBusy(null);
    if (error || !data) return Alert.alert("Hat nicht geklappt", error?.message ?? "Bitte noch einmal versuchen.");
    setWunsch((m) => new Map(m).set(a.id, (data as any).id));
  };
  if (!liste || (nurWennBekannt && !liste.length)) return null;
  return (
    <View style={{ marginTop: 16 }}>
      <Txt bold>{region === "international" ? "Auch auf Japanisch suchen?" : "Auch auf Deutsch oder Englisch suchen?"}</Txt>
      <Sub>{liste.length ? "Das ist bei Cardmarket eine eigene Karte mit eigenem Preis. Sie kommt als eigener Eintrag auf deine Wunschliste." : "Zu dieser Karte ist keine passende Ausgabe bekannt."}</Sub>
      {liste.map((a) => {
        const id = wunsch.get(a.id);
        return (
          <View key={a.id} style={{ marginTop: 10 }}>
            <Pressable onPress={() => router.push(`/card/${encodeURIComponent(a.id)}` as any)} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <Thumb uri={a.image_url} w={44} />
              <View style={{ flex: 1 }}><Txt bold numberOfLines={1}>{cardName(a as any)}</Txt><Sub numberOfLines={2}>{NAME[a.region]} · {a.set_name}{a.number ? ` · #${a.number}` : ""}</Sub></View>
            </Pressable>
            {id ? <Btn kind="ghost" title="✓ Auf der Wunschliste · ändern" onPress={() => router.push(`/item/${id}?bearbeiten=1` as any)} /> : <Btn kind="ghost" title="＋ Auch auf die Wunschliste" onPress={() => dazu(a)} busy={busy === a.id} />}
          </View>
        );
      })}
    </View>
  );
}
