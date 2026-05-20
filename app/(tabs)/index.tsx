// app/(tabs)/index.tsx
import StatusListItem from "@/components/ServiceCard";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants/Colors";
import { useServices } from "@/context/ServicesContext";
import { useTabBarVisibility } from "@/context/TabBarVisibilityContext";
import { useUser } from "@/context/UserContext";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Button,
  TextInput as Input,
  List,
  Modal,
  Portal,
  Text,
} from "react-native-paper";
import Animated, {
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import tw from "tailwind-react-native-classnames";

/** Chips: orden izquierda a derecha = Servicios Recientes → … → En tránsito MX */
const STATUS_KEYS = [
  { key: "all", icon: "list" as const },
  { key: "pendiente_cotizar", icon: "file-text" as const },
  { key: "cotizado", icon: "check-circle" as const },
  { key: "pendiente_confirmar", icon: "alert-circle" as const },
  { key: "confirmado", icon: "thumbs-up" as const },
  { key: "recoger_hoy", icon: "calendar" as const },
  { key: "transito_usa", icon: "truck" as const },
  { key: "transito_mx", icon: "truck" as const },
] as const;

const STATUS_KEY_SET = new Set(STATUS_KEYS.map((s) => s.key));

/** Mapeo legacy → key (para datos ya guardados) */
const LEGACY_STATUS_TO_KEY: Record<string, string> = {
  "Tránsito MX": "transito_mx",
  "Transito MX": "transito_mx",
  "Tránsito USA": "transito_usa",
  "Transito USA": "transito_usa",
  "Pend. cotizar": "pendiente_cotizar",
  "Pend. confirmar": "pendiente_confirmar",
  "Recoger hoy": "recoger_hoy",
  Cotizado: "cotizado",
  Entregado: "entregado",
  Confirmado: "confirmado",
  Todos: "all",
};

/**
 * Keys i18n para el label de cada status según rol (alineado con la app web).
 * Admin usa labels de gestión; no-Admin usa labels orientados al cliente.
 */
const STATUS_LABEL_BY_ROLE: Record<
  string,
  { admin: string; user: string }
> = {
  all: { admin: "ServiciosRecientes", user: "ServiciosRecientes" },
  entregado: { admin: "status.entregado", user: "status.entregado" },
  transito_mx: {
    admin: "LBLStatusEnTransitoMX",
    user: "LBLStatusEnTransitoMX",
  },
  transito_usa: {
    admin: "LBLStatusEnTransitoUSA",
    user: "LBLStatusEnTransitoUSA",
  },
  pendiente_cotizar: {
    admin: "EsperandoCotizacion",
    user: "LBLStatusPendienteCotizar",
  },
  cotizado: {
    admin: "LBLStatusCotizado",
    user: "SolicitaTuTranslado",
  },
  pendiente_confirmar: {
    admin: "EsperandoConfirmacion",
    user: "EsperandoConfirmacion",
  },
  confirmado: {
    admin: "LBLStatusConfirmado",
    user: "LBLStatusConfirmado",
  },
  recoger_hoy: {
    admin: "LBLStatusRecogerHoy",
    user: "LBLStatusRecogerHoy",
  },
};

function getStatusLabelKey(statusKey: string, isAdmin: boolean): string {
  const byRole = STATUS_LABEL_BY_ROLE[statusKey];
  if (!byRole) return `status.${statusKey}`;
  return isAdmin ? byRole.admin : byRole.user;
}

const APPROX_ITEM_W = 120;
type SortKey = "fecha" | "origen" | "destino" | "estatus";
type SortDirection = "asc" | "desc";

type HeaderChipsProps = {
  selectedStatus: string;
  setSelectedStatus: (s: string) => void;
  search: string;
  setSearch: (s: string) => void;
  onNotificationPress: () => void;
  sortBy: SortKey;
  setSortBy: (s: SortKey) => void;
  sortDirection: SortDirection;
  setSortDirection: (d: SortDirection) => void;
  /** Rol del usuario para mostrar labels de status según Admin vs no-Admin */
  userRole?: string;
};

function HeaderChipsBase({
  selectedStatus,
  setSelectedStatus,
  search,
  setSearch,
  onNotificationPress,
  sortBy,
  setSortBy,
  sortDirection,
  setSortDirection,
  userRole,
}: HeaderChipsProps) {
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const isDarkTheme = scheme === "dark";
  const { t } = useTranslation();
  const chipsRef = useRef<FlatList>(null);
  const searchInputRef = useRef<any>(null);
  const isAdmin = userRole === "Admin";
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const sortSelectBackground = isDarkTheme ? "#111827" : "#ffffff";
  const sortSelectBorder = isDarkTheme ? "rgba(255,255,255,0.35)" : "#d1d5db";
  const sortSelectText = isDarkTheme ? "#f3f4f6" : "#111827";

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: "fecha", label: t("SortByDate") },
    { key: "origen", label: t("SortByOrigin") },
    { key: "destino", label: t("SortByDestination") },
    { key: "estatus", label: t("SortByStatus") },
  ];

  const selectedSortLabel =
    sortOptions.find((opt) => opt.key === sortBy)?.label ?? t("SortByDate");

  const handleSortSelect = (nextSort: SortKey) => {
    // Cerramos primero el modal para evitar bloqueo visual
    setSortModalVisible(false);
    // Aplicamos el orden en el siguiente frame para suavizar la interacción
    requestAnimationFrame(() => {
      setSortBy(nextSort);
    });
  };

  const toggleSortDirection = () => {
    setSortDirection(sortDirection === "asc" ? "desc" : "asc");
  };

  const sortModalContainerStyle = {
    backgroundColor: sortSelectBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: sortSelectBorder,
    marginHorizontal: 20,
    marginTop: "auto" as const,
    marginBottom: 24,
    overflow: "hidden" as const,
  };

  return (
    <View>
      {/* Search */}
      <View
        style={[
          tw`flex-row items-center justify-between`,
          { paddingTop: 10, paddingHorizontal: 16 },
        ]}
      >
        <View style={{ flex: 1, marginRight: 12 }}>
          <Input
            ref={searchInputRef}
            mode="outlined"
            placeholder={t("SearchPlaceholder")}
            value={search}
            onChangeText={setSearch}
            left={
              <Input.Icon
                icon={() => <Feather name="search" size={18} color="#86939e" />}
              />
            }
            right={
              search.length > 0 ? (
                <Input.Icon
                  icon={() => <Feather name="x" size={18} color={palette.text} />}
                  onPress={() => setSearch("")}
                  forceTextInputFocus={false}
                />
              ) : undefined
            }
            outlineStyle={{ borderRadius: 9999, borderColor: palette.border }}
            style={{ backgroundColor: "transparent" }}
            textColor={palette.text}
          />
        </View>

        <TouchableOpacity
          onPress={onNotificationPress}
          style={{
            width: 40,
            height: 40,
            borderRadius: 999,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: palette.border,
          }}
        >
          <Feather name="bell" size={18} color={palette.icon} />
        </TouchableOpacity>
      </View>

      {/* Chips */}
      <FlatList
        ref={chipsRef}
        horizontal
        data={STATUS_KEYS}
        keyExtractor={(item) => item.key}
        showsHorizontalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={{ width: 8 }} />}
        onScrollToIndexFailed={(info) => {
          chipsRef.current?.scrollToOffset({
            offset: Math.max(info.index - 1, 0) * APPROX_ITEM_W,
            animated: true,
          });
          setTimeout(() => {
            chipsRef.current?.scrollToIndex({
              index: info.index,
              animated: true,
              viewPosition: 0.5,
            });
          }, 60);
        }}
        renderItem={({ item }) => {
          const isSelected = selectedStatus === item.key;
          return (
            <Button
              mode={isSelected ? "contained" : "outlined"}
              icon={() => (
                <Feather
                  name={item.icon}
                  size={18}
                  color={isSelected ? "#fff" : palette.text}
                />
              )}
              onPress={() =>
                setSelectedStatus(isSelected ? "all" : (item.key as any))
              }
              style={{
                alignSelf: "flex-start",
                marginBottom: 10,
                borderColor: palette.border,
                borderWidth: 1,
                borderRadius: 999,
                backgroundColor: isSelected
                  ? scheme === "dark"
                    ? "#942821"
                    : palette.tint
                  : "transparent",
              }}
              contentStyle={{ paddingVertical: 6, paddingHorizontal: 12 }}
              labelStyle={{
                fontSize: 14,
                color: isSelected ? "#fff" : palette.text,
                fontWeight: "600",
              }}
            >
              {t(getStatusLabelKey(item.key, isAdmin))}
            </Button>
          );
        }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 24 }}
      />

      <View
        style={{
          marginTop: 6,
          marginBottom: 14,
          paddingHorizontal: 16,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-start",
        }}
      >
        <ThemedText
          style={{
            fontWeight: "700",
            fontSize: 21,
          }}
          numberOfLines={1}
        >
          {t("ServicesListTitle")}
        </ThemedText>
      </View>

      <View
        style={{
          marginBottom: 30,
          paddingHorizontal: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <TouchableOpacity
          onPress={() => setSortModalVisible(true)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderWidth: 1,
            borderColor: sortSelectBorder,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 8,
            backgroundColor: sortSelectBackground,
            maxWidth: 240,
          }}
        >
          <Text
            style={{
              color: sortSelectText,
              fontSize: 12,
              fontWeight: "600",
            }}
            numberOfLines={1}
          >
            {t("SortByLabel")}: {selectedSortLabel}
          </Text>
          <Feather
            name="chevron-down"
            size={14}
            color={sortSelectText}
            style={{ marginLeft: 6 }}
          />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={toggleSortDirection}
          accessibilityRole="button"
          accessibilityLabel={t("SortDirectionLabel")}
          style={{
            width: 36,
            height: 36,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 999,
            borderWidth: 1,
            borderColor: sortSelectBorder,
            backgroundColor: sortSelectBackground,
          }}
        >
          <Feather
            name={sortDirection === "asc" ? "arrow-up" : "arrow-down"}
            size={16}
            color={sortSelectText}
          />
        </TouchableOpacity>
      </View>

      <Portal>
        <Modal
          visible={sortModalVisible}
          onDismiss={() => setSortModalVisible(false)}
          contentContainerStyle={sortModalContainerStyle}
        >
          <List.Item
            title={t("SortByLabel")}
            titleStyle={{
              color: sortSelectText,
              fontWeight: "700",
              fontSize: 16,
            }}
            right={() => (
              <TouchableOpacity onPress={() => setSortModalVisible(false)}>
                <Feather name="x" size={18} color={sortSelectText} />
              </TouchableOpacity>
            )}
            style={{ borderBottomWidth: 1, borderBottomColor: sortSelectBorder }}
          />
          {sortOptions.map((option) => {
            const active = option.key === sortBy;
            return (
              <List.Item
                key={option.key}
                title={option.label}
                onPress={() => handleSortSelect(option.key)}
                titleStyle={{
                  color: sortSelectText,
                  fontWeight: active ? "700" : "500",
                }}
                right={() =>
                  active ? (
                    <Feather name="check" size={18} color={sortSelectText} />
                  ) : null
                }
              />
            );
          })}
        </Modal>
      </Portal>
    </View>
  );
}

