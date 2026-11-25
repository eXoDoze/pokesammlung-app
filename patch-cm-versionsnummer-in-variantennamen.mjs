// Patch für PokéKartenDex (Ausführen im Hauptordner der App, also E:\dev\PokeKartenDex):
// "Version n" bei gleich beschrifteten Varianten richtet sich nach der Versionsnummer, die Cardmarket selbst führt (V.1, V.2 …),
// statt einfach durchzuzählen. Voraussetzung: Spalte card_variants.cm_version in Supabase (SQL 283 und 284 vorher ausführen!).
// Aufruf: node patch-cm-versionsnummer-in-variantennamen.mjs
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const nl = (s, eol) => s.replace(/\n/g, eol);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
if (!existsSync("src/lib/labels.ts") || !existsSync("src/lib/data.ts")) { console.error("✗ src/lib/labels.ts oder data.ts nicht gefunden (im App-Hauptordner ausführen)"); process.exit(1); }

// 1) Select-Abfragen: cm_version mitladen
let nSel = 0;
for (const f of walk("src")) {
  let s = readFileSync(f, "utf8");
  const n = s.split("stamps,cardmarket_product_id").length - 1 - s.split("stamps,cardmarket_product_id,cm_version").length + 1;
  if (n <= 0) continue;
  s = s.replace(/stamps,cardmarket_product_id(?!,cm_version)/g, "stamps,cardmarket_product_id,cm_version");
  writeFileSync(f, s, "utf8"); nSel += n; console.log(`  Abfrage in ${f} (${n}×) ✔`);
}
if (!nSel) console.log("  Abfragen – schon vorhanden oder nicht gefunden");

// 2) Typ Variant
{
  const f = "src/lib/data.ts"; let s = readFileSync(f, "utf8"); const eol = s.includes("\r\n") ? "\r\n" : "\n";
  if (s.includes("cm_version?:")) console.log("  Typ Variant – schon vorhanden");
  else {
    const a = nl("  cardmarket_product_id: number | null;\n  asia_product?", eol);
    if (s.split(a).length !== 2) { console.error("✗ Typ Variant in data.ts nicht eindeutig gefunden – bitte data.ts schicken"); process.exit(1); }
    s = s.replace(a, () => nl("  cardmarket_product_id: number | null;\n  cm_version?: number | null; // Versionsnummer des Cardmarket-Produkts (V.1, V.2 …)\n  asia_product?", eol));
    writeFileSync(f, s, "utf8"); console.log("  Typ Variant ✔");
  }
}

// 3) Beschriftung
{
  const f = "src/lib/labels.ts"; let s = readFileSync(f, "utf8"); const eol = s.includes("\r\n") ? "\r\n" : "\n";
  if (s.includes("const useCm")) console.log("  labels.ts – schon vorhanden");
  else {
    const a1 = "cardmarket_product_id?: number | null }>(vs: T[])";
    const b1 = "cardmarket_product_id?: number | null; cm_version?: number | null }>(vs: T[])";
    const a2 = nl("      [...sub].sort((a, b) => (a.cardmarket_product_id ?? 0) - (b.cardmarket_product_id ?? 0)).forEach((v, i) => out.set(v.id, `${nameOf(v)} · Version ${i + 1}`));\n", eol);
    const b2 = nl("      const sorted = [...sub].sort((a, b) => (a.cardmarket_product_id ?? 0) - (b.cardmarket_product_id ?? 0));\n      // Versionsnummer von Cardmarket verwenden, wenn sie bei allen vorhanden und verschieden ist (so heißt die Version dort auch)\n      const nums = sorted.map((v) => v.cm_version ?? null);\n      const useCm = nums.every((n) => n != null) && new Set(nums).size === nums.length;\n      sorted.forEach((v, i) => out.set(v.id, `${nameOf(v)} · Version ${useCm ? nums[i] : i + 1}`));\n", eol);
    if (s.split(a1).length !== 2 || s.split(a2).length !== 2) { console.error("✗ Stelle in labels.ts nicht eindeutig gefunden (zuerst patch-variantennamen-stempel-behalten.mjs anwenden) – bitte labels.ts schicken"); process.exit(1); }
    s = s.replace(a1, () => b1).replace(a2, () => b2);
    writeFileSync(f, s, "utf8"); console.log("  labels.ts ✔");
  }
}
console.log("fertig");
