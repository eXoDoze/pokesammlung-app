// Bilderkennung fuer den Scanner: Foto an den Bildserver schicken (Google Cloud Run), Treffer als Hit-Objekte zurueckgeben
// und mit der Texterkennung zusammenfuehren. Ist keine Server-Adresse eingetragen oder der Server nicht erreichbar,
// passiert nichts (der Scanner arbeitet dann wie bisher nur mit Texterkennung).
import type { Hit } from "./ocrParser";
import { supabase } from "./supabase";

export const SCAN_SERVER_URL = "https://pokekartendex-scanner-634153384015.europe-west1.run.app";
// Das Passwort steht nicht im Quelltext: es wird beim Veröffentlichen eines Updates aus dem GitHub-Secret SCAN_SERVER_TOKEN eingesetzt
export const SCAN_SERVER_TOKEN = process.env.EXPO_PUBLIC_SCAN_TOKEN ?? "";

/** Weckt den Bildserver auf (er schlaeft bei Nichtbenutzung), damit der erste Scan nicht lange wartet. */
export async function warmUpScanServer(): Promise<string> {
  if (!SCAN_SERVER_URL) return "keine Adresse eingetragen";
  try {
    const res = await fetch(`${SCAN_SERVER_URL.replace(/\/$/, "")}/`);
    return res.ok ? "bereit" : `Fehler ${res.status}`;
  } catch (e: any) {
    return `nicht erreichbar (${e?.message ?? "unbekannt"})`;
  }
}

/** Letzter Fehler der Bilderkennung (leer = alles ok); wird im Scanner angezeigt. */
export let lastScanError = "";

export type ImageHit = { hit: Hit; similarity: number; sift: number };

export async function identifyByImage(uri: string): Promise<ImageHit[]> {
  lastScanError = "";
  if (!SCAN_SERVER_URL) { lastScanError = "keine Adresse eingetragen"; return []; }
  if (!SCAN_SERVER_TOKEN) { lastScanError = "Bildserver-Passwort fehlt in dieser App-Version"; return []; }
  try {
    const form = new FormData();
    // Neuere Expo-Versionen akzeptieren keine {uri,name,type}-Objekte im FormData ("Unsupported FormDataPart"): Datei als Blob einlesen
    const blob = await (await fetch(uri)).blob();
    form.append("image", blob, "scan.jpg");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 60000); // erster Aufruf nach Pause: Server startet erst (bis ca. 30 s)
    const res = await fetch(`${SCAN_SERVER_URL.replace(/\/$/, "")}/identify?k=10`, { method: "POST", headers: { "x-app-token": SCAN_SERVER_TOKEN }, body: form, signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) { lastScanError = `Server antwortete mit ${res.status}`; return []; }
    const j = await res.json();
    const found: { card_id: string; similarity: number; sift?: number }[] = j.treffer ?? [];
    if (!found.length) return [];
    const { data } = await supabase.from("cards")
      .select("id,number,name_en,name_de,name_ja,name_ko,name_zh,artist,rarity,image_url,set_id,sets(name_en,region,release_date)")
      .in("id", found.map((f) => f.card_id));
    const byId = new Map<string, any>((data ?? []).map((r: any) => [r.id, r]));
    const out: ImageHit[] = [];
    for (const f of found) {
      const r = byId.get(f.card_id); if (!r) continue;
      const s = Array.isArray(r.sets) ? r.sets[0] : r.sets;
      out.push({
        similarity: f.similarity, sift: f.sift ?? 0,
        hit: { id: r.id, number: r.number ?? "", name_en: r.name_en, name_de: r.name_de, name_ja: r.name_ja, name_ko: r.name_ko, name_zh: r.name_zh, artist: r.artist, rarity: r.rarity, image_url: r.image_url, set_id: r.set_id, set_name: s?.name_en ?? r.set_id, region: s?.region ?? "international", release_date: s?.release_date ?? null },
      });
    }
    return out;
  } catch (e: any) {
    lastScanError = e?.name === "AbortError" ? "Zeitüberschreitung (Server startet noch?)" : (e?.message ?? "unbekannter Fehler");
    return [];
  }
}

/** Fuehrt Bild-Treffer mit den Text-Kandidaten zusammen: Treffer, die beides erfuellen, rutschen nach oben; reine Bild-Treffer werden ergaenzt. */
export function mergeImageHits<T extends { hit: Hit; score: number }>(cands: T[], imgs: ImageHit[]): T[] {
  if (!imgs.length) return cands;
  const bonus = (rank: number, ih: ImageHit) => Math.max(0, 60 - 8 * rank) + Math.min(ih.sift, 40) * 1.5;
  const map = new Map(cands.map((c) => [c.hit.id, { ...c }]));
  imgs.forEach((ih, rank) => {
    const b = bonus(rank, ih), cur = map.get(ih.hit.id);
    if (cur) cur.score += b; else map.set(ih.hit.id, { hit: ih.hit, score: 10 + b } as T);
  });
  return [...map.values()].sort((a, b) => b.score - a.score).slice(0, 40);
}
