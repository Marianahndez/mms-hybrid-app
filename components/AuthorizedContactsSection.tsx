import React, { useMemo, useState, useCallback } from "react";
import {
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Keyboard,
  useColorScheme,
} from "react-native";
import { Text, Button, Portal, Modal } from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import Toast from "react-native-toast-message";
import tw from "tailwind-react-native-classnames";
import { doc, updateDoc, arrayUnion, collection, query, where, getDocs } from "firebase/firestore";
import { db } from "@/services/firebase";

type Props = {
  t: (k: string, opts?: any) => string;
  serviceId: string;
  editData: any;
  onChange: (key: string, value: any) => void;
  sendTemplate: (phone: string) => Promise<void>;
};

export const COUNTRY_CODES = [
  { iso: "MX", name: "Mexico", dial: "+52" },
  { iso: "US", name: "United States", dial: "+1" },
  { iso: "CA", name: "Canada", dial: "+1" },
  { iso: "GT", name: "Guatemala", dial: "+502" },
  { iso: "SV", name: "El Salvador", dial: "+503" },
  { iso: "HN", name: "Honduras", dial: "+504" },
  { iso: "NI", name: "Nicaragua", dial: "+505" },
  { iso: "CR", name: "Costa Rica", dial: "+506" },
  { iso: "PA", name: "Panama", dial: "+507" },
  { iso: "CO", name: "Colombia", dial: "+57" },
  { iso: "VE", name: "Venezuela", dial: "+58" },
  { iso: "PE", name: "Peru", dial: "+51" },
  { iso: "CL", name: "Chile", dial: "+56" },
  { iso: "AR", name: "Argentina", dial: "+54" },
  { iso: "BR", name: "Brazil", dial: "+55" },
  { iso: "ES", name: "Spain", dial: "+34" },
];

export const sanitizePhone = (raw: string) => {
  // Mantiene + al inicio si existe; quita espacios y cualquier cosa que no sea dígito
  const trimmed = raw.trim();
  const keepPlus = trimmed.startsWith("+") ? "+" : "";
  const digits = trimmed.replace(/[^\d]/g, "");
  return keepPlus + digits;
};

