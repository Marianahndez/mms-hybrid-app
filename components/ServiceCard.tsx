// components/StatusListItem.tsx
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants/Colors";
import { useUser } from "@/context/UserContext";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View, useColorScheme } from "react-native";
import tw from "tailwind-react-native-classnames";

// Posibles estatus nuevos/anteriores
type ServiceStatus =
  | "acotizar"
  | "cotizado"
  | "sinconfirmar"
  | "completado"
  | "entregado"
  | "enproceso"
  | "programado"
  | "cancelado"
  | "pendiente_cotizar"
  | "pendiente_confirmar"
  | "confirmado"
  | "recoger_hoy"
  | "transito_usa"
  | "transito_mx"
  | string; // fallback

export type ServiceItem = {
  id: string;
  origen?: string;
  destino?: string;
  nombre_finado?: string;
  nip_rastreo?: string;
  notas?: string;
  mortuary_name?: string;
  cotizacion?: string;
  status?: ServiceStatus;
  timestamp?: number;
  fecha?: string;
  fecha_recoleccion?: string;
  fecha_entrega?: string;
  title?: string;
  subtitle?: string;
  priceMXN?: number;
  dateLabel?: string;
  titulo_servicio?: string;
  service?: string;
  funeraria_recibe?: string;
};

// Id del servicio (addService) -> clave de traducción (serviceOptions.*)
const SERVICE_ID_TO_LABEL_KEY: Record<string, string> = {
  "t-translado": "serviceOptions.traslado",
  "t-tramites": "serviceOptions.tramites",
  "e-punta": "serviceOptions.entregaEnPunto",
  "e-ruta": "serviceOptions.enRuta",
};

const statusStyles: Record<
  string,
  {
    bg: string;
    fg: string;
    labelKey: string;
    icon: keyof typeof Feather.glyphMap;
  }
> = {
  entregado: {
    bg: "#22c55e",
    fg: "#0b0b0b",
    labelKey: "LBLDelivered",
    icon: "check",
  },
  transito_mx: {
    bg: "#3b82f6",
    fg: "#0b0b0b",
    labelKey: "LBLInTransitMX",
    icon: "truck",
  },
  pendiente_cotizar: {
    bg: "#f59e0b",
    fg: "#0b0b0b",
    labelKey: "LBLPendingQuote",
    icon: "file-text",
  },
  cotizado: {
    bg: "#10b981",
    fg: "#0b0b0b",
    labelKey: "LBLQuoted",
    icon: "check-circle",
  },
  pendiente_confirmar: {
    bg: "#64748b",
    fg: "#0b0b0b",
    labelKey: "LBLPendingConfirm",
    icon: "alert-circle",
  },
  confirmado: {
    bg: "#a855f7",
    fg: "#0b0b0b",
    labelKey: "LBLConfirmed",
    icon: "thumbs-up",
  },
  recoger_hoy: {
    bg: "#ef4444",
    fg: "#fff",
    labelKey: "LBLPickupToday",
    icon: "calendar",
  },
  transito_usa: {
    bg: "#0ea5e9",
    fg: "#0b0b0b",
    labelKey: "LBLInTransitUSA",
    icon: "truck",
  },
};

// Fallback visual si viene un estatus desconocido
const defaultStatusStyle = {
  bg: "#94a3b8",
  fg: "#0b0b0b",
  labelKey: "LBLInProgress",
  icon: "info" as const,
};

