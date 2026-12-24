// Angedeuteter Holo-Glanz über dem Kartenbild (wie bei Cardmarket): schräge, durchscheinende Farbstreifen wandern langsam über die Karte.
import React, { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";

const STREIFEN = ["rgba(120,255,255,0.20)", "rgba(255,120,255,0.20)", "rgba(255,255,120,0.18)", "rgba(120,255,160,0.18)", "rgba(120,160,255,0.20)", "rgba(255,150,120,0.18)"];

export function HoloFoil({ width = 250, height = 350, radius = 12 }: { width?: number; height?: number; radius?: number }) {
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
      <Animated.View style={{ position: "absolute", left: width / 2 - 110, top: -height * 0.4, width: 220, height: height * 1.8, flexDirection: "row", transform: [{ translateX: shift }, { rotate: "28deg" }] }}>
        {STREIFEN.map((c, i) => <View key={i} style={{ flex: 1, backgroundColor: c }} />)}
      </Animated.View>
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: "rgba(255,255,255,0.05)" }} />
    </View>
  );
}
