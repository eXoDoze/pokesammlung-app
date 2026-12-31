import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { useApp } from "../lib/session";
import { supabase } from "../lib/supabase";
import { useTheme } from "../lib/theme";

// Glocke oben rechts mit der Zahl ungelesener Benachrichtigungen. Zählt neu bei Seitenwechsel, beim Zurückkehren in die App und alle 5 Minuten.
export function Glocke() {
  const { session } = useApp();
  const router = useRouter();
  const pfad = usePathname();
  const t = useTheme();
  const [n, setN] = useState(0);
  const nutzer = session?.user.id;
  useEffect(() => {
    if (!nutzer) { setN(0); return; }
    let da = true;
    const zaehlen = async () => {
      const { count, error } = await supabase.from("benachrichtigungen").select("id", { count: "exact", head: true }).is("gelesen_am", null)
        .or(`endet_am.is.null,endet_am.gt.${new Date().toISOString()}`); // beendete Auktionen zählen nicht mehr
      if (da && !error) setN(count ?? 0);
    };
    zaehlen();
    const uhr = setInterval(zaehlen, 5 * 60000);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") zaehlen(); });
    return () => { da = false; clearInterval(uhr); sub.remove(); };
  }, [nutzer, pfad]);
  return (
    <Pressable onPress={() => router.push("/benachrichtigungen" as any)} hitSlop={10} accessibilityLabel={n ? `Benachrichtigungen, ${n} neu` : "Benachrichtigungen"} style={{ marginRight: 16, padding: 4 }}>
      <Ionicons name={n ? "notifications" : "notifications-outline"} size={24} color={n ? t.accent : t.text} />
      {n > 0 && (
        <View style={{ position: "absolute", top: -2, right: -6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: "#e11d48", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>{n > 99 ? "99+" : n}</Text>
        </View>
      )}
    </Pressable>
  );
}
