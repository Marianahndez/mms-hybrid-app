import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  FlatList,
  ActivityIndicator,
  useWindowDimensions,
  useColorScheme,
} from "react-native";
import { Text } from "react-native-paper";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Colors } from "@/constants/Colors";
import tw from "tailwind-react-native-classnames";
import StatusListItem from "@/components/ServiceCard";
import FloatingHeader from "@/components/FloatingHeader";
import { useServices } from "@/context/ServicesContext";
import { useUser } from "@/context/UserContext";
import { useTranslation } from "react-i18next";

export default function TrackingResultsScreen() {
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  const router = useRouter();
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const listTopPadding = isLandscape ? 76 : 92;
  const listHorizontalPadding = isTabletLike ? 20 : 12;
  const contentMaxWidth = isTabletLike ? 900 : undefined;

  const { getAllServicesForTracking } = useServices();
  const { userData } = useUser();

  const [loading, setLoading] = useState(true);
  const [filtered, setFiltered] = useState<any[]>([]);

  // ✅ ids → array real
  const idList = useMemo(
    () => (ids ? ids.split(",").map((id) => String(id)) : []),
    [ids]
  );

  // ============================
  // LOAD + FILTER (UNA SOLA VEZ)
  // ============================
  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!idList.length) {
        setFiltered([]);
        setLoading(false);
        return;
      }

      try {
        const all = await getAllServicesForTracking();

        let results = all.filter((it: any) => idList.includes(String(it.id)));

        // 🔒 Seguridad extra por rol
        if (userData?.role !== "Admin") {
          results = results.filter((it: any) => it.user_id === userData?.id);
        }

        if (mounted) setFiltered(results);
      } catch (e) {
        console.error("Tracking results error:", e);
        if (mounted) setFiltered([]);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, [getAllServicesForTracking, idList, userData]);

  // 🔹 Redirección automática si solo hay 1
  useEffect(() => {
    if (filtered.length === 1) {
      router.replace({
        pathname: "/service/[id]",
        params: { id: String(filtered[0].id) },
      });
    }
  }, [filtered, router]);

  if (loading) {
    return (
      <View style={tw`flex-1 items-center justify-center`}>
        <ActivityIndicator color={palette.icon} />
        <Text style={{ color: palette.text, marginTop: 8 }}>
          {t("LoadingDots")}
        </Text>
      </View>
    );
  }

  return (
    <View style={[tw`flex-1`, { backgroundColor: palette.background }]}>
      <FloatingHeader
        canGoBack
        onBack={() => router.back()}
        title={t("Results")}
      />

      {filtered.length === 0 ? (
        <View style={tw`flex-1 items-center justify-center px-6`}>
          <Text style={{ color: palette.text, textAlign: "center" }}>
            {t("NoResultsCriteria")}
          </Text>
        </View>
      ) : (
        <View style={{ flex: 1, width: "100%", alignSelf: "center", maxWidth: contentMaxWidth }}>
          <FlatList
            data={filtered}
            keyExtractor={(it: any) => String(it.id)}
            renderItem={({ item }) => (
              <StatusListItem
                item={item}
                onPress={(svc: any) =>
                  router.push({
                    pathname: "/service/[id]",
                    params: { id: String(svc.id) },
                  })
                }
              />
            )}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            contentContainerStyle={{
              paddingHorizontal: listHorizontalPadding,
              paddingTop: listTopPadding,
              paddingBottom: Math.max(24, Math.floor(height * 0.03)),
            }}
          />
        </View>
      )}
    </View>
  );
}
