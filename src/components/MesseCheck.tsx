import React, { useState } from "react";
import { Text, View } from "react-native";
import { Btn, Chip, Field } from "./ui";
import type { Variant } from "../lib/data";
import { CONDITIONS, cmLanguage, ersatzHinweis, eur, isFirstEd } from "../lib/labels";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";

const LIVE_LANG: Record<string, string> = { japan: "ja", korea: "ko", china: "zh-cn", taiwan: "zh-tw" };

type Props = { cardId: string; setId: string; region: string; wishVariantId?: string | null; wishCondition?: string | null; onWishlist?: boolean; onAddWish?: (condition: string, variantId: string | null) => Promise<void> };

// Messe-Check: Standpreis + Zustand eingeben, die App fragt Cardmarket live ab und sagt, ob der Preis gut ist
export function MesseCheck({ cardId, setId, region, wishVariantId, wishCondition, onWishlist, onAddWish }: Props) {
  const t = useTheme();
  const [cond, setCond] = useState(wishCondition && CONDITIONS.some((c) => c.code === wishCondition) ? wishCondition : "NM");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [wished, setWished] = useState(!!onWishlist);
  const [wishBusy, setWishBusy] = useState(false);
  const [res, setRes] = useState<{ text: string; tone: "good" | "ok" | "bad" | "none" } | null>(null);

  const check = async () => {
    const stand = Number(price.replace(",", "."));
    setBusy(true); setRes(null);
    try {
      const { data: vs } = await supabase.from("card_variants").select("id,finish,subtype,stamps,cardmarket_product_id,cm_version,version_name,asia_product").eq("card_id", cardId);
      const list = (vs ?? []) as Variant[];
      const v = list.find((x) => x.id === wishVariantId) ?? list[0];
      if (!v) throw new Error("Keine Cardmarket-Version für diese Karte hinterlegt");
      const { data, error } = await supabase.functions.invoke("live-price", {
        body: { card_id: cardId, variant_id: v.id, language: cmLanguage(setId, LIVE_LANG[region] ?? "de"), condition: cond, finish: v.finish, first_ed: isFirstEd(v.subtype, v.stamps) },
      });
      if (error) throw new Error(error.message);
      if ((data as any)?.error) throw new Error((data as any).error);
      const d = data as { all: number | null; de: number | null; offers: number; fallback?: boolean; price_condition?: string };
      const hint = d.fallback && d.price_condition ? ` · ${ersatzHinweis(cond, d.price_condition)}` : "";
      if (d.all == null) { setRes({ tone: "none", text: "Auf Cardmarket gibt es aktuell kein Angebot in diesem Zustand – kein Vergleich möglich." }); }
      else if (!Number.isFinite(stand) || stand <= 0) { setRes({ tone: "none", text: `Günstigstes Angebot (${cond}): ${eur(d.all)}${d.de != null ? ` · nur Deutschland ${eur(d.de)}` : ""} · ${d.offers} Angebote${hint}. Gib oben den Messepreis ein, dann bewerte ich ihn.` }); }
      else {
        const ref = d.all;
        const diff = ((stand - ref) / ref) * 100;
        const tone = stand <= ref * 1.05 ? "good" : stand <= ref * 1.25 ? "ok" : "bad";
        const head = tone === "good" ? "✅ Guter Preis" : tone === "ok" ? "🟡 Etwas über Cardmarket" : "❌ Zu teuer";
        setRes({ tone, text: `${head}: ${eur(stand)} am Stand vs. ${eur(ref)} günstigstes Angebot (${diff >= 0 ? "+" : ""}${Math.round(diff)} %)${d.de != null ? ` · nur Deutschland ${eur(d.de)}` : ""} · ${d.offers} Angebote${hint}` });
      }
    } catch (e: any) {
      setRes({ tone: "none", text: `Preis konnte nicht geladen werden: ${e.message ?? e}` });
    }
    setBusy(false);
  };

  const color = res?.tone === "good" ? t.good : res?.tone === "bad" ? t.bad : t.text;
  return (
    <View style={{ marginTop: 8 }}>
      <Field label="Preis am Messestand (€)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {CONDITIONS.map((c) => <Chip key={c.code} klein label={c.label} on={cond === c.code} onPress={() => setCond(c.code)} />)}
      </View>
      <Btn title="Live bei Cardmarket prüfen" onPress={check} busy={busy} />
      {res && <Text style={{ color, marginTop: 8, fontSize: 13, fontWeight: "600" }}>{res.text}</Text>}
      {onAddWish && (
        <View style={{ marginTop: 8 }}>
          {wished
            ? <Text style={{ color: t.good, fontWeight: "700" }}>⭐ Steht auf deiner Wunschliste</Text>
            : <Btn kind="ghost" busy={wishBusy} title={res?.tone === "bad" || res?.tone === "ok" ? "Zu teuer? Trotzdem auf die Wunschliste (für später)" : "Auf die Wunschliste setzen"}
                onPress={async () => { setWishBusy(true); try { await onAddWish(cond, wishVariantId ?? null); setWished(true); } catch (e: any) { setRes({ tone: "none", text: `Wunschliste: ${e.message ?? e}` }); } setWishBusy(false); }} />}
        </View>
      )}
    </View>
  );
}
