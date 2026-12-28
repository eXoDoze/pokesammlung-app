// Glanz-Effekte über dem Kartenbild. Welche Art zur Karte passt, bestimmt glanzArt() in lib/labels.ts:
//  "reverse"     = schräge, durchscheinende Farbstreifen wandern langsam über die ganze Karte
//  "rand"         = normale Holo: schmaler Silberrand, über den ein regenbogenfarbener Lichtreflex läuft
//  "emblem_rot"   = Pokéball Reverse: Farbstreifen wie bei "reverse", dazu ein großes, fast rundes 24-Eck mit rot-weißen Strahlen in der unteren Hälfte
//  "emblem_lila"  = Meisterball Reverse: dasselbe mit lila-weißen Strahlen
import React, { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import type { GlanzArt } from "../lib/labels";

const STREIFEN = ["rgba(120,255,255,0.20)", "rgba(255,120,255,0.20)", "rgba(255,255,120,0.18)", "rgba(120,255,160,0.18)", "rgba(120,160,255,0.20)", "rgba(255,150,120,0.18)"];
// Weicher Regenbogenverlauf aus schmalen Streifen, zur Mitte hin mit weißem Blitz; auf Silber wirkt das wie echte Holofolie
const N = 32;
const REFLEX = Array.from({ length: N }, (_, i) => {
  const mitte = Math.max(0, 1 - Math.abs(i - (N - 1) / 2) / 5), aussen = Math.min(1, Math.min(i, N - 1 - i) / 4);
  return `hsla(${Math.round((i / N) * 340 + 320) % 360}, 95%, ${Math.round(72 + 26 * mitte)}%, ${(0.8 * aussen + 0.1).toFixed(2)})`;
});
const VOLL = { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 } as const;

type Mass = { width: number; height: number };

function Streifen({ width, height, shift }: Mass & { shift: Animated.AnimatedInterpolation<number> }) {
  return (
    <>
      <Animated.View style={{ position: "absolute", left: width / 2 - 110, top: -height * 0.4, width: 220, height: height * 1.8, flexDirection: "row", transform: [{ translateX: shift }, { rotate: "28deg" }] }}>
        {STREIFEN.map((c, i) => <View key={i} style={{ flex: 1, backgroundColor: c }} />)}
      </Animated.View>
      <View style={{ ...VOLL, backgroundColor: "rgba(255,255,255,0.05)" }} />
    </>
  );
}

// Vier Randstücke, die zusammen wie ein Rahmen wirken: der Lichtreflex liegt in jedem Stück an derselben Stelle der Karte und läuft so nahtlos herum
function SilberRand({ width, height, x }: Mass & { x: Animated.Value }) {
  const b = Math.round(width * 0.026);
  const lauf = x.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.6, width * 0.6] });
  const stuecke = [
    { left: 0, top: 0, width, height: b }, { left: 0, top: height - b, width, height: b },
    { left: 0, top: b, width: b, height: height - 2 * b }, { left: width - b, top: b, width: b, height: height - 2 * b },
  ];
  return (
    <>
      {stuecke.map((s, i) => (
        <View key={i} style={{ position: "absolute", overflow: "hidden", backgroundColor: "rgba(196,203,214,0.9)", ...s }}>
          <Animated.View style={{ position: "absolute", left: width / 2 - 120 - s.left, top: -height * 0.4 - s.top, width: 240, height: height * 1.8, flexDirection: "row", transform: [{ translateX: lauf }, { rotate: "28deg" }] }}>
            {REFLEX.map((c, k) => <View key={k} style={{ flex: 1, backgroundColor: c }} />)}
          </Animated.View>
        </View>
      ))}
      <View style={{ position: "absolute", left: b, top: b, right: b, bottom: b, borderWidth: 1, borderColor: "rgba(255,255,255,0.7)" }} />
    </>
  );
}

// Fast rundes Vieleck aus Dreiecken, die sich in der Mitte treffen (kommt ohne Bilddatei aus). Jedes Dreieck hat außen eine gerade Kante.
function Vieleck({ d, ecken, farben }: { d: number; ecken: number; farben: string[] }) {
  const h = d / 2, halb = h * Math.tan(Math.PI / ecken) + (farben.length === 1 ? 1.5 : 0.4); // etwas Überlappung, damit keine feinen Spalten entstehen
  return (
    <>
      {Array.from({ length: ecken }, (_, i) => (
        <View key={i} style={{ position: "absolute", width: d, height: d, alignItems: "center", transform: [{ rotate: `${(360 / ecken) * i}deg` }] }}>
          <View style={{ width: 0, height: 0, borderLeftWidth: halb, borderRightWidth: halb, borderTopWidth: h, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: farben[i % farben.length] }} />
        </View>
      ))}
    </>
  );
}

// Ein großes, durchscheinendes Strahlen-Emblem mittig in der unteren Kartenhälfte. Die Deckkraft gilt für das ganze Emblem, der Kartentext bleibt lesbar.
function Emblem({ width, height, lila }: Mass & { lila: boolean }) {
  const d = width * 0.58, farbe = lila ? "#7a2fc4" : "#dc2430";
  return (
    <View needsOffscreenAlphaCompositing style={{ position: "absolute", left: (width - d) / 2, top: height * 0.735 - d / 2, width: d, height: d, alignItems: "center", justifyContent: "center", opacity: 0.5 }}>
      <Vieleck d={d} ecken={24} farben={[farbe]} />
      <Vieleck d={d * 0.94} ecken={24} farben={["#ffffff", farbe]} />
    </View>
  );
}

export function HoloFoil({ art = "reverse", width = 250, height = 350, radius = 12 }: { art?: GlanzArt; width?: number; height?: number; radius?: number }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(x, { toValue: 1, duration: 3800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(x, { toValue: 0, duration: 3800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [x]);
  const shift = x.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.55, width * 0.55] });
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width, height, borderRadius: radius, overflow: "hidden" }}>
      {art === "rand" ? <SilberRand width={width} height={height} x={x} /> : <Streifen width={width} height={height} shift={shift} />}
      {art === "emblem_rot" || art === "emblem_lila" ? <Emblem width={width} height={height} lila={art === "emblem_lila"} /> : null}
    </View>
  );
}