function capitalize(str: string) {
  return str
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateLabel(timestamp?: number, fecha?: string): string {
  if (typeof timestamp === "number" && isFinite(timestamp)) {
    try {
      const d = new Date(timestamp);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}/${m}/${day}`;
    } catch {}
  }
  if (fecha && typeof fecha === "string") {
    const trimmed = fecha.trim();
    if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(trimmed)) return trimmed;
    const parts = trimmed.split(/[/\-.]/);
    if (parts.length >= 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return `${y}/${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}`;
      }
      const d2 = parseInt(parts[0], 10);
      const m2 = parseInt(parts[1], 10);
      const y2 = parseInt(parts[2], 10);
      if (!isNaN(y2) && !isNaN(m2) && !isNaN(d2)) {
        return `${y2}/${String(m2).padStart(2, "0")}/${String(d2).padStart(2, "0")}`;
      }
    }
    return trimmed;
  }
  return "";
}

type Props = {
  item: ServiceItem;
  onPress?: (it: ServiceItem) => void;
  onLongPress?: (it: ServiceItem) => void;
};

export default function StatusListItem({ item, onPress, onLongPress }: Props) {
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const router = useRouter();
  const { userData } = useUser();
  const { t } = useTranslation();

  const role = userData?.role || "Cliente";

  const derived = useMemo(() => {
    const title = `${(item.origen || "").trim()} → ${(
      item.destino || ""
    ).trim()}`;

    const subtitle =
      (item.nip_rastreo ? `${t("NIP")} ${item.nip_rastreo}` : "") +
        (item.mortuary_name ? ` · ${capitalize(item.mortuary_name)}` : "") ||
      item.notas ||
      item.subtitle ||
      "";

    const dateLabel =
      item.dateLabel || formatDateLabel(item.timestamp, item.fecha);
    const collectionDateLabel = formatDateLabel(undefined, item.fecha_recoleccion);
    const deliveryDateLabel = formatDateLabel(undefined, item.fecha_entrega);

    const st =
      statusStyles[(item.status || "").toLowerCase()] || defaultStatusStyle;

    const cotizacion =
      typeof item.priceMXN === "number"
        ? item.priceMXN.toLocaleString("es-MX", {
            style: "currency",
            currency: "MXN",
          })
        : (item.cotizacion || "").trim();

    return { title, subtitle, dateLabel, collectionDateLabel, deliveryDateLabel, st, cotizacion };
  }, [item, t]);

  const handlePress = () => {
    if (onPress) return onPress(item);
    if (item.id) {
      router.push({
        pathname: "/service/[id]",
        params: { id: String(item.id) },
      });
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={() => onLongPress?.(item)}
      style={({ pressed }) => [
        { opacity: pressed ? 0.9 : 1, paddingLeft: 12, paddingRight: 12 },
      ]}
    >
      <ThemedView
        style={[
          tw`flex-row rounded-2xl overflow-hidden`,
          { backgroundColor: palette.bgCard },
        ]}
      >
        {/* Contenido */}
        <View style={tw`p-4`}>
          {/* Chip con título (solo Admin si existe) */}
          {role === "Admin" && item?.titulo_servicio && (
            <View>
              <View style={[tw`flex-row items-center rounded-full px-3 py-2`]}>
                <Feather name="file-text" size={16} color={palette.cardTitle} />
                <ThemedText
                  style={[
                    tw`font-semibold ml-2`,
                    {
                      fontWeight: "800",
                      color: palette.cardTitle,
                      fontFamily: "Poppins_600SemiBold",
                      fontSize: 19,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {item?.titulo_servicio}
                </ThemedText>
              </View>
            </View>
          )}

          {/* Chip de estado */}
          <View>
            <View
              style={[
                tw`flex-row rounded-full px-3 py-2 mb-3`,
                { backgroundColor: derived.st.bg, alignSelf: "flex-start" },
              ]}
            >
              <Feather name={derived.st.icon} size={14} color={derived.st.fg} />
              <ThemedText
                style={[
                  tw`text-xs ml-1 font-semibold`,
                  {
                    color: derived.st.fg,
                    fontFamily: "Poppins_600SemiBold",
                    fontSize: 13,
                  },
                ]}
                numberOfLines={1}
              >
                {t(derived.st.labelKey)}
              </ThemedText>
            </View>
          </View>

          {/* Título y datos */}
          <View style={tw`px-2`}>
            <View style={tw`flex-row items-center justify-between`}>
              <ThemedText
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  fontFamily: "Poppins_600SemiBold",
                  color: palette.cardTitle,
                }}
                numberOfLines={3}
                ellipsizeMode="tail"
              >
                {(item.origen || "").trim()} → {(item.destino || "").trim()}
              </ThemedText>
            </View>

            {derived.subtitle ? (
              <View style={tw`flex-row items-center mt-2`}>
                <Feather name="user" size={14} color={palette.cardSubtitle} />
                <ThemedText
                  style={[
                    tw`ml-2 flex-1`,
                    {
                      color: palette.cardTitle,
                      fontSize: 18,
                      fontWeight: 600,
                      fontFamily: "Poppins_400Regular",
                    },
                  ]}
                  numberOfLines={2}
                >
                  {item.nombre_finado ? item.nombre_finado : t("DeceasedName")}
                </ThemedText>
              </View>
            ) : null}

            {item.service ? (
              <View style={tw`flex-row items-center mt-1`}>
                <Feather name="file-text" size={14} color={palette.cardSubtitle} />
                <ThemedText
                  style={[
                    tw`ml-2 flex-1 text-sm`,
                    {
                      color: palette.cardSubtitle,
                      fontFamily: "Poppins_400Regular",
                    },
                  ]}
                  numberOfLines={2}
                >
                  {SERVICE_ID_TO_LABEL_KEY[item.service]
                    ? t(SERVICE_ID_TO_LABEL_KEY[item.service])
                    : item.service}
                </ThemedText>
              </View>
            ) : null}

            {item.mortuary_name ? (
              <View style={tw`flex-row items-center mt-1`}>
                <Feather name="home" size={14} color={palette.cardSubtitle} />
                <ThemedText
                  style={[
                    tw`ml-2 flex-1 text-sm`,
                    {
                      color: palette.cardSubtitle,
                      fontFamily: "Poppins_400Regular",
                    },
                  ]}
                  numberOfLines={2}
                >
                  {capitalize(item.mortuary_name)}
                </ThemedText>
              </View>
            ) : null}

            <View>
              <View style={tw`flex-row items-center my-3`}>
                <Feather
                  name="calendar"
                  size={14}
                  color={palette.cardSubtitle}
                />
                <ThemedText
                  style={[
                    tw`text-xs ml-1`,
                    { color: palette.cardSubtitle },
                  ]}
                >
                  {t("RecordDate")}: {derived.collectionDateLabel || "—"}
                </ThemedText>
              </View>
            </View>

            <View style={tw`flex-row items-center `}>
              <Feather
                name="calendar"
                size={14}
                color={palette.cardSubtitle}
              />
              <ThemedText
                style={[tw`text-xs ml-1`, { color: palette.cardSubtitle }]}
              >
                {t("DeliveryDate")}: {derived.deliveryDateLabel || "—"}
              </ThemedText>
            </View>

            

            <View style={tw`flex-row items-center justify-between mt-3`}>
              {derived.cotizacion ? (
                <ThemedText
                  type="defaultSemiBold"
                  style={{
                    fontSize: 24,
                    marginTop: 5,
                    fontWeight: 800,
                    fontFamily: "Montserrat_700Bold",
                    color: palette.cardTitle,
                  }}
                >
                  ${derived.cotizacion}
                </ThemedText>
              ) : (
                <View />
              )}
            </View>
          </View>
        </View>
      </ThemedView>
    </Pressable>
  );
}