export const HeaderChips = memo(HeaderChipsBase);

export default function HomeScreen() {
  const scheme = useColorScheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const contentMaxWidth = isTabletLike ? 980 : undefined;
  const sidePadding = isTabletLike ? 20 : 12;
  const router = useRouter();
  const { user, userData, logout } = useUser();
  const { t } = useTranslation();

  const [selectedStatus, setSelectedStatus] = useState<"all" | string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("fecha");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const palette = Colors[scheme ?? "light"];
  const {
    items,
    loading,
    loadingMore,
    refreshing,
    error,
    hasNext,
    refresh,
    loadMore,
  } = useServices();

  const { hide, show } = useTabBarVisibility();
  const listRef = useRef<FlatList>(null);
  const navigatingToNotificationsRef = useRef(false);

  const scrollY = useSharedValue(0);
  const prevY = useSharedValue(0);
  const showCompact = useSharedValue(false);
  const [didFirstFocusRefresh, setDidFirstFocusRefresh] = useState(false);

  useFocusEffect(
    useCallback(() => {
      navigatingToNotificationsRef.current = false;
      refresh({ silent: true });
      setDidFirstFocusRefresh(true);
    }, [refresh]),
  );

  const handleNotificationPress = useCallback(() => {
    if (navigatingToNotificationsRef.current) return;
    navigatingToNotificationsRef.current = true;
    router.push("/notifications" as any);
  }, [router]);

  // Redirigir a login solo cuando el usuario cierra sesión (logout), no cuando userData tarda en cargar
  useEffect(() => {
    if (user === null) {
      router.replace("/login");
    }
  }, [user, router]);

  // ----- SCROLL HANDLER -----
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = e.contentOffset.y;

      if (y < 20) {
        showCompact.value = false;
        runOnJS(show)();
        prevY.value = y;
        scrollY.value = y;
        return;
      }

      const goingUp = y < prevY.value;
      const delta = Math.abs(y - prevY.value);
      const TH = 8;

      if (goingUp && delta > TH) {
        showCompact.value = true;
        runOnJS(show)();
      } else if (!goingUp && delta > TH) {
        showCompact.value = false;
        runOnJS(hide)();
      }

      prevY.value = y;
      scrollY.value = y;
    },
  });

  // ----- FILTRO -----
  const filteredItems = useMemo(() => {
    let visible = [...(items || [])];

    const normalizeText = (value: any) =>
      String(value ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();

    const statusKeyFromService = (srv: any) =>
      srv.statusKey
        ? srv.statusKey
        : STATUS_KEY_SET.has(srv.status)
          ? srv.status
          : (LEGACY_STATUS_TO_KEY[srv.status] ?? String(srv.status ?? ""));

    const getSortableField = (srv: any, field: "origen" | "destino") =>
      String(srv?.[field] ?? "");

    const getSortableStatus = (srv: any) =>
      normalizeText(statusKeyFromService(srv) || srv?.status);

    const getCreatedAtMs = (srv: any) => {
      const createdAt = srv?.createdAt;
      if (!createdAt) return 0;
      if (typeof createdAt?.toDate === "function") {
        const dt = createdAt.toDate();
        return dt instanceof Date && !Number.isNaN(dt.getTime()) ? dt.getTime() : 0;
      }
      if (typeof createdAt?.seconds === "number") {
        return createdAt.seconds * 1000;
      }
      const parsed = new Date(createdAt).getTime();
      return Number.isNaN(parsed) ? 0 : parsed;
    };

    // Si NO es admin, mostrar solo los del usuario
    if (userData?.role !== "Admin") {
      const uid = userData?.id;
      visible = visible.filter((srv: any) => srv.user_id === uid);
    }

    // Filtro por status (acepta statusKey o legacy label → key)
    if (selectedStatus !== "all") {
      visible = visible.filter((srv: any) => {
        const key = statusKeyFromService(srv);
        return key === selectedStatus;
      });
    }

    // Filtro por búsqueda
    if (search?.trim()) {
      const term = normalizeText(search);
      visible = visible.filter((srv: any) => {
        const st = normalizeText(srv.status);
        return (
          normalizeText(srv.origen).includes(term) ||
          normalizeText(srv.destino).includes(term) ||
          st.includes(term)
        );
      });
    }

    visible.sort((a: any, b: any) => {
      let result = 0;
      if (sortBy === "fecha") {
        result = getCreatedAtMs(a) - getCreatedAtMs(b);
      } else if (sortBy === "origen") {
        result = getSortableField(a, "origen").localeCompare(
          getSortableField(b, "origen"),
          "es",
          {
            sensitivity: "base",
          },
        );
      } else if (sortBy === "destino") {
        result = getSortableField(a, "destino").localeCompare(
          getSortableField(b, "destino"),
          "es",
          {
            sensitivity: "base",
          },
        );
      } else {
        result = getSortableStatus(a).localeCompare(
          getSortableStatus(b),
          "es",
          { sensitivity: "base" },
        );
      }

      return sortDirection === "asc" ? result : -result;
    });

    return visible;
  }, [
    items,
    userData?.role,
    userData?.id,
    selectedStatus,
    search,
    sortBy,
    sortDirection,
  ]);

  // ----- COMPACT BAR -----
  const COMPACT_H = 75;
  const compactStyle = useAnimatedStyle(() => {
    const visible = showCompact.value;
    return {
      transform: [
        {
          translateY: withTiming(visible ? 0 : -COMPACT_H - 16, {
            duration: 180,
          }),
        },
      ],
      opacity: withTiming(visible ? 1 : 0, { duration: 180 }),
    };
  });

  const onPressCard = useCallback(
    (item: any) => {
      router.push({ pathname: "/service/[id]", params: { id: item.id } });
    },
    [router],
  );

  // ----- RENDER -----
  return (
    <ThemedView style={[tw`flex-1`, { paddingTop: isLandscape ? 32 : 48 }]}>
      {!!error && (
        <View style={[tw`py-2`, { paddingHorizontal: sidePadding }]}>
          <Text style={{ color: "#ef4444" }}>
            {String(error?.message ?? "").includes("index")
              ? t("ErrorNeedsIndex")
              : t("ErrorGeneric")}
          </Text>
        </View>
      )}

      {/* Compact bar */}
      <Animated.View
        style={[
          compactStyle,
          {
            position: "absolute",
            top: isLandscape ? 20 : 30,
            left: 0,
            right: 0,
            height: COMPACT_H,
            paddingHorizontal: 18,
            backgroundColor: scheme === "dark" ? "#2B2B2B" : "#E5E7EB",
            borderBottomWidth: 0,
            borderColor: scheme === "dark" ? "#1B2632" : "#C9C1B1",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            zIndex: 99999999,
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() =>
            (listRef.current as any)?.scrollToOffset({
              offset: 0,
              animated: true,
            })
          }
          style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <Feather
            name="home"
            color={Colors[scheme ?? "light"].text}
            size={18}
          />
          <ThemedText
            style={{
              fontWeight: "700",
              color: Colors[scheme ?? "light"].text,
              fontSize: 16,
            }}
            numberOfLines={1}
          >
            {t("HomeTitleCompact")}
          </ThemedText>
        </TouchableOpacity>

        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <TouchableOpacity
            onPress={() =>
              (listRef.current as any)?.scrollToOffset({
                offset: 0,
                animated: true,
              })
            }
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: Colors[scheme ?? "light"].border,
              backgroundColor: "transparent",
            }}
          >
            <Feather
              name="sliders"
              color={Colors[scheme ?? "light"].text}
              size={18}
            />
          </TouchableOpacity>
        </View>
      </Animated.View>

      {/* Loader de pantalla completa SOLO cuando aún no hay datos */}
      {loading && !items?.length ? (
        <View style={[tw`flex-1 items-center justify-center`]}>
          <ActivityIndicator color={Colors[scheme ?? "light"].icon} />
          <Text style={{ color: Colors[scheme ?? "light"].text, marginTop: 8 }}>
            {t("Loading")}
          </Text>
        </View>
      ) : (
        <View style={{ flex: 1, width: "100%", alignSelf: "center", maxWidth: contentMaxWidth }}>
          <Animated.FlatList
            ref={listRef as any}
            data={filteredItems}
            keyExtractor={(it: any) => it.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => onPressCard(item)}
              >
                <StatusListItem item={item} />
              </TouchableOpacity>
            )}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <HeaderChips
                selectedStatus={selectedStatus}
                setSelectedStatus={setSelectedStatus}
                search={search}
                setSearch={setSearch}
                onNotificationPress={handleNotificationPress}
                sortBy={sortBy}
                setSortBy={setSortBy}
                sortDirection={sortDirection}
                setSortDirection={setSortDirection}
                userRole={userData?.role}
              />
            }
            onScroll={onScroll}
            scrollEventThrottle={16}
            refreshControl={
              items?.length || didFirstFocusRefresh ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => refresh({ silent: false })}
                  tintColor={Colors[scheme ?? "light"].icon}
                  progressViewOffset={0}
                />
              ) : undefined
            }
            contentContainerStyle={{
              paddingBottom: 100,
              paddingHorizontal: sidePadding,
              flexGrow: filteredItems.length === 0 ? 1 : 0,
              paddingTop: 0,
            }}
            ListHeaderComponentStyle={{ marginTop: 0, paddingTop: 0 }}
            onEndReachedThreshold={0.4}
            onEndReached={() => {
              if (!loadingMore && hasNext) loadMore();
            }}
            ListFooterComponent={
              hasNext ? (
                loadingMore ? (
                  <View style={[tw`py-4 items-center`]}>
                    <ActivityIndicator color={Colors[scheme ?? "light"].icon} />
                  </View>
                ) : (
                  <View style={[tw`py-2 items-center`]}>
                    <Button
                      mode="outlined"
                      onPress={() => loadMore()}
                      icon={() => (
                        <Feather
                          name="refresh-ccw"
                          size={16}
                          color={Colors[scheme ?? "light"].text}
                        />
                      )}
                      style={{
                        borderColor: Colors[scheme ?? "light"].border,
                        borderRadius: 999,
                      }}
                      labelStyle={{ color: Colors[scheme ?? "light"].text }}
                    >
                      {t("LoadMore")}
                    </Button>
                  </View>
                )
              ) : null
            }
            ListEmptyComponent={
              !loading && filteredItems.length === 0 ? (
                <View style={[tw`flex-1 justify-center items-center px-6 z-0`]}>
                  <Feather
                    name="inbox"
                    color={Colors[scheme ?? "light"].icon}
                    size={50}
                  />
                  <Text
                    style={{
                      color: Colors[scheme ?? "light"].icon,
                      marginTop: 12,
                      fontSize: 16,
                      textAlign: "center",
                      opacity: 0.8,
                    }}
                  >
                    {selectedStatus !== "all" || (search ?? "").trim()
                      ? t("NoResults")
                      : t("NoServices")}
                  </Text>
                </View>
              ) : null
            }
          />

          {/* Botón flotante solo para Cliente */}
          {userData?.role === "Cliente" && (
            <TouchableOpacity
              onPress={() => router.push("/addService")}
              style={[
                tw`absolute bottom-28 right-6 rounded-full p-4 shadow-lg`,
                { backgroundColor: "#942821" },
              ]}
            >
              <Ionicons name="add" size={28} color="white" />
            </TouchableOpacity>
          )}
          {userData?.role === "Admin" && (
            <TouchableOpacity
              onPress={() => router.push("/clients")}
              style={[
                tw`absolute bottom-32 right-6 rounded-full p-4 shadow-lg`,
                { backgroundColor: "#942821" },
              ]}
            >
              <Feather name="users" size={26} color="white" />
            </TouchableOpacity>
          )}
        </View>
      )}
    </ThemedView>
  );
}
