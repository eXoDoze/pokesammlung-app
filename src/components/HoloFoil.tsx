// Glanz-Effekte über dem Kartenbild. Welche Art zur Karte passt, bestimmt glanzArt() in lib/labels.ts:
//  "reverse"     = schräge, durchscheinende Farbstreifen wandern langsam über die ganze Karte
//  "rand"        = normale Holo: silberner Rand, über den ein Lichtreflex läuft
//  "kugel"       = Pokéball Reverse: Farbstreifen wie bei "reverse", dazu ein Muster aus silbernen Glanzkugeln
//  "kugel_edel"  = Meisterball Reverse: dasselbe mit violetten Kugeln, Goldring und Raute
import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import type { GlanzArt } from "../lib/labels";

const STREIFEN = ["rgba(120,255,255,0.20)", "rgba(255,120,255,0.20)", "rgba(255,255,120,0.18)", "rgba(120,255,160,0.18)", "rgba(120,160,255,0.20)", "rgba(255,150,120,0.18)"];
const REFLEX = ["rgba(255,255,255,0.25)", "rgba(255,255,255,0.65)", "rgba(255,255,255,0.95)", "rgba(255,255,255,0.65)", "rgba(255,255,255,0.25)"];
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
  const b = Math.round(width * 0.04);
  const lauf = x.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.9, width * 0.9] });
  const stuecke = [
    { left: 0, top: 0, width, height: b }, { left: 0, top: height - b, width, height: b },
    { left: 0, top: b, width: b, height: height - 2 * b }, { left: width - b, top: b, width: b, height: height - 2 * b },
  ];
  return (
    <>
      {stuecke.map((s, i) => (
        <View key={i} style={{ position: "absolute", overflow: "hidden", backgroundColor: "rgba(176,184,196,0.88)", ...s }}>
          <Animated.View style={{ position: "absolute", left: width / 2 - 55 - s.left, top: -height * 0.4 - s.top, width: 110, height: height * 1.8, flexDirection: "row", transform: [{ translateX: lauf }, { rotate: "28deg" }] }}>
            {REFLEX.map((c, k) => <View key={k} style={{ flex: 1, backgroundColor: c }} />)}
          </Animated.View>
        </View>
      ))}
      <View style={{ position: "absolute", left: b, top: b, right: b, bottom: b, borderWidth: 1, borderColor: "rgba(255,255,255,0.7)" }} />
    </>
  );
}

function Kugel({ d, edel }: { d: number; edel: boolean }) {
  return (
    <View style={{ width: d, height: d, borderRadius: d / 2, alignItems: "center", justifyContent: "center", backgroundColor: edel ? "rgba(140,70,215,0.30)" : "rgba(225,235,250,0.30)", borderWidth: 1.5, borderColor: edel ? "rgba(255,214,110,0.65)" : "rgba(255,255,255,0.65)" }}>
      <View style={{ position: "absolute", left: d * 0.16, top: d * 0.13, width: d * 0.3, height: d * 0.17, borderRadius: d * 0.1, backgroundColor: "rgba(255,255,255,0.6)", transform: [{ rotate: "-32deg" }] }} />
      {edel ? <View style={{ width: d * 0.26, height: d * 0.26, backgroundColor: "rgba(255,224,140,0.7)", transform: [{ rotate: "45deg" }] }} /> : null}
    </View>
  );
}

// Versetztes Kugelmuster; das Bildfeld der Karte bleibt frei, wie bei den echten Karten
function KugelMuster({ width, height, edel }: Mass & { edel: boolean }) {
  const kugeln = useMemo(() => {
    const d = width * 0.105, sx = width / 7, sy = sx * 0.88;
    const out: { x: number; y: number }[] = [];
    for (let r = 0; r * sy < height + d; r++) for (let c = 0; c <= 7; c++) {
      const cx = c * sx + (r % 2 ? sx / 2 : 0), cy = r * sy + sy * 0.4;
      const imBild = cy > height * 0.1 && cy < height * 0.49;
      if (!imBild) out.push({ x: cx - d / 2, y: cy - d / 2 });
    }
    return { d, out };
  }, [width, height]);
  return <View style={{ ...VOLL, opacity: 0.75 }}>{kugeln.out.map((k, i) => <View key={i} style={{ position: "absolute", left: k.x, top: k.y }}><Kugel d={kugeln.d} edel={edel} /></View>)}</View>;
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
      {art === "kugel" || art === "kugel_edel" ? <KugelMuster width={width} height={height} edel={art === "kugel_edel"} /> : null}
    </View>
  );
}
