import React, { useMemo, useState } from "react";
import {
  SafeAreaView,
  View,
  ScrollView,
  Platform,
  useColorScheme,
  TouchableOpacity,
  KeyboardTypeOptions,
  useWindowDimensions,
} from "react-native";
import {
  Button,
  List,
  TextInput as Input,
  Text,
  HelperText,
  Portal,
  Modal,
} from "react-native-paper";
import { Colors } from "@/constants/Colors";
import tw from "tailwind-react-native-classnames";
import Toast from "react-native-toast-message";
import { useRouter } from "expo-router";
import { db } from "@/services/firebase";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import {
  CITY_DATA,
  City,
  getCitySubdivisionLabel,
  getCitySubdivisions,
} from "@/services/cities";

type OptionKey =
  | "nip"
  | "nombre_finado"
  | "nombre_autorizado"
  | "origen_destino";

type InputMeta = {
  label: string;
  placeholder: string;
  keyboardType: KeyboardTypeOptions;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  maxLength: number;
  validate: (v: string) => string;
};

type Country = "mx" | "usa";

export default function TabThreeScreen() {
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const inputTextColor = scheme === "dark" ? "#1F2937" : palette.text;
  const router = useRouter();
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const contentMaxWidth = isTabletLike ? (isLandscape ? 760 : 680) : undefined;
  const horizontalPadding = isTabletLike ? 24 : 16;
  const sheetMarginHorizontal = isTabletLike ? Math.max(24, Math.round(width * 0.12)) : 16;
  const sheetMaxHeight = Math.max(320, Math.floor(height * (isLandscape ? 0.8 : 0.85)));
  const originDestBorderColor = scheme === "dark" ? "#FFFFFF" : "#1F2937";
  const originDestTextColor = scheme === "dark" ? "#FFFFFF" : "#1F2937";

  const OPTIONS: { key: OptionKey; label: string; icon: string }[] = [
    { key: "nip", label: t("SearchTypeNIP"), icon: "key" },
    {
      key: "nombre_finado",
      label: t("SearchTypeNombreFinado"),
      icon: "account",
    },
    {
      key: "nombre_autorizado",
      label: t("SearchTypeNombreAutorizado"),
      icon: "account-outline",
    },
    {
      key: "origen_destino",
      label: t("SearchTypeOrigenDestino"),
      icon: "office-building",
    },
  ];

  const [selected, setSelected] = useState<OptionKey>("nip");
  const [value, setValue] = useState<string>("");
  const [touched, setTouched] = useState<boolean>(false);

  const [origin, setOrigin] = useState<City | null>(null);
  const [dest, setDest] = useState<City | null>(null);

  const [originCountry, setOriginCountry] = useState<Country>("mx");
  const [destCountry, setDestCountry] = useState<Country>("mx");
  const [originSearch, setOriginSearch] = useState("");
  const [destSearch, setDestSearch] = useState("");

  const [pickerVisible, setPickerVisible] = useState(false);
  const [originVisible, setOriginVisible] = useState(false);
  const [destVisible, setDestVisible] = useState(false);

  const [searching, setSearching] = useState(false);

  const selectedOpt = OPTIONS.find((o) => o.key === selected);

  const handlePick = (key: OptionKey) => {
    setSelected(key);
    setPickerVisible(false);
    setValue("");
    setTouched(false);
    if (key !== "origen_destino") {
      setOrigin(null);
      setDest(null);
    }
  };

  const inputMeta: InputMeta = useMemo<InputMeta>(() => {
    switch (selected) {
      case "nip":
        return {
          label: t("SearchTypeNIP"),
          placeholder: t("PlaceholderBuscarPorNIP"),
          keyboardType: (Platform.select({
            ios: "default",
            android: "default",
            default: "numeric",
          }) ?? "numeric") as KeyboardTypeOptions,
          maxLength: 20,
          validate: (v: string) =>
            v.trim().length >= 2 ? "" : t("ValidationMin2"),
        };
      case "nombre_finado":
        return {
          label: t("SearchTypeNombreFinado"),
          placeholder: t("PlaceholderNombreCompleto"),
          keyboardType: "default",
          autoCapitalize: "words",
          maxLength: 80,
          validate: (v: string) =>
            v.trim().length >= 2 ? "" : t("ValidationNombreInvalido"),
        };
      case "nombre_autorizado":
        return {
          label: t("SearchTypeNombreAutorizado"),
          placeholder: t("PlaceholderEscribeNombre"),
          keyboardType: "default",
          autoCapitalize: "words",
          maxLength: 80,
          validate: (v: string) =>
            v.trim().length >= 2 ? "" : t("ValidationNombreInvalido"),
        };
      case "origen_destino":
        return {
          label: "",
          placeholder: "",
          keyboardType: "default",
          maxLength: 0,
          validate: (_: string) => "",
        };
      default:
        return {
          label: t("ValorLabel"),
          placeholder: t("PlaceholderEscribeAqui"),
          keyboardType: "default",
          maxLength: 100,
          validate: (_: string) => "",
        };
    }
  }, [selected, t]);

  const errorMessage = touched ? inputMeta.validate(value) : "";
  const canSubmit =
    selected === "origen_destino"
      ? Boolean(origin && dest)
      : !errorMessage && value.trim().length > 0;

  const normalize = (s: any) =>
    String(s ?? "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ");

  const matchIncludes = (hay: any, needle: string) =>
    normalize(hay).includes(normalize(needle));

  const getCitySearchText = (country: Country, city: City) =>
    `${city.name} ${getCitySubdivisions(country, city.id).join(" ")}`;

  // --------- FIRESTORE SEARCH + NAV (FIX: SIEMPRE buscar IDs y enviar ids) ---------
  // Nota: "contactos autorizados" están al mismo nivel (no arrays). Buscamos por:
  // - nip_rastreo (exacto)
  // - nombre_finado (includes)
  // - nombre_autorizado (includes) + fallback a posibles keys comunes (top-level)
  // - origen/destino (exacto por name)
  const doSearch = async () => {
    try {
      setSearching(true);

      const svcCol = collection(db, "services");

      // -------- NIP (exacto) --------
      if (selected === "nip") {
        const v = value.trim().replace(/\s+/g, "").replace(/\n/g, "");
        const qFirestore = query(svcCol, where("nip_rastreo", "==", v));
        const snap = await getDocs(qFirestore);

        if (snap.empty) {
          Toast.show({ type: "info", text2: t("NoResultsForCriteria") });
          return;
        }

        const ids = snap.docs.map((d) => d.id);

        router.push({
          pathname: "/tracking/results",
          params: { q: "nip", ids: ids.join(",") },
        });
        return;
      }

      // -------- NOMBRE FINADO (parcial) -> traer IDs --------
      if (selected === "nombre_finado") {
        const v = value.trim();
        const snap = await getDocs(svcCol);

        if (snap.empty) {
          Toast.show({ type: "info", text2: t("NoResultsForCriteria") });
          return;
        }

        const ids = snap.docs
          .filter((d) => matchIncludes(d.data()?.nombre_finado, v))
          .map((d) => d.id);

        if (ids.length === 0) {
          Toast.show({ type: "info", text2: t("NoResultsForCriteria") });
          return;
        }

        router.push({
          pathname: "/tracking/results",
          params: { q: "nombre_finado", ids: ids.join(","), v },
        });
        return;
      }

      // -------- NOMBRE AUTORIZADO (parcial) -> traer IDs --------
      if (selected === "nombre_autorizado") {
        const v = value.trim();
        const snap = await getDocs(svcCol);

        if (snap.empty) {
          Toast.show({ type: "info", text2: t("NoResultsForCriteria") });
          return;
        }

        // Buscar solo por los dos campos definidos del servicio
        const AUTH_NAME_KEYS = [
          "nombre_familiar_recibe",
          "nombre_contacto",
        ] as const;

        const ids = snap.docs
          .filter((d) => {
            const data: any = d.data();
            return AUTH_NAME_KEYS.some((k) => matchIncludes(data?.[k], v));
          })
          .map((d) => d.id);

        if (ids.length === 0) {
          Toast.show({ type: "info", text2: t("NoResultsForCriteria") });
          return;
        }

        router.push({
          pathname: "/tracking/results",
          params: { q: "nombre_autorizado", ids: ids.join(","), v },
        });
        return;
      }

      // -------- ORIGEN / DESTINO (exacto) --------
      if (selected === "origen_destino") {
        if (!origin || !dest) return;

        const qFirestore = query(
          svcCol,
          where("origen", "==", origin.name),
          where("destino", "==", dest.name)
        );

        const snap = await getDocs(qFirestore);

        if (snap.empty) {
          Toast.show({ type: "info", text2: t("NoResultsForCriteria") });
          return;
        }

        const ids = snap.docs.map((d) => d.id);

        router.push({
          pathname: "/tracking/results",
          params: { q: "origen_destino", ids: ids.join(",") },
        });
      }
    } catch (e) {
      console.error(e);
      Toast.show({ type: "error", text2: t("SearchError") });
    } finally {
      setSearching(false);
    }
  };

  const modalContainerStyle = {
    backgroundColor: "#111827",
    marginHorizontal: sheetMarginHorizontal,
    marginBottom: 0,
    borderRadius: 20,
    marginTop: "auto" as const,
    height: sheetMaxHeight,
    overflow: "hidden" as const,
  };

  const modalOptionsStyle = {
    backgroundColor: "#111827",
    marginHorizontal: sheetMarginHorizontal,
    marginBottom: 0,
    borderRadius: 20,
    marginTop: "auto" as const,
    height: sheetMaxHeight,
    overflow: "hidden" as const,
  };

  const RadioRow = ({
    value,
    setValue,
    labelLeft,
    labelRight,
  }: {
    value: Country;
    setValue: (v: Country) => void;
    labelLeft: string;
    labelRight: string;
  }) => {
    const isMX = value === "mx";
    return (
      <View style={[tw`flex-row items-center justify-between px-4 py-3`]}>
        <TouchableOpacity
          onPress={() => setValue("mx")}
          style={[tw`flex-row items-center`]}
          accessibilityRole="radio"
          accessibilityState={{ checked: isMX }}
        >
          <View
            style={{
              width: 18,
              height: 18,
              borderRadius: 999,
              borderWidth: 2,
              borderColor: isMX ? "#591919" : "#9ca3af",
              alignItems: "center",
              justifyContent: "center",
              marginRight: 8,
            }}
          >
            {isMX ? (
              <View
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 999,
                  backgroundColor: "#591919",
                }}
              />
            ) : null}
          </View>
          <Text
            style={{
              color: "#fff",
              fontWeight: isMX ? "700" : "500",
            }}
          >
            {labelLeft}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setValue("usa")}
          style={[tw`flex-row items-center`]}
          accessibilityRole="radio"
          accessibilityState={{ checked: !isMX }}
        >
          <View
            style={{
              width: 18,
              height: 18,
              borderRadius: 999,
              borderWidth: 2,
              borderColor: !isMX ? "#591919" : "#9ca3af",
              alignItems: "center",
              justifyContent: "center",
              marginRight: 8,
            }}
          >
            {!isMX ? (
              <View
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 999,
                  backgroundColor: "#591919",
                }}
              />
            ) : null}
          </View>
          <Text
            style={{
              color: "#fff",
              fontWeight: !isMX ? "700" : "500",
            }}
          >
            {labelRight}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const originList = useMemo(
    () =>
      [...CITY_DATA[originCountry]].sort((a, b) =>
        a.name.localeCompare(b.name, "es", { sensitivity: "base" }),
      ),
    [originCountry],
  );
  const destList = useMemo(
    () =>
      [...CITY_DATA[destCountry]].sort((a, b) =>
        a.name.localeCompare(b.name, "es", { sensitivity: "base" }),
      ),
    [destCountry],
  );

  const filteredOriginList = useMemo(() => {
    const query = normalize(originSearch);
    if (!query) return originList;
    return originList.filter((city) =>
      normalize(getCitySearchText(originCountry, city)).includes(query),
    );
  }, [originCountry, originList, originSearch]);

  const filteredDestList = useMemo(() => {
    const query = normalize(destSearch);
    if (!query) return destList;
    return destList.filter((city) =>
      normalize(getCitySearchText(destCountry, city)).includes(query),
    );
  }, [destCountry, destList, destSearch]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
      <ScrollView
        contentContainerStyle={{
          gap: 16,
          paddingBottom: 24,
          paddingTop: isLandscape ? 20 : 28,
          paddingHorizontal: horizontalPadding,
          width: "100%",
          alignSelf: "center",
          maxWidth: contentMaxWidth,
        }}
        keyboardShouldPersistTaps="handled"
        style={[tw`flex-1`]}
      >
        <View style={{ gap: 8 }}>
          <Text
            variant="headlineMedium"
            style={{ color: palette.text, fontWeight: "700" }}
          >
            {t("Tracking")}
          </Text>
          <Text style={{ opacity: 0.7, color: palette.text }}>
            {t("TrackingSubtitle")}
          </Text>
        </View>

        <View style={{ marginTop: 24 }}>
          <Text
            style={{
              marginBottom: 14,
              fontWeight: "600",
              color: palette.text,
              fontSize: 20,
            }}
          >
            {t("TipoBusqueda")}
          </Text>
          <TouchableOpacity
            onPress={() => setPickerVisible(true)}
            style={{
              backgroundColor: palette.bgCard,
              borderColor: palette.border,
              borderWidth: 1,
              borderRadius: 16,
              paddingVertical: 14,
              paddingHorizontal: 14,
            }}
          >
            <Text style={{ color: inputTextColor, fontSize: 16 }}>
              {selectedOpt?.label ?? t("EligeUnaOpcion")}
            </Text>
          </TouchableOpacity>
        </View>

        {selected !== "origen_destino" ? (
          <View style={{ marginTop: 24 }}>
            <Text
              style={{
                marginBottom: 8,
                fontWeight: "600",
                color: palette.text,
                fontSize: 16,
              }}
            >
              {inputMeta.label}
            </Text>
            <Input
              placeholder={inputMeta.placeholder}
              value={value}
              onChangeText={setValue}
              onBlur={() => setTouched(true)}
              error={Boolean(touched && inputMeta.validate(value))}
              autoCapitalize={inputMeta.autoCapitalize ?? "sentences"}
              keyboardType={inputMeta.keyboardType}
              maxLength={inputMeta.maxLength}
              mode="outlined"
              outlineStyle={{
                backgroundColor: palette.bgCard,
                borderColor: palette.border,
                borderRadius: 16,
              }}
              textColor={inputTextColor}
              placeholderTextColor={palette.cardSubtitle}
              theme={{
                colors: {
                  primary: palette.tint,
                  text: inputTextColor,
                  placeholder: palette.cardSubtitle,
                },
              }}
            />
            <HelperText
              type="error"
              visible={Boolean(touched && inputMeta.validate(value))}
              style={{ color: "#ff6666" }}
            >
              {errorMessage}
            </HelperText>

            <Button
              mode="contained"
              onPress={doSearch}
              disabled={!canSubmit || searching}
              loading={searching}
              style={{
                backgroundColor: "#942821",
                borderRadius: 18,
                paddingVertical: 6,
                marginTop: 20,
              }}
              textColor="#ffffff"
              labelStyle={{
                fontSize: 17,
                fontWeight: "600",
                textTransform: "none",
              }}
            >
              {t("Buscar")}
            </Button>
          </View>
        ) : (
          <View style={{ marginTop: 24, gap: 10 }}>
            <Text style={{ color: palette.text, fontWeight: "600", fontSize: 16 }}>
              {t("OrigenLabel")}
            </Text>

            <Button
              mode="outlined"
              icon="airplane-takeoff"
              onPress={() => setOriginVisible(true)}
              style={{
                borderColor: originDestBorderColor,
                borderRadius: 16,
                backgroundColor: "transparent",
              }}
              textColor={originDestTextColor}
            >
              {origin?.name ?? t("placeholders.selectOrigin")}
            </Button>

            <Text
              style={{
                color: palette.text,
                fontWeight: "600",
                fontSize: 16,
                marginTop: 16,
              }}
            >
              {t("DestinoLabel")}
            </Text>

            <Button
              mode="outlined"
              icon="map-marker"
              onPress={() => setDestVisible(true)}
              style={{
                borderColor: originDestBorderColor,
                borderRadius: 16,
                backgroundColor: "transparent",
              }}
              textColor={originDestTextColor}
            >
              {dest?.name ?? t("placeholders.selectDestination")}
            </Button>

            <Button
              mode="contained"
              onPress={doSearch}
              disabled={!canSubmit || searching}
              loading={searching}
              style={{
                backgroundColor: "#942821",
                borderRadius: 18,
                paddingVertical: 6,
                marginTop: 20,
              }}
              textColor="#ffffff"
              labelStyle={{
                fontSize: 17,
                fontWeight: "600",
                textTransform: "none",
              }}
            >
              {t("Buscar")}
            </Button>
          </View>
        )}
      </ScrollView>

      <Portal>
        <Modal
          visible={pickerVisible}
          onDismiss={() => setPickerVisible(false)}
          contentContainerStyle={modalOptionsStyle}
        >
          <List.Item
            onPress={() => setPickerVisible(false)}
            title={t("SelectOption")}
            titleStyle={{ fontWeight: "600", fontSize: 20, color: "#fff" }}
            right={(props) => <List.Icon {...props} icon="close" />}
          />
          <ScrollView style={{ flex: 1 }}>
            {OPTIONS.map((opt) => {
              const active = opt.key === selected;
              return (
                <List.Item
                  key={opt.key}
                  onPress={() => handlePick(opt.key)}
                  title={opt.label}
                  titleStyle={{
                    fontWeight: active ? "800" : "500",
                    color: active
                      ? scheme === "dark"
                        ? "#d1d5db"
                        : "#1f2937"
                      : "#6b7280",
                  }}
                  left={(props) => (
                    <List.Icon
                      {...props}
                      icon={opt.icon}
                      color={
                        active
                          ? scheme === "dark"
                            ? "#d1d5db"
                            : "#1f2937"
                          : "#9ca3af"
                      }
                    />
                  )}
                  right={(props) =>
                    active ? (
                      <List.Icon
                        {...props}
                        icon="check"
                        color={scheme === "dark" ? "#d1d5db" : "#1f2937"}
                      />
                    ) : null
                  }
                />
              );
            })}
          </ScrollView>
        </Modal>

        <Modal
          visible={originVisible}
          onDismiss={() => setOriginVisible(false)}
          contentContainerStyle={modalContainerStyle}
        >
          <List.Item
            onPress={() => setOriginVisible(false)}
            title={t("modals.selectOriginCity")}
            titleStyle={{
              color: "#f3f4f6",
              fontWeight: "600",
              fontSize: 18,
              paddingHorizontal: 8,
              paddingVertical: 8,
            }}
            right={(props) => (
              <List.Icon {...props} icon="close" color="#fff" />
            )}
          />

          <RadioRow
            value={originCountry}
            setValue={(v) => {
              setOriginCountry(v);
              setOrigin(null);
              setOriginSearch("");
            }}
            labelLeft={t("filters.citiesMx")}
            labelRight={t("filters.citiesUsa")}
          />

          <ScrollView style={[tw`px-6`, { flex: 1 }]}>
            <Input
              mode="outlined"
              value={originSearch}
              onChangeText={setOriginSearch}
              placeholder={t("Buscar")}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ marginBottom: 12, backgroundColor: "#1f2937" }}
              textColor="#fff"
              placeholderTextColor="#9ca3af"
              outlineStyle={{
                borderColor: "#374151",
                borderRadius: 12,
              }}
              theme={{
                colors: {
                  primary: "#942821",
                },
              }}
            />
            {filteredOriginList.map((city) => (
              <List.Item
                key={`origin-${city.id}`}
                title={city.name}
                description={getCitySubdivisionLabel(originCountry, city.id)}
                onPress={() => {
                  setOrigin(city);
                  setOriginSearch("");
                  setOriginVisible(false);
                }}
                titleStyle={{
                  color: origin?.id === city.id ? "#fff" : "#d1d5db",
                  fontWeight: origin?.id === city.id ? "800" : "400",
                }}
                descriptionStyle={{ color: "#9ca3af" }}
                left={() => (
                  <Ionicons
                    name="pin-outline"
                    size={20}
                    color={origin?.id === city.id ? "#fff" : "#9ca3af"}
                    style={{ marginRight: 0 }}
                  />
                )}
                right={() =>
                  origin?.id === city.id ? (
                    <Ionicons name="checkmark-outline" size={22} color="#fff" />
                  ) : null
                }
              />
            ))}
            {filteredOriginList.length === 0 ? (
              <Text style={{ color: "#9ca3af", paddingVertical: 8 }}>
                {t("NoResultsForCriteria")}
              </Text>
            ) : null}
          </ScrollView>
        </Modal>

        <Modal
          visible={destVisible}
          onDismiss={() => setDestVisible(false)}
          contentContainerStyle={modalContainerStyle}
        >
          <List.Item
            onPress={() => setDestVisible(false)}
            title={t("modals.selectDestinationCity")}
            titleStyle={{
              color: "#f3f4f6",
              fontWeight: "600",
              fontSize: 18,
              paddingHorizontal: 8,
              paddingVertical: 8,
              marginTop: 10,
            }}
            right={(props) => (
              <List.Icon {...props} icon="close" color="#fff" />
            )}
          />

          <RadioRow
            value={destCountry}
            setValue={(v) => {
              setDestCountry(v);
              setDest(null);
              setDestSearch("");
            }}
            labelLeft={t("filters.citiesMx")}
            labelRight={t("filters.citiesUsa")}
          />

          <ScrollView style={[tw`px-6`, { flex: 1 }]}>
            <Input
              mode="outlined"
              value={destSearch}
              onChangeText={setDestSearch}
              placeholder={t("Buscar")}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ marginBottom: 12, backgroundColor: "#1f2937" }}
              textColor="#fff"
              placeholderTextColor="#9ca3af"
              outlineStyle={{
                borderColor: "#374151",
                borderRadius: 12,
              }}
              theme={{
                colors: {
                  primary: "#942821",
                },
              }}
            />
            {filteredDestList.map((city) => (
              <List.Item
                key={`dest-${city.id}`}
                title={city.name}
                description={getCitySubdivisionLabel(destCountry, city.id)}
                onPress={() => {
                  setDest(city);
                  setDestSearch("");
                  setDestVisible(false);
                }}
                titleStyle={{
                  color: dest?.id === city.id ? "#fff" : "#d1d5db",
                  fontWeight: dest?.id === city.id ? "800" : "400",
                }}
                descriptionStyle={{ color: "#9ca3af" }}
                left={() => (
                  <Ionicons
                    name="pin-outline"
                    size={20}
                    color={dest?.id === city.id ? "#fff" : "#9ca3af"}
                    style={{ marginRight: 0 }}
                  />
                )}
                right={() =>
                  dest?.id === city.id ? (
                    <Ionicons name="checkmark-outline" size={22} color="#fff" />
                  ) : null
                }
              />
            ))}
            {filteredDestList.length === 0 ? (
              <Text style={{ color: "#9ca3af", paddingVertical: 8 }}>
                {t("NoResultsForCriteria")}
              </Text>
            ) : null}
          </ScrollView>
        </Modal>
      </Portal>
    </SafeAreaView>
  );
}
