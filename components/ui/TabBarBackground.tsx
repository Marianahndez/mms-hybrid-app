import React from "react";
import { View, StyleSheet, useColorScheme } from "react-native";
import { BlurView } from "expo-blur";

export default function PillTabBarBackground() {
  const isDark = useColorScheme() === "dark";
  return (
    <View style={styles.wrapper}>
      <BlurView
        intensity={35}
        tint={isDark ? "dark" : "light"}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            borderRadius: 9999,
            backgroundColor: isDark
              ? "rgba(0,0,0,0.35)"
              : "rgba(255,255,255,0.7)",
          },
        ]}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  wrapper: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 9999,
    overflow: "hidden", // 👈 también aquí
  },
});
