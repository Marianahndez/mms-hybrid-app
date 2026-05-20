// components/TestPush.tsx
import React, { useCallback, useState } from "react";
import { View, Platform, Alert } from "react-native";
import { Button, Text } from "react-native-paper";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import tw from "tailwind-react-native-classnames";

// ⚠️ Usa el mismo projectId que pusiste en app.json (extra.eas.projectId)
const PROJECT_ID = process.env.EXPO_PUBLIC_PROJECT_ID;

export default function TestPush() {
  const [expoToken, setExpoToken] = useState<string | null>(null);

  const askPermsAndGetToken = useCallback(async () => {
    // 1) Permisos
    const { status: existingStatus, canAskAgain } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted" && canAskAgain) {
      const { status } = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      });
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      Alert.alert(
        "Notificaciones desactivadas",
        "Ve a Ajustes > Notificaciones y actívalas para esta app."
      );
      return null;
    }

    // 2) Token (solo dispositivo físico)
    if (!Device.isDevice) {
      Alert.alert("Aviso", "El token push no está disponible en simulador.");
      return null;
    }

    const token = await Notifications.getExpoPushTokenAsync({
      projectId: PROJECT_ID, // <-- importante para Expo Go
    });

    setExpoToken(token.data);
    Alert.alert("Token listo", token.data);
    console.log("Expo push token:", token.data);
    return token.data;
  }, []);

  const sendLocal = useCallback(async () => {
    // Notificación local (no requiere internet)
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Notificación local",
        body: "Reciviendo push notifications!",
      },
      trigger: null, // inmediata
    });
  }, []);

  return (
    <View style={{ gap: 10, padding: 16 }}>
      <Button
        mode="outlined"
        style={{
          paddingVertical: 8,
          borderBottomWidth: 2,
          borderColor: "#c1d1b1",
        }}
        textColor="#fff"
        onPress={sendLocal}
      >
        Enviar notificación local
      </Button>

      {expoToken ? (
        <Text selectable style={{ marginTop: 8 }}>
          Token: {expoToken}
        </Text>
      ) : null}
    </View>
  );
}
