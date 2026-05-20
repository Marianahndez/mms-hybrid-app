// services/notifications.ts
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { db } from "./firebase";

// Obtener el projectId de EAS desde la configuración de Expo
const PROJECT_ID = Constants.expoConfig?.extra?.eas?.projectId || "ce7fdf2d-0d45-4349-87eb-b024d514c995";

export interface NotificationData {
  type: "new_service" | "service_updated" | "tracking_added";
  serviceId?: string;
  nip?: string;
  role?: string;
}

/**
 * Solicita permisos de notificaciones y obtiene el token push
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  // Verificar si es un dispositivo físico
  if (!Device.isDevice) {
    console.log("⚠️ Push notifications no disponibles en simulador");
    return null;
  }

  // Verificar permisos existentes
  const { status: existingStatus, canAskAgain } =
    await Notifications.getPermissionsAsync();
  
  let finalStatus = existingStatus;

  // Solicitar permisos si no están otorgados
  if (existingStatus !== "granted" && canAskAgain) {
    const { status } = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowAnnouncements: false,
      },
    });
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.log("❌ Permisos de notificaciones no otorgados");
    return null;
  }

  try {
    // Validar que PROJECT_ID existe y es válido
    if (!PROJECT_ID) {
      console.warn("⚠️ PROJECT_ID no configurado, saltando registro de push token");
      return null;
    }

    // Obtener token push
    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: PROJECT_ID,
    });

    console.log("✅ Token push obtenido:", tokenData.data);
    return tokenData.data;
  } catch (error: any) {
    // No bloquear el flujo si falla el registro de push token
    console.warn("⚠️ Error obteniendo token push (continuando sin token):", error?.message || error);
    return null;
  }
}

/**
 * Guarda el token push del usuario en Firestore
 */
export async function savePushTokenToFirestore(
  userId: string,
  token: string
): Promise<void> {
  try {
    const userRef = doc(db, "users", userId);
    await setDoc(
      userRef,
      { pushToken: token, pushTokenUpdatedAt: new Date().toISOString() },
      { merge: true }
    );
    console.log("✅ Token push guardado en Firestore para usuario:", userId);
  } catch (error) {
    console.error("❌ Error guardando token push:", error);
  }
}

/**
 * Envía una notificación local y la guarda en el historial
 */
export async function sendLocalNotification(
  title: string,
  body: string,
  data?: NotificationData,
  userId?: string
): Promise<void> {
  try {
    // Enviar notificación local
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: data || {},
        sound: true,
      },
      trigger: null, // Inmediata
    });
    console.log("✅ Notificación local enviada:", title);

    // Guardar en historial si se proporciona userId (sin bloquear si falla)
    if (userId && data) {
      try {
        const { saveNotificationToHistory } = await import("./notificationHistory");
        await saveNotificationToHistory(userId, title, body, data);
      } catch (historyError) {
        // Error al guardar en historial no debe romper el flujo
        console.warn("⚠️ No se pudo guardar en historial (continuando):", historyError);
      }
    }
  } catch (error) {
    console.error("❌ Error enviando notificación local:", error);
  }
}

/**
 * Obtiene el token push del usuario desde Firestore
 */
export async function getPushTokenFromFirestore(
  userId: string
): Promise<string | null> {
  try {
    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      const data = userSnap.data();
      return data.pushToken || null;
    }
    return null;
  } catch (error) {
    console.error("❌ Error obteniendo token push desde Firestore:", error);
    return null;
  }
}
