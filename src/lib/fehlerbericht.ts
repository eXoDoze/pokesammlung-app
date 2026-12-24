// Fehlerbericht an Sentry (Projekt "PokeKartenDex"), ohne zusätzliche App-Bibliothek: reines JavaScript, deshalb per App-Update ausspielbar.
// Gesendet werden nur Fehlertext, technischer Ablauf, App-Version und Gerätetyp – keine Sammlungsdaten, keine Zugangsdaten.
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { Platform } from "react-native";

const DSN_KEY = "96e37b327eaab088c23d41880cfcd395";
const URL = `https://o4512652193431552.ingest.de.sentry.io/api/4512656492134480/store/?sentry_key=${DSN_KEY}&sentry_version=7`;

const hex = () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
let sent = 0;
const seen = new Set<string>();

export function meldeFehler(err: unknown, ort = "unbehandelt", fatal = false) {
  try {
    if (__DEV__ || sent >= 20) return; // pro App-Start höchstens 20 Meldungen
    const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err));
    const key = `${e.name}|${e.message}`;
    if (seen.has(key)) return;
    seen.add(key); sent++;
    const event = {
      event_id: hex(),
      timestamp: Date.now() / 1000,
      platform: "javascript",
      level: fatal ? "fatal" : "error",
      release: `${Constants.expoConfig?.version ?? "?"}+${Updates.updateId ?? "embedded"}`,
      environment: Updates.channel || "preview",
      tags: { ort, os: Platform.OS, os_version: String(Platform.Version), runtime: Updates.runtimeVersion ?? "?" },
      exception: { values: [{ type: e.name || "Error", value: e.message }] },
      extra: { stack: String(e.stack ?? "").slice(0, 6000) },
    };
    fetch(URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event) }).catch(() => {});
  } catch { /* Fehlerbericht darf die App nie stören */ }
}

let installed = false;
export function installiereFehlerbericht() {
  if (installed) return; installed = true;
  const g: any = globalThis;
  const prev = g.ErrorUtils?.getGlobalHandler?.();
  g.ErrorUtils?.setGlobalHandler?.((error: unknown, isFatal?: boolean) => {
    meldeFehler(error, "global", !!isFatal);
    prev?.(error, isFatal);
  });
  // Nicht abgefangene Promise-Fehler (Hermes)
  try {
    const tracking = require("promise/setimmediate/rejection-tracking");
    tracking.enable({ allRejections: true, onUnhandled: (_id: number, error: unknown) => meldeFehler(error, "promise") });
  } catch { /* nicht verfügbar: ignorieren */ }
}