export function AuthorizedContactsSection({
  t,
  serviceId,
  editData,
  onChange,
  sendTemplate,
}: Props) {
  const scheme = useColorScheme();
  // canal: whatsapp | email
  const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");

  // estados para alta
  const [authName, setAuthName] = useState("");
  const [authParentesco, setAuthParentesco] = useState("");
  const [emailLocal, setEmailLocal] = useState("");
  const [lada, setLada] = useState("+52");
  const [phoneLocal, setPhoneLocal] = useState("");

  // modal LADA
  const [ladaModal, setLadaModal] = useState(false);
  const [ladaQuery, setLadaQuery] = useState("");

  // flags
  const [savingAuth, setSavingAuth] = useState(false);
  const [sendingTpl, setSendingTpl] = useState(false);

  // listas seguras (soporta arrays vacíos o faltantes)
  const phones: Array<{ name?: string; phone?: string } | string> =
    Array.isArray(editData?.auth_list_phone) ? editData.auth_list_phone : [];
  const emails: Array<{ name?: string; email?: string } | string> =
    Array.isArray(editData?.auth_list_email) ? editData.auth_list_email : [];

  const filteredCodes = useMemo(() => {
    const q = ladaQuery.trim().toLowerCase();
    if (!q) return COUNTRY_CODES;
    return COUNTRY_CODES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        c.dial.includes(q)
    );
  }, [ladaQuery]);

  const fullPhoneSanitized = useMemo(
    () => sanitizePhone(`${lada}${phoneLocal}`),
    [lada, phoneLocal]
  );

  const refDoc = useMemo(
    () => doc(db, "services", String(serviceId)),
    [serviceId]
  );

  const addAuthorized = useCallback(async () => {
    try {
      Keyboard.dismiss();
      if (!authName.trim()) {
        Toast.show({ type: "info", text2: t("AuthorizedNameRequired") });
        return;
      }

      setSavingAuth(true);

      if (channel === "whatsapp") {
        if (!phoneLocal.trim()) {
          Toast.show({ type: "info", text2: t("ToastPhoneRequired") });
          setSavingAuth(false);
          return;
        }
        
        // Los familiares autorizados no tienen cuenta, el token push se guardará cuando accedan
        const entry = {
          name: authName.trim(),
          phone: fullPhoneSanitized,
          ...(authParentesco.trim() && { parentesco: authParentesco.trim() }),
        };

        await updateDoc(refDoc, { auth_list_phone: arrayUnion(entry) });
        onChange("auth_list_phone", [...phones, entry]);
        setPhoneLocal("");
      } else {
        const email = emailLocal.trim();
        const emailOk = /\S+@\S+\.\S+/.test(email);
        if (!emailOk) {
          Toast.show({ type: "info", text2: t("PleaseEnterValidEmail") });
          setSavingAuth(false);
          return;
        }

        // Los familiares autorizados no tienen cuenta, el token push se guardará cuando accedan
        const entry = {
          name: authName.trim(),
          email: email.toLowerCase(),
          ...(authParentesco.trim() && { parentesco: authParentesco.trim() }),
        };

        await updateDoc(refDoc, { auth_list_email: arrayUnion(entry) });
        onChange("auth_list_email", [...emails, entry]);
        setEmailLocal("");
      }

      setAuthName("");
      Toast.show({ type: "success", text2: t("ToastChangesSaved") });
    } catch (e) {
      console.error(e);
      Toast.show({ type: "error", text2: t("ToastSaveError") });
    } finally {
      setSavingAuth(false);
    }
  }, [
    authName,
    authParentesco,
    phoneLocal,
    emailLocal,
    channel,
    fullPhoneSanitized,
    refDoc,
    onChange,
    phones,
    emails,
    t,
  ]);

  const resendWhatsApp = useCallback(
    async (p: string) => {
      try {
        setSendingTpl(true);
        await sendTemplate(sanitizePhone(p));
      } finally {
        setSendingTpl(false);
      }
    },
    [sendTemplate]
  );

  const removeAuthorized = useCallback(
    async (kind: "phone" | "email", idx: number) => {
      try {
        if (kind === "phone") {
          const next = phones.filter((_, i) => i !== idx);
          await updateDoc(refDoc, { auth_list_phone: next });
          onChange("auth_list_phone", next);
        } else {
          const next = emails.filter((_, i) => i !== idx);
          await updateDoc(refDoc, { auth_list_email: next });
          onChange("auth_list_email", next);
        }
        Toast.show({ type: "success", text2: t("ToastChangesSaved") });
      } catch (e) {
        console.error(e);
        Toast.show({ type: "error", text2: t("ToastSaveError") });
      }
    },
    [phones, emails, refDoc, onChange, t]
  );

  return (
    <View>
      {/* Radios de canal */}
      <View style={[tw`flex-row items-center mb-3`]}>
        <TouchableOpacity
          style={tw`flex-row items-center mr-6`}
          onPress={() => setChannel("whatsapp")}
        >
          <Ionicons
            name={
              channel === "whatsapp" ? "radio-button-on" : "radio-button-off"
            }
            size={20}
            color="#942821"
          />
          <Text style={scheme === "dark" ? tw`ml-2 text-gray-300` : tw`ml-2 text-gray-800`}>
            {t("ChannelWhatsApp")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={tw`flex-row items-center`}
          onPress={() => setChannel("email")}
        >
          <Ionicons
            name={channel === "email" ? "radio-button-on" : "radio-button-off"}
            size={20}
            color="#942821"
          />
          <Text style={scheme === "dark" ? tw`ml-2 text-gray-300` : tw`ml-2 text-gray-800`}>
            {t("ChannelEmail")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Nombre */}
      <View
        style={[
          tw`rounded-xl border border-gray-300 bg-white`,
          { overflow: "hidden" },
        ]}
      >
        <View
          style={[
            tw`px-4 py-3`,
            {
              borderBottomWidth: 1,
              borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
            },
          ]}
        >
          <Text style={tw`text-gray-500 text-sm mb-1`}>
            {t("AuthorizedName")}
          </Text>
          <TextInput
            value={authName}
            onChangeText={setAuthName}
            placeholder={t("AuthorizedName")}
            placeholderTextColor="#999"
            style={tw`text-base text-gray-900`}
          />
        </View>

        {/* Parentesco */}
        <View
          style={[
            tw`px-4 py-3`,
            {
              borderBottomWidth: 1,
              borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
            },
          ]}
        >
          <Text style={tw`text-gray-500 text-sm mb-1`}>
            {t("Parentesco")}
          </Text>
          <TextInput
            value={authParentesco}
            onChangeText={setAuthParentesco}
            placeholder={t("Parentesco")}
            placeholderTextColor="#999"
            style={tw`text-base text-gray-900`}
          />
        </View>

        {/* Email o WhatsApp */}
        {channel === "email" ? (
          <View style={tw`px-4 py-3`}>
            <Text style={tw`text-gray-500 text-sm mb-1`}>
              {t("AuthorizedEmail")}
            </Text>
            <TextInput
              value={emailLocal}
              onChangeText={setEmailLocal}
              keyboardType="email-address"
              placeholder="email@example.com"
              placeholderTextColor="#999"
              style={tw`text-base text-gray-900`}
            />
          </View>
        ) : (
          <View style={tw`px-4 py-3`}>
            <Text style={tw`text-gray-500 text-sm mb-1`}>
              {t("AuthorizedPhone")}
            </Text>

            {/* LADA + phone */}
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              {/* Botón LADA */}
              <TouchableOpacity
                onPress={() => setLadaModal(true)}
                activeOpacity={0.8}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: "#d1d5db",
                  backgroundColor: "transparent",
                }}
              >
                <Text style={{ fontWeight: "700", color: "#374151" }}>
                  {lada}
                </Text>
              </TouchableOpacity>

              {/* Número local */}
              <TextInput
                value={phoneLocal}
                onChangeText={setPhoneLocal}
                keyboardType="phone-pad"
                placeholder={t("AuthorizedPhone")}
                placeholderTextColor="#999"
                style={[tw`flex-1 text-base text-gray-900`]}
              />
            </View>
          </View>
        )}
      </View>

      {/* Botones acción */}
      <View style={{ columnGap: 8, marginTop: 12 }}>
        <Button
          mode="contained"
          onPress={addAuthorized}
          loading={savingAuth}
          disabled={savingAuth}
          style={{ borderRadius: 10, backgroundColor: "#942821" }}
          labelStyle={{ fontWeight: "700" }}
          textColor={scheme === "dark" ? "#d1d5db" : "#1f2937"}
        >
          {t("AuthorizedAddBtn")}
        </Button>
      </View>

      {/* Listas */}
      <Text
        style={
          scheme === "dark"
            ? tw`mt-5 mb-2 font-semibold text-gray-300`
            : tw`mt-5 mb-2 font-semibold text-gray-800`
        }
      >
        {t("AuthorizedWhatsAppList")}
      </Text>
      <View
        style={[
          tw`rounded-xl border border-gray-300 overflow-hidden bg-white`,
          { shadowColor: "transparent" },
        ]}
      >
        {phones.length === 0 ? (
          <View style={tw`px-4 py-3`}>
            <Text style={tw`text-gray-500`}>{t("NoAuthorizedYet")}</Text>
          </View>
        ) : (
          phones.map((p, idx) => {
            const name = typeof p === "string" ? "" : (p as any)?.name ?? "";
            const phone = typeof p === "string" ? p : (p as any)?.phone ?? "";
            const parentesco = typeof p !== "string" ? (p as any)?.parentesco ?? "" : "";
            return (
              <View
                key={`phone-${idx}-${phone}`}
                style={[
                  tw`px-4 py-3 flex-row items-center justify-between`,
                  idx !== phones.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                  },
                ]}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[tw`text-gray-900`]}>
                    {name ? `${name}${parentesco ? ` (${parentesco})` : ""} · ` : ""}
                    {phone}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", columnGap: 8 }}>
                  <Button
                    mode="text"
                    textColor="#2E7D5B"
                    onPress={() => resendWhatsApp(phone)}
                    icon="send"
                  >
                    {t("Send")}
                  </Button>
                  <Button
                    mode="text"
                    textColor="#b91c1c"
                    icon="trash-can-outline"
                    onPress={() => removeAuthorized("phone", idx)}
                  >
                    {t("Delete")}
                  </Button>
                </View>
              </View>
            );
          })
        )}
      </View>

      <Text
        style={
          scheme === "dark"
            ? tw`mt-5 mb-2 font-semibold text-gray-300`
            : tw`mt-5 mb-2 font-semibold text-gray-800`
        }
      >
        {t("AuthorizedEmailList")}
      </Text>
      <View
        style={[
          tw`rounded-xl border border-gray-300 overflow-hidden bg-white`,
          { shadowColor: "transparent" },
        ]}
      >
        {emails.length === 0 ? (
          <View style={tw`px-4 py-3`}>
            <Text style={tw`text-gray-500`}>{t("NoAuthorizedYet")}</Text>
          </View>
        ) : (
          emails.map((e, idx) => {
            const name = typeof e === "string" ? "" : (e as any)?.name ?? "";
            const email = typeof e === "string" ? e : (e as any)?.email ?? "";
            const parentesco = typeof e !== "string" ? (e as any)?.parentesco ?? "" : "";
            return (
              <View
                key={`email-${idx}-${email}`}
                style={[
                  tw`px-4 py-3 flex-row items-center justify-between`,
                  idx !== emails.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                  },
                ]}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[tw`text-gray-900`]}>
                    {name ? `${name}${parentesco ? ` (${parentesco})` : ""} · ` : ""}
                    {email}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", columnGap: 8 }}>
                  <Button
                    mode="text"
                    textColor="#b91c1c"
                    icon="trash-can-outline"
                    onPress={() => removeAuthorized("email", idx)}
                  >
                    {t("Delete")}
                  </Button>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Modal LADA */}
      <Portal>
        <Modal
          visible={ladaModal}
          onDismiss={() => setLadaModal(false)}
          contentContainerStyle={{
            backgroundColor: "#1B2632",
            marginHorizontal: 16,
            marginBottom: 16,
            borderRadius: 16,
            marginTop: "auto",
            height: "60%",
          }}
        >
          <View style={{ padding: 14 }}>
            <Text
              style={{
                color: scheme === "dark" ? "#d1d5db" : "#1f2937",
                fontWeight: "700",
                fontSize: 18,
                marginBottom: 10,
              }}
            >
              {t("SelectCountryCode")}
            </Text>

            <ScrollView style={{ marginTop: 8, maxHeight: 420 }}>
              {filteredCodes.map((c) => (
                <TouchableOpacity
                  key={`${c.iso}-${c.dial}`}
                  onPress={() => {
                    setLada(c.dial);
                    setLadaModal(false);
                  }}
                  style={{
                    paddingVertical: 12,
                    paddingHorizontal: 6,
                    borderBottomWidth: 1,
                    borderBottomColor: "rgba(255,255,255,0.06)",
                  }}
                >
                  <Text
                    style={{
                      color: scheme === "dark" ? "#d1d5db" : "#1f2937",
                      fontWeight: "600",
                    }}
                  >
                    {c.dial} · {c.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </Modal>
      </Portal>
    </View>
  );
}
