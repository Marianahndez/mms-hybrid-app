import React, { useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import tw from "tailwind-react-native-classnames";
import { Colors } from "@/constants/Colors";
import { Feather } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import i18n from "@/services/i18n";

export default function Login() {
  const { t } = useTranslation();
  const router = useRouter();

  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const contentMaxWidth = isTabletLike ? (isLandscape ? 980 : 540) : undefined;
  const useLandscapeLayout = isLandscape;
  const logoSize = Math.round(
    Math.min(
      isLandscape ? height * 0.48 : width * 0.72,
      isLandscape ? (isTabletLike ? 320 : 200) : (isTabletLike ? 340 : 300),
    ),
  );
  const titleTopSpacing = isLandscape ? 16 : 48;
  const ctaTopSpacing = isLandscape ? 20 : 80;

  const login = () => {
    try {
      router.replace("/loginView");
    } catch (err) {
      console.error(err);
    }
  };

  // Toggle ES/EN
  const toggleLanguage = useCallback(() => {
    const next = i18n.language?.startsWith("es") ? "en" : "es";
    i18n.changeLanguage(next);
  }, []);

  return (
    <View
      style={[
        tw`flex-1`,
        {
          backgroundColor: scheme === "dark" ? "#2B2B2B" : "#E5E7EB",
          width: "100%",
          maxWidth: contentMaxWidth,
          alignSelf: "center",
          paddingHorizontal: isTabletLike ? 32 : 20,
          justifyContent: useLandscapeLayout ? "center" : "flex-start",
          paddingTop: useLandscapeLayout ? 24 : 56,
          paddingBottom: useLandscapeLayout ? 24 : 32,
        },
      ]}
    >
      {/* Botón flotante de idioma (arriba-derecha) */}
      <TouchableOpacity
        onPress={toggleLanguage}
        accessibilityLabel={t("ToggleLanguage")}
        style={{
          position: "absolute",
          top: useLandscapeLayout ? 20 : 80,
          right: useLandscapeLayout ? 20 : 30,
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: "#942821",
          alignItems: "center",
          justifyContent: "center",
          elevation: 3,
          zIndex: 50,
        }}
        activeOpacity={0.85}
      >
        <Feather name="globe" size={20} color="#fff" />
      </TouchableOpacity>

      <View
        style={{
          flex: 1,
          flexDirection: useLandscapeLayout ? "row" : "column",
          alignItems: "center",
          justifyContent: "center",
          gap: useLandscapeLayout ? 24 : 0,
        }}
      >
        <View
          style={{
            width: useLandscapeLayout ? "48%" : "100%",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Image
            source={require("@/assets/images/MMS_Mexico Mortuary Services_Logotipo_CMYK_Cuadrado.png")}
            style={{
              width: logoSize,
              height: logoSize,
              marginTop: useLandscapeLayout ? 0 : 24,
            }}
            resizeMode="contain"
          />
          <View style={[tw`w-full`, { marginTop: titleTopSpacing }]}>
            <Text
              style={[
                tw`text-center font-bold`,
                { color: palette.text, fontSize: useLandscapeLayout ? 28 : 30 },
              ]}
            >
              {t("AppTitle")}
            </Text>
            <Text
              style={[
                tw`text-center font-bold`,
                {
                  marginTop: useLandscapeLayout ? 12 : 48,
                  color: palette.text,
                  fontSize: useLandscapeLayout ? 28 : 30,
                },
              ]}
            >
              {t("familyJoin")}
            </Text>
            <Text
              style={[
                tw`text-sm text-center mt-3`,
                { color: palette.text, paddingHorizontal: useLandscapeLayout ? 8 : 0 },
              ]}
            >
              {t("LoginDesc")}
            </Text>
          </View>
        </View>

        <View
          style={{
            width: useLandscapeLayout ? "40%" : "100%",
            justifyContent: "center",
          }}
        >
          {/* Botón Login */}
          <TouchableOpacity
            onPress={login}
            style={[
              tw`rounded-2xl py-3 w-full`,
              { marginTop: ctaTopSpacing },
              { backgroundColor: scheme === "dark" ? "#942821" : palette.tint },
            ]}
            activeOpacity={0.9}
          >
            <Text style={[tw`text-white text-center font-semibold text-base`]}>
              {t("SignIn")}
            </Text>
          </TouchableOpacity>

          {/* Pregunta + Registro */}
          <View style={[tw`flex-row justify-center`, { marginTop: 20 }]}>
            <Text
              style={[tw`mr-1`, { color: scheme === "dark" ? "#ccc" : "#444" }]}
            >
              {t("NoAccountQuestion")}
            </Text>
            <TouchableOpacity onPress={() => router.push("/register")}>
              <Text
                style={[
                  tw`font-semibold`,
                  { color: scheme === "dark" ? "#942821" : palette.tint },
                ]}
              >
                {t("RegisterHere")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
}
