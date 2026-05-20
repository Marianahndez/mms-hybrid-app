// app/_layout.tsx
import { ServicesProvider } from "@/context/ServicesContext";
import { UserProvider, useUser } from "@/context/UserContext";
import { useNotifications } from "@/hooks/useNotifications";
import i18n from "@/services/i18n";
import type { NotificationData } from "@/services/notifications";
import * as Notifications from "expo-notifications";
import { Stack, useRouter, useSegments } from "expo-router";
import React, { useEffect, useRef } from "react";
import { I18nextProvider } from "react-i18next";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { PaperProvider } from "react-native-paper";
import Toast, { BaseToast, ErrorToast } from "react-native-toast-message";

// ✅ Configuración de Toast
const toastConfig = {
  success: (props: any) => (
    <BaseToast
      {...props}
      style={{ borderLeftColor: "#4ade80", backgroundColor: "#2E7D5B" }}
      contentContainerStyle={{ paddingHorizontal: 15, flexWrap: "wrap" }}
      text2Style={{ fontSize: 14, color: "#fff", flexWrap: "wrap" }}
    />
  ),
  error: (props: any) => (
    <ErrorToast
      {...props}
      style={{ borderLeftColor: "#ef4444", backgroundColor: "#B84A4A" }}
      contentContainerStyle={{ paddingHorizontal: 15, flexWrap: "wrap" }}
      text2NumberOfLines={0}
      text2Style={{ fontSize: 16, color: "#fff", flexWrap: "wrap" }}
    />
  ),
  info: (props: any) => (
    <BaseToast
      {...props}
      style={{ borderLeftColor: "#3b82f6", backgroundColor: "#3E5A78" }}
      contentContainerStyle={{ paddingHorizontal: 15, flexWrap: "wrap" }}
      text2NumberOfLines={0}
      text2Style={{ fontSize: 16, color: "#fff" }}
    />
  ),
};

// Muestra alertas cuando llega una notificación en foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Limita escalado extremo de tipografía para evitar superposición de UI.
const RNText = Text as any;
const RNTextInput = TextInput as any;
RNText.defaultProps = RNText.defaultProps ?? {};
RNText.defaultProps.maxFontSizeMultiplier = 1.2;
RNTextInput.defaultProps = RNTextInput.defaultProps ?? {};
RNTextInput.defaultProps.maxFontSizeMultiplier = 1.2;

// ✅ RootLayoutNav ahora usa UserContext
function RootLayoutNav() {
  const { user, userData, loading } = useUser();
  const router = useRouter();
  const segments = useSegments();
  const notificationResponseListener = useRef<Notifications.Subscription | null>(null);

  // Configurar hook de notificaciones (solo para registro de tokens)
  useNotifications();
  // Los listeners de servicios y tracking están desactivados
  // Las notificaciones solo se envían cuando se crea/actualiza un servicio explícitamente

  // Manejar navegación cuando se hace click en notificaciones
  useEffect(() => {
    // Listener para cuando se hace click en una notificación
    notificationResponseListener.current =
      Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as any;
        const { type, serviceId, nip } = data as NotificationData;

        console.log("👆 Notificación clickeada:", data);

        // Solo navegar si el usuario está autenticado
        if (!userData) {
          console.log("⚠️ Usuario no autenticado, ignorando navegación");
          return;
        }

        // Navegar según el tipo de notificación y el rol
        if (type === "new_service" && userData.role === "Admin") {
          // Admin: llevar a vista de agenda (home) donde se listan servicios de más reciente a más antiguo
          router.push("/(tabs)");
        } else if (type === "service_updated" && userData.role === "Cliente") {
          // Cliente: llevar al detalle del servicio con su id
          if (serviceId) {
            console.log("📍 Navegando al detalle del servicio:", serviceId);
            router.push(`/service/${serviceId}`);
          } else {
            console.warn("⚠️ serviceId no disponible en notificación");
          }
        } else if (type === "tracking_added" && nip) {
          // Familiar autorizado: llevar al detalle del servicio para familia
          router.push(`/familia/${nip}`);
        }
      });

    return () => {
      if (notificationResponseListener.current) {
        notificationResponseListener.current.remove();
      }
    };
  }, [userData, router]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#942821" />
      </View>
    );
  }

  // Sesión persistida: mostrar app si hay user (Firebase Auth).
  // Solo mostrar login cuando user es null (nunca inició sesión o hizo logout).
  const isLoggedIn = user != null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {isLoggedIn ? (
        <>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="addService" />
          <Stack.Screen name="service/[id]" />
          <Stack.Screen name="familia/[nip]" />
          <Stack.Screen name="clients" />
        </>
      ) : (
        <>
          <Stack.Screen name="login" />
          <Stack.Screen name="loginView" />
          <Stack.Screen name="register" />
        </>
      )}
    </Stack>
  );
}

// ✅ RootLayout final
export default function RootLayout() {
  return (
    <I18nextProvider i18n={i18n}>
      <UserProvider>
        <ServicesProvider>
          <PaperProvider>
            <RootLayoutNav />
            <Toast config={toastConfig} />
          </PaperProvider>
        </ServicesProvider>
      </UserProvider>
    </I18nextProvider>
  );
}
