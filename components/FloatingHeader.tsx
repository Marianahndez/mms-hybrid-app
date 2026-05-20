import { Colors } from "@/constants/Colors";
import { useColorScheme } from "@/hooks/useColorScheme";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import React from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import tw from "tailwind-react-native-classnames";

type Props = {
  title?: string;
  canGoBack?: boolean;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  horizontalPadding?: number;
  backButtonPaddingLeft?: number;
};

export default function FloatingHeader({
  title,
  canGoBack,
  onBack,
  rightAction,
  horizontalPadding = 12,
  backButtonPaddingLeft = 8,
}: Props) {
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];

  const Container: React.ComponentType<any> = View;

  const containerProps =
    Container === BlurView
      ? { intensity: 30, tint: scheme === "dark" ? "#111827" : "#fff" }
      : { style: { backgroundColor: scheme === "dark" ? "#111827" : "#fff" } };

  return (
    <SafeAreaView
      edges={["top"]}
      style={{ paddingTop: 8, paddingHorizontal: horizontalPadding }}
    >
      <View style={tw`items-start w-full`}>
        <Container
          {...containerProps}
          style={[
            tw`rounded-full overflow-hidden w-full`,
            {
              // ancho pill, centrada
              minHeight: 50,
              alignSelf: "flex-start",
              paddingHorizontal: 0,
              // sombra sutil
              ...(Platform.OS === "ios"
                ? {
                    shadowColor: "#000",
                    shadowOpacity: 0.08,
                    shadowRadius: 12,
                    shadowOffset: { width: 0, height: 6 },
                  }
                : { elevation: 4 }),
            },
          ]}
        >
          <View style={tw`flex-row items-center justify-between flex-1`}>
            <View style={tw`flex-row items-center flex-1`}>
              {canGoBack && (
                <Pressable
                  onPress={onBack}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={{
                    paddingVertical: 12,
                    paddingLeft: backButtonPaddingLeft,
                    paddingRight: 8,
                    marginRight: 4,
                  }}
                  accessibilityLabel="Volver"
                >
                  <Ionicons
                    name="chevron-back"
                    size={22}
                    color={scheme === "dark" ? "#fff" : "#111827"}
                  />
                </Pressable>
              )}

              <Text
                numberOfLines={1}
                style={[
                  tw`text-lg font-semibold flex-shrink`,
                  {
                    color: scheme === "dark" ? "#fff" : "#111827",
                    flexWrap: "wrap",
                  },
                ]}
              >
                {title}
              </Text>
            </View>
            
            {rightAction && (
              <View style={tw`pr-3`}>
                {rightAction}
              </View>
            )}
          </View>
        </Container>
      </View>
    </SafeAreaView>
  );
}
