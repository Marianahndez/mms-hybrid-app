import React, { useEffect } from "react";
import { BottomTabBar, BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useTabBarVisibility } from "@/context/TabBarVisibilityContext";

export default function AnimatedTabBar(props: BottomTabBarProps) {
  const { hidden } = useTabBarVisibility();

  const barH = useSharedValue(64);
  const ty = useSharedValue(0);

  useEffect(() => {
    const distance = barH.value + 120; // altura + margen de seguridad
    ty.value = withTiming(hidden ? distance : 0, { duration: 250 });
  }, [hidden]);

  const wrapStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: ty.value }],
  }));

  return (
    <Animated.View
      style={wrapStyle}
      pointerEvents={hidden ? "none" : "auto"}
      onLayout={(e) => {
        barH.value = e.nativeEvent.layout.height;
        // console.log("[AnimatedTabBar] altura medida:", barH.value);
      }}
    >
      <View>
        <BottomTabBar {...props} />
      </View>
    </Animated.View>
  );
}
