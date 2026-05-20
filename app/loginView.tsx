import FloatingHeader from "@/components/FloatingHeader";
import { Colors } from "@/constants/Colors";
import { useUser } from "@/context/UserContext";
import { db } from "@/services/firebase";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, getDocs, query, where } from "firebase/firestore";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import Toast from "react-native-toast-message";
import tw from "tailwind-react-native-classnames";

export default function LoginView() {
  const { t } = useTranslation();
  const router = useRouter();
  const { login, refreshUserData, userData, logout } = useUser(); // ✅ usamos contexto
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const contentMaxWidth = isTabletLike ? (isLandscape ? 640 : 560) : undefined;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nipValue, setNIPValue] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [nip, setNIP] = useState(false);
  const [requiresPassword, setRequiresPassword] = useState(false);

  const isActiveAccount = (value: unknown) => {
    if (value === true) return true;
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      return normalized === "true" || normalized === "activa" || normalized === "activo";
    }
    if (typeof value === "number") return value === 1;
    return false;
  };

  const handleContinue = async () => {
    try {
      if (!email.trim()) {
        Toast.show({
          type: "info",
          text2: t("ToastEnterEmailOrPhone"),
        });
        return;
      }

      const isPhone = /^\d+$/.test(email.trim());
      const isEmail = email.includes("@");
      const emailKey = email.trim().toLowerCase();

      // 👉 PRIMERO verificamos si el correo existe en "users"
      if (isEmail) {
        const qUser = query(
          collection(db, "users"),
          where("email", "==", emailKey)
        );
        const querySnapshot = await getDocs(qUser);

        if (!querySnapshot.empty) {
          // → ES Admin o Cliente
          const userDoc = querySnapshot.docs[0].data();

          // Paso 1: pedir contraseña si no se ha ingresado aún
          if (!requiresPassword) {
            setRequiresPassword(true);
            setNIP(false);
            return;
          }

          // Paso 2: Validar contraseña
          if (!password.trim()) {
            Toast.show({ type: "info", text2: t("ToastEnterPassword") });
            return;
          }

          try {
            // ✅ Validar statusAccount ANTES de autenticar, usando el documento que acabamos de leer (evita stale closure del contexto)
            const statusAccount = userDoc?.statusAccount;
            if (!isActiveAccount(statusAccount)) {
              Toast.show({
                type: "error",
                text2: t("ToastAccountNotActive") || "Tu cuenta aún no está activa. Por favor, contacta al coordinador.",
              });
              return;
            }

            // ✅ Autenticar con Firebase Auth
            await login(emailKey, password.trim());
            await refreshUserData();

            // ✅ Redirigir según el rol del documento que ya tenemos
            const role = userDoc?.role;
            if (role === "Admin" || role === "Cliente") {
              router.replace("/(tabs)");
            } else {
              router.replace("/login");
            }
          } catch (err: any) {
            console.error("Auth error:", err);
            // Mostrar mensaje de error más específico
            let errorMessage = t("ToastWrongPasswordOrUser");
            if (err?.message === "AccountNotActive") {
              errorMessage =
                t("ToastAccountNotActive") ||
                "Tu cuenta aún no está activa. Por favor, contacta al coordinador.";
            } else if (
              err?.code === "auth/user-not-found" ||
              err?.code === "auth/wrong-password" ||
              err?.code === "auth/invalid-credential"
            ) {
              errorMessage = t("ToastWrongPasswordOrUser");
            } else if (err?.message?.includes("No user document found")) {
              errorMessage = "Usuario no encontrado en el sistema.";
            } else {
              errorMessage = err?.message || t("ToastWrongPasswordOrUser");
            }
            Toast.show({
              type: "error",
              text2: errorMessage,
            });
          }
          return;
        }
      }

      // 👉 Si NO existe en users → puede ser FAMILIAR (correo autorizado o teléfono)
      if (isPhone || isEmail) {
        if (!nip) {
          setNIP(true);
          setRequiresPassword(false);
          return;
        }

        if (!nipValue.trim()) {
          Toast.show({
            type: "info",
            text2: t("ToastEnterValidNIP"),
          });
          return;
        }

        // Buscar servicio con NIP
        const q = query(
          collection(db, "services"),
          where("nip_rastreo", "==", nipValue.trim())
        );
        const snap = await getDocs(q);

        if (snap.empty) {
          Toast.show({
            type: "error",
            text2: t("ToastNipNotFound"),
          });
          return;
        }

        let valid = false;
        let serviceDoc: any = null;
        let serviceId: string = "";
        let isEmailMatch = false;
        let isPhoneMatch = false;

        snap.forEach((docSnap) => {
          const data: any = docSnap.data();
          const emailMatch = data.auth_list_email &&
            Array.isArray(data.auth_list_email) &&
            data.auth_list_email.some(
              (u: any) => (typeof u === "string" ? u : u.email || "").toLowerCase() === emailKey
            );
          const phoneMatch = data.auth_list_phone &&
            Array.isArray(data.auth_list_phone) &&
            data.auth_list_phone.some(
              (u: any) => (typeof u === "string" ? u : u.phone) === email.trim()
            );

          if (emailMatch || phoneMatch) {
            valid = true;
            serviceDoc = data;
            serviceId = docSnap.id;
            isEmailMatch = emailMatch;
            isPhoneMatch = phoneMatch;
          }
        });

        if (!valid) {
          Toast.show({
            type: "error",
            text2: t("ToastNotAuthorizedForNIP"),
          });
          return;
        }

        // Obtener token push del dispositivo y guardarlo en la lista de autorizados
        try {
          const { registerForPushNotificationsAsync } = await import("@/services/notifications");
          const pushToken = await registerForPushNotificationsAsync();
          
          if (pushToken && serviceDoc && serviceId) {
            const { doc: docRef, updateDoc } = await import("firebase/firestore");
            const { db } = await import("@/services/firebase");
            
            const serviceRef = docRef(db, "services", serviceId);
            
            if (isEmailMatch) {
              // Actualizar token push en auth_list_email
              const updatedEmails = (serviceDoc.auth_list_email || []).map((item: any) => {
                const itemEmail = typeof item === "string" ? item : (item.email || "").toLowerCase();
                if (itemEmail === emailKey) {
                  return {
                    ...(typeof item === "object" ? item : { email: item }),
                    pushToken: pushToken,
                  };
                }
                return item;
              });
              
              await updateDoc(serviceRef, { auth_list_email: updatedEmails });
              console.log("✅ Token push guardado para familiar autorizado (email)");
            } else if (isPhoneMatch) {
              // Actualizar token push en auth_list_phone
              const updatedPhones = (serviceDoc.auth_list_phone || []).map((item: any) => {
                const itemPhone = typeof item === "string" ? item : item.phone;
                if (itemPhone === email.trim()) {
                  return {
                    ...(typeof item === "object" ? item : { phone: item }),
                    pushToken: pushToken,
                  };
                }
                return item;
              });
              
              await updateDoc(serviceRef, { auth_list_phone: updatedPhones });
              console.log("✅ Token push guardado para familiar autorizado (teléfono)");
            }
          }
        } catch (error) {
          console.warn("⚠️ No se pudo guardar token push (continuando):", error);
        }

        // ✅ Flujo familiar
        router.push({
          pathname: "/familia/[nip]",
          params: { nip: nipValue.trim() },
        });
      }
    } catch (err) {
      console.error(err);
      Toast.show({
        type: "error",
        text2: t("ToastValidateUserError"),
      });
    }
  };

  return (
    <KeyboardAvoidingView
      style={[
        tw`flex-1`,
        {
          backgroundColor: scheme === "dark" ? "#2B2B2B" : "#E5E7EB",
          width: "100%",
          maxWidth: contentMaxWidth,
          alignSelf: "center",
          paddingHorizontal: isTabletLike ? 28 : 24,
        },
      ]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Header arriba */}
      <FloatingHeader
        canGoBack
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace("/login");
          }
        }}
        title={t("LoginHeader")}
        horizontalPadding={1}
        backButtonPaddingLeft={0}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: isLandscape ? 12 : 24,
          paddingBottom: 28,
          justifyContent: "space-between",
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text
            style={[
              tw`text-xl font-semibold text-2xl uppercase mb-2`,
              { color: palette.text },
            ]}
          >
            {t("WelcomeExclaim")}
          </Text>
          <Text style={[tw`font-light mb-10`, { color: palette.text }]}>
            {t("LoginInstruction")}
          </Text>

          {/* Input Email / Teléfono */}
          <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
            {t("EmailOrPhone")}
          </Text>
          <TextInput
            placeholder={t("EmailOrPhonePH")}
            value={email}
            onChangeText={setEmail}
            style={[
              tw`border border-gray-300 rounded-lg px-4 py-3 mb-6 w-full`,
              { color: palette.text },
            ]}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholderTextColor={scheme === "dark" ? "#aaa" : "#555"}
          />

          {nip && (
            <>
              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("NIP")}
              </Text>
              <TextInput
                placeholder={t("NIPPlaceholder")}
                value={nipValue}
                onChangeText={setNIPValue}
                style={[
                  tw`border border-gray-300 rounded-lg px-4 py-3 mb-6 w-full`,
                  { color: palette.text },
                ]}
                autoCapitalize="none"
                placeholderTextColor={scheme === "dark" ? "#aaa" : "#555"}
              />
            </>
          )}

          {requiresPassword && (
            <>
              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Password")}
              </Text>
              <View
                style={tw`flex-row items-center border border-gray-300 rounded-lg mb-6 w-full`}
              >
                <TextInput
                  placeholder={t("PasswordPH")}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  style={[tw`flex-1 px-4 py-3`, { color: palette.text }]}
                  placeholderTextColor={scheme === "dark" ? "#aaa" : "#555"}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={tw`px-3 py-2`}
                >
                  <Feather
                    name={showPassword ? "eye" : "eye-off"}
                    size={20}
                    color={scheme === "dark" ? "#ccc" : "#444"}
                  />
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>

        <TouchableOpacity
          onPress={handleContinue}
          style={[
            tw`rounded-2xl py-3 w-full mt-6`,
            { backgroundColor: scheme === "dark" ? "#942821" : palette.tint },
          ]}
        >
          <Text style={tw`text-white text-center font-semibold text-base`}>
            {t("Continue")}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
