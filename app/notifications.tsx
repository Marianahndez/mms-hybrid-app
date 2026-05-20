// app/notifications.tsx
import FloatingHeader from "@/components/FloatingHeader";
import { Colors } from "@/constants/Colors";
import { useUser } from "@/context/UserContext";
import {
  getUserNotificationsPaginated,
  markNotificationAsRead,
  type NotificationRecord,
  type GetNotificationsResult,
} from "@/services/notificationHistory";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import { Text } from "react-native-paper";
import tw from "tailwind-react-native-classnames";

export default function NotificationsScreen() {
  const router = useRouter();
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const { userData } = useUser();
  const { t } = useTranslation();

  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const lastDocRef = useRef<GetNotificationsResult["lastDoc"]>(null);

  const loadFirstPage = useCallback(async () => {
    if (!userData?.id) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      lastDocRef.current = null;
      const result = await getUserNotificationsPaginated(
        userData.id,
        userData.role,
        { pageSize: 20 }
      );
      setNotifications(result.notifications);
      lastDocRef.current = result.lastDoc;
      setHasMore(result.hasMore);
    } catch (error) {
      console.error("Error cargando notificaciones:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userData?.id, userData?.role]);

  const loadMore = useCallback(async () => {
    if (!userData?.id || !lastDocRef.current || loadingMore || !hasMore) return;
    try {
      setLoadingMore(true);
      const result = await getUserNotificationsPaginated(
        userData.id,
        userData.role,
        { pageSize: 20, startAfterDoc: lastDocRef.current }
      );
      setNotifications((prev) => [...prev, ...result.notifications]);
      lastDocRef.current = result.lastDoc;
      setHasMore(result.hasMore);
    } catch (error) {
      console.error("Error cargando más notificaciones:", error);
    } finally {
      setLoadingMore(false);
    }
  }, [userData?.id, userData?.role, loadingMore, hasMore]);

  useFocusEffect(
    useCallback(() => {
      loadFirstPage();
    }, [loadFirstPage])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setHasMore(true);
    loadFirstPage();
  }, [loadFirstPage]);

  const handleNotificationPress = async (notification: NotificationRecord) => {
    // Marcar como leída
    if (notification.id && !notification.read) {
      await markNotificationAsRead(notification.id);
      // Actualizar estado local
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id ? { ...n, read: true } : n
        )
      );
    }

    // Navegar al detalle del servicio si hay serviceId disponible
    if (notification.serviceId || notification.service_id) {
      router.push({
        pathname: "/service/[id]",
        params: { id: String(notification.serviceId || notification.service_id) },
      });
    } else if (notification.type === "tracking_added" && (notification.nip || notification.track_id)) {
      // Si no hay serviceId pero es tracking_added, navegar a la vista de familia
      router.push({
        pathname: "/familia/[nip]",
        params: { nip: String(notification.nip || notification.track_id) },
      });
    }
  };

  const getNotificationIcon = (type: NotificationRecord["type"], title?: string) => {
    const titleLc = String(title || "").toLowerCase();
    if (titleLc.includes("rastreo") || titleLc.includes("tracking")) return "map-pin";
    if (titleLc.includes("actualiz") || titleLc.includes("modific")) return "edit";
    if (titleLc.includes("nuevo") || titleLc.includes("registr")) return "file-plus";

    switch (type) {
      case "new_service":
        return "file-plus";
      case "service_updated":
        return "edit";
      case "tracking_added":
        return "map-pin";
      default:
        return "bell";
    }
  };

  const getNotificationColor = (type: NotificationRecord["type"], title?: string) => {
    const titleLc = String(title || "").toLowerCase();
    if (titleLc.includes("rastreo") || titleLc.includes("tracking")) return "#f59e0b";
    if (titleLc.includes("actualiz") || titleLc.includes("modific")) return "#10b981";
    if (titleLc.includes("nuevo") || titleLc.includes("registr")) return "#3b82f6";

    switch (type) {
      case "new_service":
        return "#3b82f6"; // blue
      case "service_updated":
        return "#10b981"; // green
      case "tracking_added":
        return "#f59e0b"; // amber
      default:
        return palette.icon;
    }
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return "";

    // Estructura nueva: createdAt = "2:15 PM", dateCreated = "08/03/2022"
    if (typeof timestamp === "string") return timestamp;

    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Ahora";
    if (diffMins < 60) return `Hace ${diffMins} min`;
    if (diffHours < 24) return `Hace ${diffHours} h`;
    if (diffDays < 7) return `Hace ${diffDays} días`;
    return date.toLocaleDateString("es-MX", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const unreadNotifications = notifications.filter((n) => !n.read);
  const readNotifications = notifications.filter((n) => n.read);
  const hasNotifications = notifications.length > 0;
  const showLoader = loading && !hasNotifications;

  return (
    <View style={[tw`flex-1 py-5`, { backgroundColor: palette.background }]}>
      {/* 1. Header: go back + título Notificaciones */}
      <FloatingHeader
        canGoBack
        onBack={() => router.back()}
        title={t("Notificaciones")}
      />

      {/* 2. Contenedor de contenido: loader | vacío | lista */}
      <View style={tw`flex-1`}>
        {showLoader ? (
          <View
            style={[
              tw`flex-1 items-center justify-center`,
              { backgroundColor: palette.background },
            ]}
          >
            <ActivityIndicator size="large" color={palette.tint} />
            <Text style={{ color: palette.text, marginTop: 16 }}>
              {t("Loading")}
            </Text>
          </View>
        ) : !hasNotifications ? (
          <View
            style={[
              tw`flex-1 items-center justify-center px-6`,
              { backgroundColor: palette.background },
            ]}
          >
            <Feather name="bell-off" size={64} color={palette.icon} />
            <Text
              style={{
                color: palette.text,
                marginTop: 16,
                fontSize: 16,
                textAlign: "center",
              }}
            >
              {t("NoNotification")}
            </Text>
          </View>
        ) : (
          <>
            {unreadNotifications.length > 0 && (
              <View
                style={[
                  tw`px-4 py-2 mx-4 mt-2 rounded-lg`,
                  {
                    backgroundColor: palette.tint + "15",
                    borderLeftWidth: 3,
                    borderLeftColor: palette.tint,
                  },
                ]}
              >
                <Text
                  style={[tw`text-sm font-semibold`, { color: palette.tint }]}
                >
                  {unreadNotifications.length}{" "}
                  {unreadNotifications.length === 1
                    ? t("NotificationUnreadOne")
                    : t("NotificationUnreadMany")}
                </Text>
              </View>
            )}
            <FlatList
              data={notifications}
              keyExtractor={(item) => item.id || Math.random().toString()}
              onEndReached={loadMore}
              onEndReachedThreshold={0.4}
              ListFooterComponent={
                loadingMore ? (
                  <View style={[tw`py-4 items-center`]}>
                    <ActivityIndicator size="small" color={palette.tint} />
                  </View>
                ) : null
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => handleNotificationPress(item)}
                  activeOpacity={0.7}
                  style={[
                    tw`px-4 py-4 border-b`,
                    {
                      backgroundColor: item.read
                        ? palette.background
                        : palette.tint + "08",
                      borderBottomColor: palette.border,
                      borderBottomWidth: 1,
                      borderLeftWidth: item.read ? 0 : 3,
                      borderLeftColor: item.read
                        ? "transparent"
                        : getNotificationColor(item.type),
                      opacity: item.read ? 0.7 : 1,
                    },
                  ]}
                >
                  <View style={tw`flex-row items-start`}>
                    <View
                      style={[
                        tw`w-10 h-10 rounded-full items-center justify-center mr-3`,
                        {
                          backgroundColor:
                            getNotificationColor(item.type, item.title) + "20",
                        },
                      ]}
                    >
                      <Feather
                        name={getNotificationIcon(item.type, item.title)}
                        size={20}
                        color={getNotificationColor(item.type, item.title)}
                      />
                    </View>
                    <View style={tw`flex-1`}>
                      <View style={tw`flex-row items-center justify-between mb-1`}>
                        <Text
                          style={[
                            tw`font-semibold text-base`,
                            {
                              color: palette.text,
                              fontWeight: item.read ? "500" : "700",
                            },
                          ]}
                        >
                          {item.title}
                        </Text>
                        {!item.read && (
                          <View
                            style={[
                              tw`w-2 h-2 rounded-full`,
                              { backgroundColor: palette.tint },
                            ]}
                          />
                        )}
                      </View>
                      <Text
                        style={[
                          tw`text-sm mb-2`,
                          { color: palette.text, opacity: 0.7 },
                        ]}
                      >
                        {item.body}
                      </Text>
                      <Text
                        style={[
                          tw`text-xs`,
                          { color: palette.icon, opacity: 0.6 },
                        ]}
                      >
                        {item.dateCreated
                          ? `${item.dateCreated} ${item.createdAt || ""}`.trim()
                          : formatDate((item as any).createdAtTs || item.createdAt || item.timestamp)}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              )}
              contentContainerStyle={{ paddingBottom: 100 }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={palette.tint}
                />
              }
            />
          </>
        )}
      </View>
    </View>
  );
}
