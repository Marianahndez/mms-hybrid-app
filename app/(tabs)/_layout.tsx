// app/(tabs)/_layout.tsx
import AnimatedTabBar from "@/components/ui/AnimatedTabBar";
import PillTabBarBackground from "@/components/ui/TabBarBackground";
import { Colors } from "@/constants/Colors";
import { TabBarVisibilityProvider } from "@/context/TabBarVisibilityContext";
import { useUser } from "@/context/UserContext";
import { useColorScheme } from "@/hooks/useColorScheme";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const { t } = useTranslation();
  const { userData } = useUser();
  const isAdmin = userData?.role === "Admin";
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const TAB_BAR_MAX_WIDTH = 640;
  const TAB_BAR_SIDE_GAP = isLandscape ? 24 : 20;
  const ACTIVE_TAB_EXTRA_WIDTH = 20;
  const tabCount = isAdmin ? 4 : 4;
  const tabBarHorizontalInset = isTabletLike
    ? Math.max(TAB_BAR_SIDE_GAP, width * 0.06)
    : TAB_BAR_SIDE_GAP;
  const tabBarWidth = Math.min(
    width - tabBarHorizontalInset * 2,
    isTabletLike ? TAB_BAR_MAX_WIDTH : width - 30,
  );
  const tabBarSideInset = (width - tabBarWidth) / 2;
  const tabBarHeight = isLandscape ? 62 : 68;
  const tabBarBottom = Math.max(isLandscape ? 10 : 14, insets.bottom + (isLandscape ? 4 : 8));
  const availableTabWidth = Math.max(tabBarWidth - 30, 280);
  const iconWrapWidth = Math.min(140, Math.max(72, availableTabWidth / tabCount));
  const iconWrapHeight = isLandscape ? 52 : 60;
  const iconWrapTop = isLandscape ? 10 : 15;

  // helper para no repetir
  const makeTabIcon =
    (
      labelKey: string,
      focusedIcon: keyof typeof Ionicons.glyphMap,
      unfocusedIcon: keyof typeof Ionicons.glyphMap
    ) => {
      const TabIcon = ({ focused }: { focused: boolean }) => (
        <View
          style={[
            styles.iconWrap,
            {
              width: focused ? iconWrapWidth + ACTIVE_TAB_EXTRA_WIDTH : iconWrapWidth,
              height: iconWrapHeight,
              top: iconWrapTop,
            },
            focused && { backgroundColor: palette.tint },
          ]}
        >
          <Ionicons
            name={focused ? focusedIcon : unfocusedIcon}
            size={focused ? 22 : 20}
            color={focused ? palette.iconTextFocused : palette.iconTextDefault}
          />
          <Text
            style={{
              marginTop: 4,
              fontSize: 11,
              fontWeight: focused ? "700" : "500",
              color: focused
                ? palette.iconTextFocused
                : palette.iconTextDefault,
            }}
            numberOfLines={1}
          >
            {t(labelKey)}
          </Text>
        </View>
      );
      TabIcon.displayName = `TabIcon_${labelKey}`;
      return TabIcon;
    };

  return (
    <TabBarVisibilityProvider>
      <Tabs
        tabBar={(props) => <AnimatedTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false, // el texto se renderiza dentro del icono
          tabBarActiveTintColor: palette.tint,
          tabBarInactiveTintColor: palette.icon,
          tabBarHideOnKeyboard: true,
          tabBarStyle: {
            position: "absolute",
            left: tabBarSideInset,
            right: tabBarSideInset,
            bottom: tabBarBottom,
            height: tabBarHeight,
            borderRadius: 9999,
            overflow: "hidden",
            backgroundColor: palette.backgroundTabBar,
            borderTopWidth: 0,
            paddingHorizontal: 15,
            marginHorizontal: 15,
            ...Platform.select({
              ios: {
                shadowColor: "#000",
                shadowOpacity: 0.08,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 6 },
              },
              android: { elevation: 8 },
            }),
          },
          tabBarBackground: () => <PillTabBarBackground />,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t("Inicio"),
            tabBarIcon: makeTabIcon("Inicio", "home", "home-outline"),
          }}
        />
        <Tabs.Screen
          name="historial"
          options={{
            title: t("Historial"),
            tabBarIcon: makeTabIcon(
              "Historial",
              "paper-plane",
              "paper-plane-outline"
            ),
          }}
        />
        <Tabs.Screen
          name="rastreo"
          options={{
            title: t("Rastreo"),
            tabBarIcon: makeTabIcon("Rastreo", "map", "map-outline"),
          }}
        />
        <Tabs.Screen
          name="perfil"
          options={{
            title: t("Perfil"),
            tabBarIcon: makeTabIcon("Perfil", "person", "person-outline"),
          }}
        />
      </Tabs>
    </TabBarVisibilityProvider>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
});
