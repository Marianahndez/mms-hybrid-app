import { Colors } from "@/constants/Colors";
import { db } from "@/services/firebase";
import i18n from "@/services/i18n";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { collection, getDocs, query, where } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import Toast from "react-native-toast-message";
import tw from "tailwind-react-native-classnames";

const SERVICE_ID_TO_LABEL_KEY: Record<string, string> = {
  "t-translado": "serviceOptions.traslado",
  "t-tramites": "serviceOptions.tramites",
  "e-punta": "serviceOptions.entregaEnPunto",
  "e-ruta": "serviceOptions.enRuta",
};

export default function Tracking({ route }: any) {
  const { nip } = useLocalSearchParams<{ nip: string }>();
  const [loading, setLoading] = useState(true);
  const [trackingInfo, setTrackingInfo] = useState<any>(null);
  const [list, setList] = useState<any[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<"call" | "logout" | "">("");
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const router = useRouter();
  const { t } = useTranslation();

  console.log("🚀 Componente Tracking renderizado");
  console.log("📌 NIP desde useLocalSearchParams:", nip);

  useEffect(() => {
    console.log("🔍 useEffect ejecutado, NIP recibido:", nip);

    const fetchTracking = async () => {
      console.log("📡 Iniciando fetchTracking con NIP:", nip);

      try {
        console.log("🔎 Creando query para buscar servicio...");
        const q = query(
          collection(db, "services"),
          where("nip_rastreo", "==", nip),
        );

        console.log("⏳ Ejecutando getDocs...");
        const snap = await getDocs(q);

        console.log("✅ Query completada. Resultados encontrados:", snap.size);
        console.log("📋 Documentos:", snap.docs.length);

        if (!snap.empty) {
          const doc = snap.docs[0];
          const data = doc.data();
          const serviceId = doc.id;

          // Mostrar todos los datos del servicio en consola
          console.log("========== DATOS DEL SERVICIO ==========");
          console.log("ID del documento:", serviceId);
          console.log("NIP de rastreo:", data.nip_rastreo);
          console.log("Status:", data.status);
          console.log("Status (tipo):", typeof data.status);
          console.log("Mortuary name:", data.mortuary_name);
          console.log("Origen:", data.origen);
          console.log("Destino:", data.destino);
          console.log("Nombre finado:", data.nombre_finado);
          console.log("Service:", data.service);
          console.log("Fecha:", data.fecha);
          console.log("Rastreo (cantidad):", data.rastreo?.length || 0);
          console.log("Auth list email:", data.auth_list_email);
          console.log("Auth list phone:", data.auth_list_phone);
          console.log("Sucursal:", data.sucursal);
          console.log("User ID:", data.user_id);
          console.log("Timestamp:", data.timestamp);
          console.log("========================================");
          console.log(
            "Datos completos del servicio:",
            JSON.stringify(data, null, 2),
          );

          setTrackingInfo(data);
          setList(data.rastreo || []);
          console.log("✅ Estado actualizado con datos del servicio");
        } else {
          console.log("❌ No se encontró servicio con NIP:", nip);
          console.log(
            "🔍 Verifica que el NIP sea correcto y que exista en Firestore",
          );
        }
      } catch (e) {
        console.error("❌ Error cargando tracking:", e);
        console.error("Error completo:", JSON.stringify(e, null, 2));
      } finally {
        console.log("🏁 Finalizando fetchTracking, setLoading(false)");
        setLoading(false);
      }
    };

    if (nip) {
      fetchTracking();
    } else {
      console.log("⚠️ NIP no disponible, no se puede buscar el servicio");
    }
  }, [nip]);

  const renderStatusLabel = (status?: string) => {
    // Reutilizamos tus claves existentes para los labels
    const statusMap: Record<
      string,
      {
        labelKey: string;
        color: string;
        iconColor: string;
        icon: keyof typeof Ionicons.glyphMap;
      }
    > = {
      pendiente_cotizar: {
        labelKey: "EsperandoCotizacion",
        color: "#ef4444", // red-500
        iconColor: "#ef4444",
        icon: "time-outline",
      },
      cotizado: {
        labelKey: "LBLStatusCotizado",
        color: "#3b82f6", // blue-500
        iconColor: "#3b82f6",
        icon: "document-text-outline",
      },
      pendiente_confirmar: {
        labelKey: "LBLStatusPendienteConfirmar",
        color: "#eab308", // yellow-500
        iconColor: "#eab308",
        icon: "hourglass-outline",
      },
      confirmado: {
        labelKey: "LBLStatusConfirmado",
        color: "#2563eb", // blue-600
        iconColor: "#2563eb",
        icon: "checkmark-outline",
      },
      recoger_hoy: {
        labelKey: "LBLStatusRecogerHoy",
        color: "#f97316", // orange-500
        iconColor: "#f97316",
        icon: "calendar-outline",
      },
      transito_mx: {
        labelKey: "EnTransitoMX",
        color: "#22c55e", // green-500
        iconColor: "#22c55e",
        icon: "car-outline",
      },
      transito_usa: {
        labelKey: "EnTransitoUSA",
        color: "#86efac", // green-300
        iconColor: "#86efac",
        icon: "airplane-outline",
      },
      entregado: {
        labelKey: "LBLStatusEntregado",
        color: "#a855f7", // purple-500
        iconColor: "#a855f7",
        icon: "checkmark-circle-outline",
      },
    };

    if (!status || !statusMap[status]) {
      // Mostrar status por defecto si no está en el mapa o es undefined
      return (
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Ionicons
            name="help-circle-outline"
            size={18}
            color="#6b7280"
            style={{ marginRight: 4 }}
          />
          <Text style={{ fontWeight: "bold", fontSize: 16, color: "#6b7280" }}>
            {status || t("StatusUnknown") || "Estado desconocido"}
          </Text>
        </View>
      );
    }

    const map = statusMap[status];

    return (
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Ionicons
          name={map.icon}
          size={18}
          color={map.iconColor}
          style={{ marginRight: 6 }}
        />
        <Text style={{ fontWeight: "bold", fontSize: 16, color: map.color }}>
          {t(map.labelKey)}
        </Text>
      </View>
    );
  };

  // Función para convertir timestamp a Date
  const timestampToDate = (timestamp: any): Date | null => {
    if (!timestamp) {
      console.log("⚠️ timestampToDate: timestamp es null o undefined");
      return null;
    }

    try {
      // Si es un objeto de Firestore Timestamp
      if (timestamp.toDate && typeof timestamp.toDate === "function") {
        const date = timestamp.toDate();
        console.log(
          "✅ timestampToDate: Firestore Timestamp convertido:",
          date,
        );
        return date;
      }

      // Si es un objeto con seconds y nanoseconds (Firestore Timestamp serializado)
      if (timestamp.seconds !== undefined) {
        const date = new Date(timestamp.seconds * 1000);
        console.log(
          "✅ timestampToDate: Timestamp con seconds convertido:",
          date,
        );
        return date;
      }

      // Si es un string ISO
      if (typeof timestamp === "string") {
        const date = new Date(timestamp);
        if (!isNaN(date.getTime())) {
          console.log("✅ timestampToDate: String ISO convertido:", date);
          return date;
        }
      }

      // Si es un número (milliseconds)
      if (typeof timestamp === "number") {
        const date = new Date(timestamp);
        if (!isNaN(date.getTime())) {
          console.log("✅ timestampToDate: Número convertido:", date);
          return date;
        }
      }

      console.log(
        "⚠️ timestampToDate: Formato no reconocido:",
        typeof timestamp,
        timestamp,
      );
      return null;
    } catch (e) {
      console.error("❌ Error convirtiendo timestamp:", e, timestamp);
      return null;
    }
  };

  // Función para formatear solo la fecha
  const formatDate = (timestamp: any): string | null => {
    console.log("📅 formatDate llamado con:", timestamp);
    const date = timestampToDate(timestamp);
    if (!date) {
      console.log("⚠️ formatDate: No se pudo convertir a Date");
      return null;
    }

    try {
      const formatted = date.toLocaleDateString("es-MX", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      console.log("✅ formatDate resultado:", formatted);
      return formatted;
    } catch (e) {
      console.error("❌ Error formateando fecha:", e);
      return null;
    }
  };

  // Función para formatear solo la hora
  const formatTime = (timestamp: any): string | null => {
    console.log("🕐 formatTime llamado con:", timestamp);
    const date = timestampToDate(timestamp);
    if (!date) {
      console.log("⚠️ formatTime: No se pudo convertir a Date");
      return null;
    }

    try {
      const formatted = date.toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
      });
      console.log("✅ formatTime resultado:", formatted);
      return formatted;
    } catch (e) {
      console.error("❌ Error formateando hora:", e);
      return null;
    }
  };

  const openModal = (type: "call" | "logout") => {
    setModalType(type);
    setModalVisible(true);
  };

  if (loading) {
    return (
      <View style={tw`flex-1 justify-center items-center bg-gray-100`}>
        <ActivityIndicator size="large" color="#8f0f1e" />
        <Text style={tw`mt-4 text-gray-700`}>{t("LoadingTracking")}</Text>
      </View>
    );
  }

  if (!trackingInfo) {
    return (
      <View style={tw`flex-1 justify-center items-center bg-gray-100`}>
        <Text style={tw`text-red-600 font-semibold`}>
          🚨 {t("NoTrackingFound")}
        </Text>
      </View>
    );
  }

  const toggleLanguage = async () => {
    try {
      const current = i18n.language?.startsWith("es") ? "es" : "en";
      const next = current === "es" ? "en" : "es";

      await i18n.changeLanguage(next);
      await AsyncStorage.setItem("app_language", next);

      Toast.show({
        type: "success",
        text2:
          next === "es"
            ? "Idioma cambiado a Español"
            : "Language switched to English",
      });
    } catch (e) {
      console.error("toggleLanguage error:", e);
      Toast.show({
        type: "error",
        text2: i18n.language?.startsWith("es")
          ? "No se pudo cambiar el idioma."
          : "Could not change language.",
      });
    }
  };

  return (
    <ScrollView
      style={[
        tw`flex-1 bg-gray-100 py-20 px-6`,
        { backgroundColor: "#C9C1B1" },
      ]}
    >
      <View style={tw`relative mb-6`}>
        {/* Logout */}
        <TouchableOpacity
          style={[
            tw`absolute top-0 z-10 right-0 p-3 rounded-full shadow-lg`,
            { backgroundColor: "#942821" },
          ]}
          onPress={() => openModal("logout")}
          accessibilityLabel={t("ConfirmExitQuestion")}
        >
          <Ionicons name="log-out" size={20} color="white" />
        </TouchableOpacity>

        {/* Idioma (si tu botón de idioma va aquí en el futuro) */}
        <TouchableOpacity
          style={[
            tw`absolute top-0 z-10 right-14 p-3 rounded-full shadow-lg`,
            { backgroundColor: "#2B2B2B" },
          ]}
          onPress={toggleLanguage}
          accessibilityLabel={t("Traductor")}
        >
          <Ionicons name="earth" size={20} color="white" />
        </TouchableOpacity>

        <View style={{ gap: 8 }}>
          <Text
            style={[tw`text-3xl ml-4 font-bold`, { color: palette.background }]}
          >
            {trackingInfo?.auth_list_email?.length !== 0
              ? t("HelloName", {
                  name: trackingInfo?.auth_list_email?.[0]?.name ?? "",
                })
              : t("Welcome")}
          </Text>

          <View style={tw`flex-row items-center mb-2`}>
            <Text
              style={[
                tw`ml-2 text-base font-bold flex`,
                { color: palette.background },
              ]}
            >
              📌 {t("NIP")}: {trackingInfo.nip_rastreo}
            </Text>
          </View>
        </View>
      </View>

      <View style={tw`pl-2 mb-4`}>
        <Text
          style={[tw`text-xl font-semibold`, { color: palette.background }]}
        >
          {t("TrackingDetails")}
        </Text>
        <Text style={tw`text-base`}>
          {t("TransferDetailsFor", { name: trackingInfo.nombre_finado })}
        </Text>
      </View>

      <View
        style={[
          tw`rounded-2xl p-4 mb-4 shadow`,
          { backgroundColor: "#eee9df" },
        ]}
      >
        {trackingInfo.mortuary_name && (
          <Text style={tw`mb-1 capitalize font-bold text-base`}>
            {trackingInfo.mortuary_name}
          </Text>
        )}

        {trackingInfo.sucursal?.nombre_sucursal && (
          <Text>
            📍 {t("NombreSucursal")}: {trackingInfo.sucursal.nombre_sucursal}
          </Text>
        )}
        {trackingInfo.sucursal?.direccion_sucursal && (
          <Text>
            📍 {t("Direccion")}: {trackingInfo.sucursal.direccion_sucursal}
          </Text>
        )}

        {trackingInfo.service && (
          <View>
            <Text style={tw`mt-2 font-semibold text-base`}>{t("Service")}</Text>
            <Text style={tw`mt-2 font-light text-base`}>
              🚗 {SERVICE_ID_TO_LABEL_KEY[trackingInfo.service] ? t(SERVICE_ID_TO_LABEL_KEY[trackingInfo.service]) : trackingInfo.service}
            </Text>
          </View>
        )}

        {(trackingInfo.origen || trackingInfo.destino) && (
          <View>
            <Text style={tw`mt-2 font-semibold text-base`}>
              {t("OriginDashDestination")}
            </Text>
            <Text style={tw`mt-2 font-light text-base`}>
              📍 {trackingInfo.origen || "N/A"} -{" "}
              {trackingInfo.destino || "N/A"}
            </Text>
          </View>
        )}

        {(trackingInfo.timestamp ||
          trackingInfo.fecha ||
          trackingInfo.arrivalDate) && (
          <View>
            <Text style={tw`mt-2 font-semibold text-base`}>
              {t("EstimatedArrivalDate")}
            </Text>

            {/* Prioridad: timestamp > fecha > arrivalDate */}
            {trackingInfo.timestamp ? (
              <View style={tw`mt-2`}>
                {(() => {
                  const dateStr = formatDate(trackingInfo.timestamp);
                  const timeStr = formatTime(trackingInfo.timestamp);
                  console.log(
                    "📋 Renderizando timestamp - Fecha:",
                    dateStr,
                    "Hora:",
                    timeStr,
                  );

                  // Solo renderizar si hay al menos fecha o hora
                  if (!dateStr && !timeStr) return null;

                  return (
                    <>
                      {dateStr && (
                        <Text style={tw`font-light text-base`}>
                          📅 {dateStr}
                        </Text>
                      )}
                      {timeStr && (
                        <Text style={tw`font-light text-base mt-1`}>
                          🕐 {timeStr}
                        </Text>
                      )}
                    </>
                  );
                })()}
              </View>
            ) : trackingInfo.fecha ? (
              <View style={tw`mt-2`}>
                {(() => {
                  const dateStr = formatDate(trackingInfo.fecha);
                  const timeStr = formatTime(trackingInfo.fecha);
                  console.log(
                    "📋 Renderizando fecha - Fecha:",
                    dateStr,
                    "Hora:",
                    timeStr,
                  );

                  // Si no se puede formatear, mostrar el valor original si existe
                  if (!dateStr && !timeStr) {
                    return trackingInfo.fecha ? (
                      <Text style={tw`font-light text-base`}>
                        📅 {trackingInfo.fecha}
                      </Text>
                    ) : null;
                  }

                  return (
                    <>
                      {dateStr && (
                        <Text style={tw`font-light text-base`}>
                          📅 {dateStr}
                        </Text>
                      )}
                      {timeStr && (
                        <Text style={tw`font-light text-base mt-1`}>
                          🕐 {timeStr}
                        </Text>
                      )}
                    </>
                  );
                })()}
              </View>
            ) : trackingInfo.arrivalDate ? (
              <Text style={tw`mt-2 font-light text-base`}>
                📅 {trackingInfo.arrivalDate}
              </Text>
            ) : null}
          </View>
        )}
      </View>

      {/* Estado */}
      <View
        style={[
          tw`rounded-2xl p-4 mb-4 shadow flex-row justify-between items-center`,
          { backgroundColor: "#eee9df" },
        ]}
      >
        <Text style={[tw`text-lg font-bold`, { color: palette.background }]}>
          {t("LBLStatus")}
        </Text>
        {renderStatusLabel(trackingInfo?.status)}
      </View>

      <Text
        style={[
          tw`text-xl font-semibold mb-4 ml-2`,
          { color: palette.background },
        ]}
      >
        {t("Accompaniment")}
      </Text>

      <View
        style={[
          tw`bg-white rounded-2xl p-4 shadow`,
          { backgroundColor: "#eee9df" },
        ]}
      >
        {list.length > 0 ? (
          <FlatList
            data={list}
            keyExtractor={(_, i) => String(i)}
            renderItem={({ item }) => (
              <View style={tw`flex-row items-center mb-2`}>
                <Ionicons
                  name="arrow-forward-circle"
                  size={20}
                  color="#8f0f1e"
                />
                <Text style={tw`ml-2`}>
                  <Text style={tw`font-bold`}>{item.date} </Text>
                  {item.tracking_info}
                </Text>
              </View>
            )}
          />
        ) : (
          <Text>{t("NoTrackingRecordsYet")}</Text>
        )}
      </View>

      {/* Botones */}
      <View style={[tw`flex mt-6 mb-10`]}>
        <TouchableOpacity
          style={[
            tw`flex-row items-center justify-center px-4 py-3 rounded-2xl`,
            { backgroundColor: "#942821" },
          ]}
          onPress={() => openModal("call")}
          accessibilityLabel={t("LlamarACoordinador")}
        >
          <Ionicons name="call" size={20} color="white" />
          <Text style={tw`ml-4 text-white font-semibold text-lg`}>
            {t("LlamarACoordinador")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View
          style={tw`flex-1 bg-black bg-opacity-50 justify-center items-center`}
        >
          <View
            style={[tw`rounded-2xl p-6 w-4/5`, { backgroundColor: "#eee9df" }]}
          >
            <Text style={tw`text-lg font-semibold text-center`}>
              {modalType === "call"
                ? t("CallCoordinatorQuestion")
                : t("ConfirmExitQuestion")}
            </Text>

            <View style={tw`flex-row justify-between mt-4 px-6`}>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                style={[
                  tw`px-4 py-2 rounded-2xl mr-2`,
                  { backgroundColor: "#2B2B2B" },
                ]}
              >
                <Text style={tw`text-white font-bold text-base`}>
                  {t("Cancel")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  if (modalType === "call") {
                    const phoneNumber = "+521XXXXXXXXXX";
                    Linking.openURL(`tel:${phoneNumber}`);
                  } else {
                    router.replace("/login");
                  }
                  setModalVisible(false);
                }}
                style={[
                  tw`px-4 py-2 rounded-2xl`,
                  { backgroundColor: "#942821" },
                ]}
              >
                <Text style={tw`text-white font-bold text-base`}>
                  {modalType === "call" ? t("Call") : t("Yes")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
