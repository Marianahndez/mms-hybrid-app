import FloatingHeader from "@/components/FloatingHeader";
import { Colors } from "@/constants/Colors";
import { useUser } from "@/context/UserContext";
import {
  CITY_DATA,
  City,
  getCitySubdivisionLabel,
  getCitySubdivisions,
} from "@/services/cities";
import { db } from "@/services/firebase";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useRouter } from "expo-router";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import React, { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import { List, Modal, Portal } from "react-native-paper";
import Toast from "react-native-toast-message";
import tw from "tailwind-react-native-classnames";

type Country = "mx" | "usa";

export default function AddServiceScreen() {
  const { t } = useTranslation();
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const { userData } = useUser();
  const { width, height } = useWindowDimensions();
  const { handleSubmit, reset } = useForm();
  const [loading, setLoading] = useState(false);
  const [serviceModal, setServiceModal] = useState(false);
  const [selectedService, setSelectedService] = useState("");
  const [date, setDate] = useState<Date>(() => new Date());
  const [showAndroidDatePicker, setShowAndroidDatePicker] = useState(false);

  // Origen/Destino + país
  const [originVisible, setOriginVisible] = useState(false);
  const [destVisible, setDestVisible] = useState(false);
  const [origin, setOrigin] = useState<City | null>(null);
  const [dest, setDest] = useState<City | null>(null);
  const [originCountry, setOriginCountry] = useState<Country>("mx");
  const [destCountry, setDestCountry] = useState<Country>("mx");
  const [originSearch, setOriginSearch] = useState("");
  const [destSearch, setDestSearch] = useState("");

  const router = useRouter();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const formMaxWidth = isTabletLike ? (isLandscape ? 760 : 680) : undefined;
  const horizontalPadding = isTabletLike ? 24 : 16;
  const sheetMarginHorizontal = isTabletLike ? Math.max(24, Math.round(width * 0.12)) : 16;
  const sheetMaxHeight = Math.max(320, Math.floor(height * (isLandscape ? 0.8 : 0.85)));

  const SERVICE_OPTIONS = [
    { id: "t-translado", label: t("serviceOptions.traslado") },
    { id: "t-tramites", label: t("serviceOptions.tramites") },
    { id: "e-punta", label: t("serviceOptions.entregaEnPunto") },
    { id: "e-ruta", label: t("serviceOptions.enRuta") },
  ];

  const generateNIP = (servID: number) => {
    const d2 = new Date();
    const year = String(d2.getFullYear()).substring(2);
    const month = String(d2.getMonth() + 1).padStart(2, "0");
    const day = String(d2.getDate()).padStart(2, "0");
    const fullDate = [year, month, day].join("");
    return `${fullDate}-${servID}-${Math.floor(Math.random() * 1000)}`;
  };

  const formatDate = (date: Date) => {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const onSubmit = async () => {
    if (loading) return;

    if (!selectedService || !origin || !dest || !date) {
      Toast.show({
        type: "info",
        text2: "Completa todos los campos antes de continuar.",
      });
      return;
    }

    try {
      setLoading(true);

      let servID = 0;
      switch (selectedService) {
        case "t-translado":
          servID = 1;
          break;
        case "t-tramites":
          servID = 2;
          break;
        case "e-punta":
          servID = 3;
          break;
        case "e-ruta":
          servID = 4;
          break;
      }

      const NIPCreated = generateNIP(servID);

      // ✅ Obtener mortuary_name del contexto del usuario
      const mortuaryName = userData?.mortuary_name || null;
      console.log("📋 Mortuary name del usuario:", mortuaryName);
      console.log("📋 UserData completo:", userData);

      // ✅ Guardamos solo los datos del formulario, sin valores por defecto
      const newService: any = {
        service: selectedService,
        origen: origin?.name || "",
        destino: dest?.name || "",
        origen_key: origin?.id || "",
        origen_country: originCountry,
        destino_key: dest?.id || "",
        destino_country: destCountry,
        fecha_recoleccion: date.toISOString(),
        status: "pendiente_cotizar",
        nip_rastreo: NIPCreated,
        timestamp: serverTimestamp(),
        rastreo: [],
        auth_list_email: [],
        auth_list_phone: [],
        user_id: userData?.id || null,
        mortuary_name: mortuaryName,
        // Campos de documentos explícitamente vacíos (sin valores por defecto)
        doc_acta_defuncion: "",
        doc_permiso_transito: "",
        doc_visado_consular: "",
        doc_constncia_cpreparado: "",
        doc_finalizado: "",
        // Campos adicionales explícitamente vacíos
        nombre_finado: "",
        titulo_servicio: "",
        cotizacion: "",
        hora_desde: "",
        hora_hasta: "",
        sitio: "",
        sucursal: "",
        direccion_alterna: "",
      };

      // Log para verificar que no hay valores por defecto
      console.log("📋 Creando servicio con datos:", JSON.stringify(newService, null, 2));
      console.log("✅ Verificando que auth_list_phone esté vacío:", newService.auth_list_phone);
      console.log("✅ Verificando que doc_acta_defuncion esté vacío:", newService.doc_acta_defuncion);

      const serviceRef = await addDoc(collection(db, "services"), newService);
      const serviceId = serviceRef.id;

      // Notificar a usuarios según su role
      const { sendLocalNotification } = await import("@/services/notifications");
      const { collection: col, query, where, getDocs } = await import("firebase/firestore");
      
      const notificationPromises = [];
      
      // 1. Notificar a todos los usuarios Admin sobre el nuevo servicio
      const adminQuery = query(
        col(db, "users"),
        where("role", "==", "Admin")
      );
      const adminSnapshot = await getDocs(adminQuery);
      
      for (const adminDoc of adminSnapshot.docs) {
        const adminData = adminDoc.data();
        if (adminData.id) {
          notificationPromises.push(
            sendLocalNotification(
              "Nuevo servicio registrado",
              "Se ha registrado un nuevo servicio en el sistema",
              {
                type: "new_service",
                serviceId,
                role: "Admin",
              },
              adminData.id
            )
          );
        }
      }
      
      // 2. Notificar al cliente propietario del servicio (si existe y no es Admin)
      if (newService.user_id && userData?.role !== "Admin") {
        notificationPromises.push(
          sendLocalNotification(
            "Servicio registrado",
            "Tu servicio ha sido registrado exitosamente",
            {
              type: "new_service",
              serviceId,
              role: "Cliente",
            },
            newService.user_id
          )
        );
      }
      
      // Ejecutar todas las notificaciones en paralelo pero esperar a que terminen
      await Promise.all(notificationPromises);

      Toast.show({
        type: "success",
        text2: `✅ Servicio agregado con NIP: ${NIPCreated}`,
      });

      reset();
      setSelectedService("");
      setDate(new Date());
      setOrigin(null);
      setDest(null);
      setOriginCountry("mx");
      setDestCountry("mx");
      router.back();
    } catch (e) {
      console.error("Error agregando servicio:", e);
      Toast.show({
        type: "error",
        text2: "🚨 Ocurrió un error al guardar el servicio.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (selectedDate) {
      setDate(selectedDate);
    }

    // En Android cerramos el picker después de seleccionar/cancelar.
    if (Platform.OS === "android" && event?.type) {
      setShowAndroidDatePicker(false);
    }
  };

  const modalContainerStyle = {
    backgroundColor: "#111827",
    marginHorizontal: sheetMarginHorizontal,
    marginBottom: 16,
    borderRadius: 20,
    marginTop: "auto" as const,
    height: sheetMaxHeight,
    overflow: "hidden" as const,
  };

  const modalOptionsStyle = {
    backgroundColor: "#111827",
    marginHorizontal: sheetMarginHorizontal,
    marginBottom: 16,
    borderRadius: 20,
    marginTop: "auto" as const,
    height: sheetMaxHeight,
    overflow: "hidden" as const,
  };

  // Radios reutilizables (MX/USA)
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
              borderColor: isMX ? "#fff" : "#9ca3af",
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
                  backgroundColor: "#fff",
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
              borderColor: !isMX ? "#fff" : "#9ca3af",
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
                  backgroundColor: "#fff",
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

  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const getCitySearchText = (country: Country, city: City) =>
    `${city.name} ${getCitySubdivisions(country, city.id).join(" ")}`;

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
    <>
      <ScrollView
        style={[
          tw`flex-1`,
          {
            backgroundColor: palette.background,
            width: "100%",
            alignSelf: "center",
            maxWidth: formMaxWidth,
            paddingHorizontal: horizontalPadding,
          },
        ]}
        contentContainerStyle={{ paddingBottom: 10 }}
      >
        <FloatingHeader
          canGoBack
          onBack={() => router.back()}
          title={t("headers.addService")}
        />

        <Text style={[tw`text-2xl font-bold my-6`, { color: palette.text }]}>
          {t("form.serviceData")}
        </Text>

        {/* Servicio */}
        <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
          {t("form.service")}
        </Text>
        <TouchableOpacity
          onPress={() => setServiceModal(true)}
          style={[
            tw`rounded-xl px-4 py-4 mb-6 flex-row justify-between items-center`,
            { backgroundColor: "#fff" },
          ]}
        >
          <Text
            style={{
              color: selectedService ? "#000" : "#999",
              fontSize: 16,
            }}
          >
            {selectedService
              ? SERVICE_OPTIONS.find((s) => s.id === selectedService)?.label
              : t("placeholders.selectService")}
          </Text>
          <Ionicons name="chevron-down-outline" size={20} color="#333" />
        </TouchableOpacity>

        {/* Origen - Destino */}
        <View style={[tw`mb-6`, { gap: 10 }]}>
          <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
            {t("form.origin")}
          </Text>

          <TouchableOpacity
            onPress={() => setOriginVisible(true)}
            style={[
              tw`rounded-xl px-4 py-4 mb-6 flex-row justify-between items-center`,
              { backgroundColor: "#fff" },
            ]}
          >
            <Text
              style={{
                color: origin ? "#000" : "#999",
                fontSize: 16,
              }}
            >
              {origin?.name ?? t("placeholders.selectOrigin")}
            </Text>
            <Ionicons name="location-outline" size={20} color="#333" />
          </TouchableOpacity>

          <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
            {t("form.destination")}
          </Text>

          <TouchableOpacity
            onPress={() => setDestVisible(true)}
            style={[
              tw`rounded-xl px-4 py-4 mb-3 flex-row justify-between items-center`,
              { backgroundColor: "#fff" },
            ]}
          >
            <Text
              style={{
                color: dest ? "#000" : "#999",
                fontSize: 16,
              }}
            >
              {dest?.name ?? t("placeholders.selectDestination")}
            </Text>
            <Ionicons name="location-outline" size={20} color="#333" />
          </TouchableOpacity>
        </View>

        {/* Fecha */}
        <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
          {t("form.pickupDate")}
        </Text>
        <View style={{ marginBottom: 24 }}>
          <TouchableOpacity
            onPress={() => {
              if (Platform.OS === "ios" && showAndroidDatePicker) {
                setShowAndroidDatePicker(false);
                return;
              }
              setShowAndroidDatePicker(true);
            }}
            style={[
              tw`rounded-xl px-4 py-4 flex-row justify-between items-center`,
              { backgroundColor: "#fff" },
            ]}
          >
            <Text style={{ color: "#000", fontSize: 16 }}>
              {formatDate(date)}
            </Text>
            <Ionicons name="calendar-outline" size={20} color="#333" />
          </TouchableOpacity>

          {showAndroidDatePicker && (
            <DateTimePicker
              value={date}
              mode="date"
              display={Platform.OS === "android" ? "default" : "spinner"}
              onChange={handleDateChange}
            />
          )}
        </View>

        {/* Submit */}
        <TouchableOpacity
          onPress={handleSubmit(onSubmit)}
          style={[
            tw`rounded-2xl py-4 mt-4`,
            { backgroundColor: "#942821", opacity: loading ? 0.6 : 1 },
          ]}
          disabled={loading}
        >
          {loading ? (
            <>
              {t("states.sending")} <ActivityIndicator color="#fff" />
            </>
          ) : (
            <Text
              style={[
                tw`text-white text-center font-semibold`,
                { fontSize: 16, letterSpacing: 0.5 },
              ]}
            >
              {t("actions.quoteNow")}
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* ===== MODALES ===== */}
      <Portal>
        {/* Servicio */}
        <Modal
          visible={serviceModal}
          onDismiss={() => setServiceModal(false)}
          contentContainerStyle={modalOptionsStyle}
        >
          <List.Item
            onPress={() => setServiceModal(false)}
            title={t("modals.selectServiceTitle")}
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
          <ScrollView style={[tw`px-6`, { flex: 1 }]}>
            {SERVICE_OPTIONS.map((opt) => (
              <List.Item
                key={opt.id}
                title={opt.label}
                onPress={() => {
                  setSelectedService(opt.id);
                  setServiceModal(false);
                }}
                titleStyle={{
                  color: selectedService === opt.id ? "#fff" : "#d1d5db",
                  fontWeight: selectedService === opt.id ? "800" : "400",
                }}
                left={() => (
                  <Ionicons
                    name="car-outline"
                    size={20}
                    color={selectedService === opt.id ? "#fff" : "#9ca3af"}
                    style={{ marginRight: 0 }}
                  />
                )}
                right={() =>
                  selectedService === opt.id ? (
                    <Ionicons name="checkmark-outline" size={22} color="#fff" />
                  ) : null
                }
              />
            ))}
          </ScrollView>
        </Modal>

        {/* Origen */}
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

          {/* Radios país ORIGEN */}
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
            <TextInput
              value={originSearch}
              onChangeText={setOriginSearch}
              placeholder={t("Buscar")}
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                backgroundColor: "#1f2937",
                color: "#fff",
                borderWidth: 1,
                borderColor: "#374151",
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 12,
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

        {/* Destino */}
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
            }}
            right={(props) => (
              <List.Icon {...props} icon="close" color="#fff" />
            )}
          />

          {/* Radios país DESTINO */}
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
            <TextInput
              value={destSearch}
              onChangeText={setDestSearch}
              placeholder={t("Buscar")}
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                backgroundColor: "#1f2937",
                color: "#fff",
                borderWidth: 1,
                borderColor: "#374151",
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 12,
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
    </>
  );
}
