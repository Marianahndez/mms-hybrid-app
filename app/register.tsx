import FloatingHeader from "@/components/FloatingHeader";
import { Colors } from "@/constants/Colors";
import { db } from "@/services/firebase";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  Linking,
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

const COORDINATOR_PHONE = "+521XXXXXXXXXX";

export default function Register() {
  const { t } = useTranslation();
  const router = useRouter();

  const [step, setStep] = useState<number>(1);
  const totalSteps = 4;
  const progress = (step / totalSteps) * 100;

  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");

  const [nombreCompleto, setNombreCompleto] = useState<string>("");
  const [celular, setCelular] = useState<string>("");
  const [puesto, setPuesto] = useState<string>("");
  const [showPassword, setShowPassword] = useState(false);

  const [funeraria, setFuneraria] = useState({
    nombre: "",
    sucursal: "",
    tel: "",
    colonia: "",
    calle: "",
    cp: "",
    city: "",
    country: "",
  });

  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const contentMaxWidth = isTabletLike ? (isLandscape ? 680 : 600) : undefined;

  const emailKey = email.trim().toLowerCase();

  const handleStep1 = async () => {
    if (!emailKey || !password) {
      Toast.show({
        type: "info",
        text2: t("ToastEnterEmailPass"),
      });
      return;
    }
    try {
      const ref = doc(db, "users", emailKey);
      const snap = await getDoc(ref);

      if (snap.exists()) {
        const data: any = snap.data();
        Toast.show({
          type: "error",
          text2: t("ToastEmailAlreadyRegistered"),
        });
        if (data.step) setStep(data.step);
        // Compatibilidad: usar name o nombreCompleto
        if (data.name) setNombreCompleto(data.name);
        else if (data.nombreCompleto) setNombreCompleto(data.nombreCompleto);
        // Compatibilidad: usar phone o celular
        if (data.phone) setCelular(data.phone);
        else if (data.celular) setCelular(data.celular);
        if (data.puesto) setPuesto(data.puesto);
        // Restaurar datos de sucursales si existen
        if (data.sucursales && data.sucursales.length > 0) {
          const sucursal = data.sucursales[0];
          setFuneraria({
            nombre: data.mortuary_name || "",
            sucursal: sucursal.name || "",
            tel: sucursal.phone || "",
            colonia: sucursal.address || "",
            calle: sucursal.address2 || "",
            cp: sucursal.postal_code || "",
            city: sucursal.city || "",
            country: sucursal.country || "",
          });
        } else if (data.funeraria) {
          // Compatibilidad con estructura antigua
          setFuneraria({
            nombre: data.funeraria.nombre || "",
            sucursal: data.funeraria.sucursal || "",
            tel: data.funeraria.tel || "",
            colonia: data.funeraria.colonia || "",
            calle: data.funeraria.calle || "",
            cp: data.funeraria.cp || "",
            city: data.funeraria.city || "",
            country: data.funeraria.country || "",
          });
        }
        return;
      }

      await setDoc(ref, {
        email: emailKey,
        password, // considera hashear en backend/Cloud Function
        role: "Cliente",
        statusAccount: false,
        step: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setStep(2);
    } catch (e) {
      console.error(e);
      Toast.show({
        type: "error",
        text2: t("ToastSaveErrorGeneric"),
      });
    }
  };

  const handleStep2 = async () => {
    if (!nombreCompleto || !celular || !puesto) {
      Toast.show({
        type: "error",
        text2: t("ToastCompletePersonalData"),
      });
      return;
    }
    try {
      const ref = doc(db, "users", emailKey);
      await updateDoc(ref, {
        name: nombreCompleto,
        phone: celular,
        puesto,
        step: 2,
        updatedAt: serverTimestamp(),
      });
      setStep(3);
    } catch (e) {
      console.error(e);
      Toast.show({
        type: "error",
        text2: t("ToastSaveErrorGeneric"),
      });
    }
  };

  const handleStep3 = async () => {
    const { nombre, sucursal, tel, colonia, calle, cp, city, country } = funeraria;

    if (!nombre || !sucursal || !tel || !colonia || !calle || !cp) {
      Toast.show({
        type: "error",
        text2: t("ToastCompleteFuneralData"),
      });
      return;
    }
    try {
      const ref = doc(db, "users", emailKey);
      
      // Crear array de sucursales con la estructura correcta
      const sucursales = [
        {
          name: sucursal,
          phone: tel,
          address: colonia,
          address2: calle,
          postal_code: cp,
          city: city || "",
          country: country || "Mx",
        },
      ];

      await updateDoc(ref, {
        mortuary_name: nombre,
        sucursales,
        role: "Cliente",
        statusAccount: false,
        step: 3,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(ref, {
        role: "Cliente",
        statusAccount: false,
        step: 4,
        updatedAt: serverTimestamp(),
      });
      setStep(4);
    } catch (e) {
      console.error(e);
      Toast.show({
        type: "error",
        text2: t("ToastSaveErrorGeneric"),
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
          maxWidth: isLandscape ? undefined : contentMaxWidth,
          alignSelf: "center",
          paddingHorizontal: isLandscape ? 16 : isTabletLike ? 28 : 24,
        },
      ]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <FloatingHeader
        canGoBack
        onBack={() => {
          if (step > 1) {
            setStep(step - 1);
          } else {
            router.back();
          }
        }}
        title={t("RegisterHeader")}
      />

      <View style={[tw`w-full h-2 bg-gray-300 rounded-full mb-6 mt-6`]}>
        <View
          style={[
            tw`h-2 rounded-full`,
            { backgroundColor: "#942821" },
            { width: `${progress}%` },
          ]}
        />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: isLandscape ? 20 : 0 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {step === 1 && (
          <View style={tw`flex-1 justify-between`}>
            <View>
              <Text
                style={[
                  tw`text-xl font-semibold text-2xl uppercase`,
                  { color: palette.text },
                ]}
              >
                {t("StepAccess")}
              </Text>
              <Text style={[tw`font-light mb-16`, { color: palette.text }]}>
                {t("StepAccessSub")}
              </Text>

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Email")}
              </Text>
              <TextInput
                placeholder={t("EmailPH")}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-6`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Password")}
              </Text>
              <View style={[tw`relative`]}>
                <TextInput
                  placeholder={t("PasswordPH")}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                  style={[
                    tw`border px-4 py-3 rounded-lg mb-10 pr-10`,
                    { color: palette.text, borderColor: palette.text },
                  ]}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={[tw`absolute right-3 top-3`]}
                >
                  <Feather
                    name={showPassword ? "eye" : "eye-off"}
                    size={20}
                    color={scheme === "dark" ? "#ccc" : "#444"}
                  />
                </TouchableOpacity>
              </View>
            </View>
            <TouchableOpacity
              onPress={handleStep1}
              style={[tw`rounded-2xl py-3 mb-12`, { backgroundColor: "#942821" }]}
            >
              <Text style={tw`text-white text-center font-semibold text-base`}>
                {t("Next")}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {step === 2 && (
          <View style={tw`flex-1 justify-between`}>
            <View>
              <Text
                style={[
                  tw`text-xl font-semibold text-2xl uppercase`,
                  { color: palette.text },
                ]}
              >
                {t("StepProfile")}
              </Text>
              <Text style={[tw`font-light mb-16`, { color: palette.text }]}>
                {t("StepProfileSub")}
              </Text>

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("FullName")}
              </Text>
              <TextInput
                placeholder={t("FullNamePH")}
                value={nombreCompleto}
                onChangeText={setNombreCompleto}
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Phone")}
              </Text>
              <TextInput
                placeholder={t("PhonePH")}
                value={celular}
                onChangeText={setCelular}
                keyboardType="phone-pad"
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Position")}
              </Text>
              <TextInput
                placeholder={t("PositionPH")}
                value={puesto}
                onChangeText={setPuesto}
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-6`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />
            </View>
            <TouchableOpacity
              onPress={handleStep2}
              style={[tw`rounded-lg py-3  mb-12`, { backgroundColor: "#942821" }]}
            >
              <Text style={tw`text-white text-center font-semibold text-base`}>
                {t("Next")}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {step === 3 && (
          <ScrollView
            contentContainerStyle={tw`flex-grow justify-between`}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View>
              <Text
                style={[
                  tw`text-xl font-semibold text-2xl uppercase`,
                  { color: palette.text },
                ]}
              >
                {t("StepFuneralHome")}
              </Text>
              <Text style={[tw`font-light mb-16`, { color: palette.text }]}>
                {t("StepFuneralHomeSub")}
              </Text>

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("FuneralName")}
              </Text>
              <TextInput
                placeholder={t("FuneralNamePH")}
                value={funeraria.nombre}
                onChangeText={(v) => setFuneraria({ ...funeraria, nombre: v })}
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Branch")}
              </Text>
              <TextInput
                placeholder={t("BranchPH")}
                value={funeraria.sucursal}
                onChangeText={(v) =>
                  setFuneraria({ ...funeraria, sucursal: v })
                }
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Telephone")}
              </Text>
              <TextInput
                placeholder={t("TelephonePH")}
                value={funeraria.tel}
                onChangeText={(v) => setFuneraria({ ...funeraria, tel: v })}
                keyboardType="phone-pad"
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Neighborhood")}
              </Text>
              <TextInput
                placeholder={t("NeighborhoodPH")}
                value={funeraria.colonia}
                onChangeText={(v) => setFuneraria({ ...funeraria, colonia: v })}
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("StreetNumber")}
              </Text>
              <TextInput
                placeholder={t("StreetNumberPH")}
                value={funeraria.calle}
                onChangeText={(v) => setFuneraria({ ...funeraria, calle: v })}
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("PostalCode")}
              </Text>
              <TextInput
                placeholder={t("PostalCodePH")}
                value={funeraria.cp}
                onChangeText={(v) => setFuneraria({ ...funeraria, cp: v })}
                keyboardType="number-pad"
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("City") || "Ciudad"}
              </Text>
              <TextInput
                placeholder={t("CityPH") || "Ciudad"}
                value={funeraria.city}
                onChangeText={(v) => setFuneraria({ ...funeraria, city: v })}
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-4`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />

              <Text style={[tw`mb-2 font-light`, { color: palette.text }]}>
                {t("Country") || "País"}
              </Text>
              <TextInput
                placeholder={t("CountryPH") || "País (ej: Mx)"}
                value={funeraria.country}
                onChangeText={(v) => setFuneraria({ ...funeraria, country: v })}
                placeholderTextColor={scheme === "dark" ? "#a1a1aa" : "#6b7280"}
                style={[
                  tw`border px-4 py-3 rounded-lg mb-6`,
                  { color: palette.text, borderColor: palette.text },
                ]}
              />
            </View>

            <TouchableOpacity
              onPress={handleStep3}
              style={[
                tw`rounded-lg py-3 mb-12`,
                { backgroundColor: "#942821" },
              ]}
            >
              <Text style={tw`text-white text-center font-semibold text-base`}>
                {t("Finish")}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        )}

        {step === 4 && (
          <View style={tw`flex-1 justify-center`}>
            <Text
              style={[
                tw`text-2xl mt-8 font-bold mb-4 text-center`,
                { color: palette.text },
              ]}
            >
              {t("RegisterSuccessTitle")}
            </Text>
            <Text style={[tw`mb-6 text-center mb-20`, { color: palette.text }]}>
              {t("RegisterSuccessMsg")}
            </Text>

            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:${COORDINATOR_PHONE}`)}
              style={[
                tw`bg-green-600 rounded-lg py-3 mb-6`,
                { backgroundColor: "#a1a1aa" },
              ]}
            >
              <Text style={tw`text-white text-center font-semibold text-base`}>
                {t("CallCoordinator")}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.replace("/login")}
              style={[
                tw`bg-gray-800 rounded-lg py-3`,
                { backgroundColor: "#942821" },
              ]}
            >
              <Text style={tw`text-white text-center font-semibold text-base`}>
                {t("GoToLogin")}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
