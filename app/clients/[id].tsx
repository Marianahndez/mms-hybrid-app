import FloatingHeader from "@/components/FloatingHeader";
import { Colors } from "@/constants/Colors";
import { useColorScheme } from "@/hooks/useColorScheme";
import { db } from "@/services/firebase";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import { ActivityIndicator, Divider, Menu, Text } from "react-native-paper";
import Toast from "react-native-toast-message";
import tw from "tailwind-react-native-classnames";

export default function ClientDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const [client, setClient] = useState<any>(null);
  const [status, setStatus] = useState<"Activa" | "Inactiva">("Inactiva");
  const [saving, setSaving] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);

  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];

  useEffect(() => {
    const loadClient = async () => {
      const ref = doc(db, "users", String(id));
      const snap = await getDoc(ref);

      if (snap.exists()) {
        const data = snap.data();
        setClient({ id, ...data });

        setStatus(data.statusAccount === true ? "Activa" : "Inactiva");
      }
    };

    loadClient();
  }, [id]);

  const saveChanges = async () => {
    try {
      setSaving(true);

      await updateDoc(doc(db, "users", String(id)), {
        statusAccount: status === "Activa",
      });

      Toast.show({
        type: "success",
        // text1: "Cambios guardados",
        text2: "El estatus fue actualizado correctamente.",
      });
    } catch (err) {
      Toast.show({
        type: "error",
        // text1: "Error",
        text2: "No se pudieron guardar los cambios.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (!client) return null;

  return (
    <KeyboardAvoidingView
      style={[tw`flex-1`, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <FloatingHeader
        canGoBack
        onBack={() => router.back()}
        title={t("ServiceDetails")}
      />

      {/* SCROLL CONTENT */}
      <ScrollView
        contentContainerStyle={tw`p-6 pb-40`} // 👈 space so content doesn't hide behind button
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* PROFILE HEADER */}
        <View style={tw`flex-row items-center mb-5 px-4`}>
          <Ionicons
            name="person-circle-outline"
            size={48}
            color={palette.icon}
          />

          <View style={tw`ml-4`}>
            <Text style={[tw`text-xl font-bold`, { color: palette.text }]}>
              {client.mortuary_name || "Sin nombre"}
            </Text>
            <Text style={[tw`text-sm mt-1`, { color: palette.text, opacity: 0.8 }]}>
              {t("DirectorFunerario")}: {client.name || "—"}
            </Text>
            <Text style={[tw`text-sm mt-0.5`, { color: palette.text, opacity: 0.8 }]}>
              {t("Puesto")}: {client.puesto || "—"}
            </Text>

            {/* STATUS BADGE */}
            <View
              style={[
                tw`px-3 py-1 rounded-full mt-2`,
                {
                  alignSelf: "flex-start",
                  backgroundColor:
                    status === "Activa"
                      ? "rgba(16,185,129,0.15)"
                      : "rgba(239,68,68,0.15)",
                },
              ]}
            >
              <Text
                style={[
                  tw`text-xs font-semibold`,
                  { color: status === "Activa" ? "#059669" : "#DC2626" },
                ]}
              >
                {status}
              </Text>
            </View>
          </View>
        </View>

        {/* PHONE */}
        {client.phone && (
          <TouchableOpacity
            onPress={() => Linking.openURL(`tel:${client.phone}`)}
            style={[
              tw`flex-row items-center justify-center py-3 rounded-2xl mb-3`,
              { backgroundColor: palette.tint },
            ]}
          >
            <Feather name="phone" size={20} color="#fff" />
            <Text style={[tw`ml-3 text-lg font-bold`, { color: "#fff" }]}>
              {client.phone}
            </Text>
          </TouchableOpacity>
        )}

        {/* EMAIL */}
        {client.email && (
          <View
            style={[
              tw`flex-row items-center py-3 px-4 rounded-2xl mb-6`,
              {
                backgroundColor: palette.background,
                borderWidth: 1,
                borderColor: palette.border,
              },
            ]}
          >
            <Feather name="mail" size={20} color={palette.icon} />
            <Text
              style={[tw`flex-1 ml-3 text-base lowercase`, { color: palette.text }]}
              numberOfLines={1}
            >
              {client.email}
            </Text>
            <TouchableOpacity
              onPress={async () => {
                try {
                  const Clipboard = await import("expo-clipboard").catch(() => null);
                  if (Clipboard) {
                    await Clipboard.setStringAsync(client.email);
                  } else {
                    throw new Error("expo-clipboard not installed");
                  }
                  Toast.show({
                    type: "success",
                    text2: t("EmailCopied"),
                  });
                } catch {
                  Toast.show({
                    type: "error",
                    text2: t("ToastSaveError"),
                  });
                }
              }}
              style={tw`p-2`}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="copy-outline" size={22} color={palette.icon} />
            </TouchableOpacity>
          </View>
        )}

        {/* ESTATUS */}
        <Text style={[tw`mb-2 text-xl font-semibold`, { color: palette.text }]}>
          Estatus actual
        </Text>

        <View
          style={[
            tw`rounded-lg mb-6`,
            {
              borderWidth: 1,
              borderColor: palette.border,
              backgroundColor: palette.background,
            },
          ]}
        >
          <Menu
            visible={menuVisible}
            onDismiss={() => setMenuVisible(false)}
            anchor={
              <TouchableOpacity
                onPress={() => setMenuVisible(true)}
                style={tw`px-4 py-3 flex-row justify-between items-center`}
              >
                <Text style={{ color: palette.text }}>
                  {status === "Activa" ? "Activo" : "Inactivo"}
                </Text>

                <Feather name="chevron-down" size={20} color={palette.text} />
              </TouchableOpacity>
            }
          >
            <Menu.Item
              onPress={() => {
                setStatus("Activa");
                setMenuVisible(false);
              }}
              title="Activo"
            />

            <Divider />

            <Menu.Item
              onPress={() => {
                setStatus("Inactiva");
                setMenuVisible(false);
              }}
              title="Inactivo"
            />
          </Menu>
        </View>

        {/* SUCURSALES */}
        <Text style={[tw`text-xl font-semibold mb-3`, { color: palette.text }]}>
          Sucursales
        </Text>

        {client.sucursales?.length > 0 ? (
          client.sucursales.map((s: any, i: number) => (
            <View
              key={i}
              style={[
                tw`mb-3 p-4 rounded-xl`,
                {
                  backgroundColor: palette.bgCard,
                  borderWidth: 1,
                  borderColor: palette.border,
                },
              ]}
            >
              {/* Nombre */}
              <Text
                style={[
                  tw`text-lg font-semibold mb-4`,
                  { color: palette.text },
                ]}
              >
                {s.name || "Sucursal sin nombre"}
              </Text>

              {/* Dirección */}
              {(s.address || s.address2 || s.city || s.country) && (
                <Text
                  style={[
                    tw`text-base`,
                    { color: palette.text, marginBottom: 4 },
                  ]}
                >
                  {s.address}
                  {s.address2 ? `, ${s.address2}` : ""}
                  {s.city ? `, ${s.city}` : ""}
                  {s.country ? `, ${s.country}` : ""}
                </Text>
              )}

              {/* Código postal */}
              {s.postal_code ? (
                <Text
                  style={[
                    tw`text-base`,
                    { color: palette.text, marginBottom: 4 },
                  ]}
                >
                  CP: {s.postal_code}
                </Text>
              ) : null}

              {/* Teléfono con botón de llamada */}
              {s.phone ? (
                <View style={tw`mt-3`}>
                  <Text style={[tw`text-base mb-2`, { color: palette.text }]}>
                    📞 {s.phone}
                  </Text>
                  <TouchableOpacity
                    onPress={() => Linking.openURL(`tel:${s.phone}`)}
                    style={[
                      tw`flex-row items-center justify-center py-2 px-4 rounded-lg`,
                      { backgroundColor: palette.tint },
                    ]}
                  >
                    <Feather name="phone" size={18} color="#fff" />
                    <Text style={[tw`ml-2 font-semibold`, { color: "#fff" }]}>
                      {t("Call")}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <Text style={[tw`text-base mt-2`, { color: palette.text }]}>
                  📞 Sin teléfono
                </Text>
              )}
            </View>
          ))
        ) : (
          <Text style={{ color: palette.text }}>
            No hay sucursales registradas
          </Text>
        )}
      </ScrollView>

      {/* STICKY SAVE BUTTON */}
      <View
        style={[
          tw`absolute`,
          {
            bottom: 50,
            left: 30,
            right: 30,
          },
        ]}
      >
        <TouchableOpacity
          disabled={saving}
          onPress={saveChanges}
          style={[
            tw`py-3 rounded-xl`,
            {
              backgroundColor: saving ? "#a1a1a1" : "#942821",
              alignItems: "center",
            },
          ]}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={tw`text-white font-semibold text-base`}>
              Guardar cambios
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
