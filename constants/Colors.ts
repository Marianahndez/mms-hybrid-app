/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

const tintColorLight = "#942821";
const tintColorDark = "#942821";

export type ColorPalette = {
  text: string;
  background: string;
  border: string;
  tint: string;
  icon: string;
  iconTextFocused: string;
  iconTextDefault: string;
  tabIconDefault: string;
  tabIconSelected: string;
  backgroundTabBar: string;
  bgCard: string;
  cardTitle: string;
  cardSubtitle: string;
};

export const Colors: { light: ColorPalette; dark: ColorPalette } = {
  light: {
    text: "#1F2937",
    background: "#E5E7EB",
    border: "#9CA3AF",
    tint: tintColorLight,
    icon: "#4B5563",
    iconTextFocused: "#FFFFFF",
    iconTextDefault: "#111827",
    tabIconDefault: "#6B7280",
    tabIconSelected: tintColorLight,
    backgroundTabBar: "#000",
    bgCard: "#FFFFFF",
    cardTitle: "#111827",
    cardSubtitle: "#4B5563",
  },
  dark: {
    text: "#ECEDEE",
    background: "#2B2B2B",
    border: "rgba(255,255,255,0.39)",
    tint: tintColorDark,
    icon: "#9BA1A6",
    iconTextFocused: "#c1c1c1",
    iconTextDefault: "#efefef",
    tabIconDefault: "#9BA1A6",
    tabIconSelected: tintColorDark,
    backgroundTabBar: "#9BA1A6",
    bgCard: "#fff",
    cardTitle: "#11181C",
    cardSubtitle: "#565656",
  },
};
