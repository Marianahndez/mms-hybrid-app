// hooks/useNotifications.ts
import { useEffect, useRef } from "react";
import { useUser } from "@/context/UserContext";
import {
  registerForPushNotificationsAsync,
  savePushTokenToFirestore,
} from "@/services/notifications";
import * as Notifications from "expo-notifications";

/**
 * Hook para manejar notificaciones push
 * Registra el token push cuando el usuario inicia sesión
 */
export function useNotifications() {
  const { userData } = useUser();
  const notificationListener = useRef<Notifications.Subscription | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);

  useEffect(() => {
    // Registrar token push cuando el usuario inicia sesión
    const registerToken = async () => {
      if (userData?.id) {
        try {
          const token = await registerForPushNotificationsAsync();
          if (token) {
            await savePushTokenToFirestore(userData.id, token);
          }
        } catch (error) {
          // No bloquear el flujo si falla el registro de push token
          console.warn("⚠️ Error registrando push token (continuando):", error);
        }
      }
    };

    registerToken();

    // Configurar listeners de notificaciones
    notificationListener.current =
      Notifications.addNotificationReceivedListener((notification) => {
        console.log("📬 Notificación recibida:", notification);
      });

    responseListener.current =
      Notifications.addNotificationResponseReceivedListener((response) => {
        console.log("👆 Notificación clickeada:", response);
        // La navegación se manejará en _layout.tsx
      });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, [userData?.id]);
}
