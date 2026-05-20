import React, { useMemo } from "react";
import {
  View,
  FlatList,
  ActivityIndicator,
  useWindowDimensions,
  useColorScheme,
} from "react-native";
import { useRouter } from "expo-router";
import { Text } from "react-native-paper";
import { Feather } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { ThemedView } from "@/components/ThemedView";
import { useServices } from "@/context/ServicesContext";
import { useUser } from "@/context/UserContext";
import tw from "tailwind-react-native-classnames";
import StatusListItem from "@/components/ServiceCard";
import { useTranslation } from "react-i18next";

export default function HistorialScreen() {
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const router = useRouter();
  const { userData } = useUser();
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const topPadding = isLandscape ? 76 : 96;
  const contentMaxWidth = isTabletLike ? 900 : undefined;
  const horizontalPadding = isTabletLike ? 20 : 12;

  const {
    items,
    loading,
    loadingMore,
    hasNext,
    loadMore,
    refreshing,
    refresh,
  } = useServices();

  // 🔹 Filtro entregados por user_id o todos (admin)
  const delivered = useMemo(() => {
    const list = Array.isArray(items) ? items : [];

    return list
      .filter((it: any) => {
        const status = String(it?.status ?? "").toLowerCase();
        const matchesStatus = status === "entregado";
        const matchesUser =
          userData?.role === "Admin" || it?.user_id === userData?.id;
        return matchesStatus && matchesUser;
      })
      .sort(
        (a: any, b: any) =>
          Number(b?.timestamp ?? 0) - Number(a?.timestamp ?? 0)
      );
  }, [items, userData]);

  return (
    <ThemedView style={{ flex: 1, paddingVertical: 12, paddingTop: topPadding }}>
      {loading && !items.length ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator color={palette.icon} />
          <Text style={{ color: palette.text, marginTop: 8 }}>
            {t("Loading")}
          </Text>
        </View>
      ) : (
        <>
          <View style={[tw`mb-8 px-6`, { gap: 8 }]}>
            <Text
              variant="headlineMedium"
              style={{ color: palette.text, fontWeight: "700" }}
            >
              {t("HistoryTitle")}
            </Text>
            <Text style={{ opacity: 0.7, color: palette.text }}>
              {t("HistorySubtitle")}
            </Text>
          </View>

          <View style={{ flex: 1, width: "100%", alignSelf: "center", maxWidth: contentMaxWidth }}>
            <FlatList
              data={delivered}
              keyExtractor={(it: any) => String(it.id)}
              renderItem={({ item }) => (
                <StatusListItem
                  item={item}
                  onPress={(svc) =>
                    router.push({
                      pathname: "/service/[id]",
                      params: { id: String(svc.id) },
                    })
                  }
                />
              )}
              ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
              style={{ flex: 1 }}
              contentContainerStyle={{
                paddingHorizontal: horizontalPadding,
                paddingBottom: Math.max(24, Math.floor(height * 0.03)),
                paddingTop: delivered.length === 0 ? (isLandscape ? 60 : 90) : 0,
                flexGrow: delivered.length === 0 ? 1 : 0,
                justifyContent: "flex-start",
              }}
              refreshing={refreshing}
              onRefresh={refresh}
              onEndReachedThreshold={0.4}
              onEndReached={() => {
                if (delivered.length && !loadingMore && hasNext) loadMore();
              }}
              ListFooterComponent={
                delivered.length > 0 && loadingMore ? (
                  <View style={{ paddingVertical: 16, alignItems: "center" }}>
                    <ActivityIndicator color={palette.icon} />
                  </View>
                ) : null
              }
              ListEmptyComponent={
                !loading && delivered.length === 0 ? (
                  <View style={[tw`items-center justify-center px-6`]}>
                    <Feather name="inbox" color={palette.icon} size={50} />
                    <Text
                      style={{
                        color: palette.icon,
                        marginTop: 12,
                        fontSize: 16,
                        textAlign: "center",
                        opacity: 0.8,
                        maxWidth: 280,
                      }}
                    >
                      {userData?.role === "Admin"
                        ? t("NoDeliveredAdmin")
                        : t("NoDeliveredUser")}
                    </Text>
                  </View>
                ) : null
              }
            />
          </View>
        </>
      )}
    </ThemedView>
  );
}
