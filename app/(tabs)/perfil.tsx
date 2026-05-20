import { Colors } from "@/constants/Colors";
import { useUser } from "@/context/UserContext";
import {
  AUTH_NOT_PASSWORD_PROVIDER,
  changePasswordWithCurrent,
} from "@/services/authChangePassword";
import { auth, db } from "@/services/firebase";
import i18n from "@/services/i18n";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { deleteUser } from "firebase/auth";
import { deleteDoc, doc, updateDoc } from "firebase/firestore";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import {
  Avatar,
  Button,
  Divider,
  TextInput as Input,
  Modal,
  Portal,
  Text,
} from "react-native-paper";
import Toast from "react-native-toast-message";
import tw from "tailwind-react-native-classnames";

type LocalData = {
  id?: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  mortuary_name?: string;
  address?: string;
  address2?: string;
  postal_code?: string;
  puesto?: string;
  sucursales?: any[];
  [key: string]: any;
};

export default function PerfilScreen() {
  const scheme = useColorScheme();
  const { userData, refreshUserData, logout } = useUser();
  const router = useRouter();
  const palette = Colors[scheme ?? "light"];
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTabletLike = width >= 768;
  const modalHorizontalMargin = isTabletLike ? Math.max(24, Math.round(width * 0.18)) : 16;
  const passwordModalMaxHeight = Math.min(520, Math.floor(height * (isLandscape ? 0.88 : 0.62)));
  const deleteActionColor = scheme === "dark" ? "#ef4444" : "#b91c1c";
  const { t } = useTranslation();
  const inputTextColor = scheme === "dark" ? "#1F2937" : palette.text;
  const branchInputTextColor = scheme === "dark" ? "#F3F4F6" : inputTextColor;

  const passwordInputTheme = useMemo(
    () => ({
      colors: {
        onSurface: palette.text,
        outline: palette.border,
        primary: palette.tint,
        onSurfaceVariant: palette.cardSubtitle,
        surface: palette.background,
      },
    }),
    [palette.text, palette.border, palette.tint, palette.cardSubtitle, palette.background],
  );

  const [activeTab, setActiveTab] = useState<"perfil" | "funeraria">("perfil");
  const [editMode, setEditMode] = useState(false);
  const [changes, setChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sucursalesOpen, setSucursalesOpen] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [passwordCurrent, setPasswordCurrent] = useState("");
  const [passwordNew, setPasswordNew] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [showPasswordCurrent, setShowPasswordCurrent] = useState(false);
  const [showPasswordNew, setShowPasswordNew] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);

  const [localData, setLocalData] = useState<LocalData>(() =>
    userData ? { ...userData } : {},
  );

  const initials = useMemo(() => {
    const parts = localData?.mortuary_name
      ? localData.mortuary_name.trim().split(/\s+/)
      : localData?.email?.split("@")[0].split(".") || [];
    return (
      (parts[0]?.[0] ?? "").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase()
    );
  }, [localData]);

  const handleChange = (field: string, value: string) => {
    setLocalData((prev: LocalData) => ({
      ...prev,
      id: userData?.id,
      [field]: value,
    }));
    setChanges(true);
  };

  const handleSave = async () => {
    if (!userData?.id) {
      Toast.show({
        type: "error",
        text2: t("UserNotFoundUpdate"),
      });
      return;
    }

    setSaving(true);
    try {
      const ref = doc(db, "users", userData.id);
      const dataToSave: any = { ...localData };
      delete dataToSave.id;

      await updateDoc(ref, dataToSave);
      if (typeof refreshUserData === "function") {
        await refreshUserData();
      }

      Toast.show({
        type: "success",
        text2: `✅ ${t("SaveSuccess")}`,
      });

      setEditMode(false);
      setChanges(false);
    } catch (err) {
      console.error("Error al guardar perfil:", err);
      Toast.show({
        type: "error",
        text2: `🚨 ${t("SaveError")}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    router.replace("/login");
    await logout();
  };

  const openChangePasswordModal = () => {
    const u = auth.currentUser;
    const hasPassword = u?.providerData?.some((p) => p.providerId === "password");
    if (!hasPassword) {
      Toast.show({ type: "info", text2: t("ChangePasswordEmailOnly") });
      return;
    }
    setPasswordCurrent("");
    setPasswordNew("");
    setPasswordConfirm("");
    setPasswordModalVisible(true);
  };

  const handleChangePasswordSubmit = async () => {
    if (changingPassword) return;
    const newP = passwordNew.trim();
    const confirmP = passwordConfirm.trim();
    if (newP.length < 6) {
      Toast.show({ type: "error", text2: t("ChangePasswordWeak") });
      return;
    }
    if (newP !== confirmP) {
      Toast.show({ type: "error", text2: t("ChangePasswordMismatch") });
      return;
    }
    setChangingPassword(true);
    try {
      await changePasswordWithCurrent(passwordCurrent, newP);
      setPasswordModalVisible(false);
      setPasswordCurrent("");
      setPasswordNew("");
      setPasswordConfirm("");
      Toast.show({ type: "success", text2: t("ChangePasswordSuccess") });
    } catch (err: any) {
      const code = err?.code || err?.message;
      if (code === AUTH_NOT_PASSWORD_PROVIDER) {
        Toast.show({ type: "info", text2: t("ChangePasswordEmailOnly") });
      } else if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
        Toast.show({ type: "error", text2: t("ChangePasswordWrongCurrent") });
      } else if (code === "auth/weak-password") {
        Toast.show({ type: "error", text2: t("ChangePasswordWeak") });
      } else {
        Toast.show({
          type: "error",
          text2: err?.message || t("SaveError"),
        });
      }
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || !userData?.id) {
      Toast.show({
        type: "error",
        text2: t("UserNotFoundUpdate") || "No se encontró la sesión.",
      });
      setDeleteModalVisible(false);
      return;
    }

    setDeletingAccount(true);
    try {
      // 1. Eliminar datos en backend (Firestore)
      await deleteDoc(doc(db, "users", userData.id));

      // 2. Eliminar usuario en Firebase Auth
      await deleteUser(currentUser);

      // 3. Cerrar sesión (limpia listener y estado; Auth ya habrá cerrado sesión)
      await logout();
      setDeleteModalVisible(false);
      router.replace("/login");

      Toast.show({
        type: "success",
        text2: i18n.language?.startsWith("es")
          ? "Cuenta eliminada correctamente."
          : "Account deleted successfully.",
      });
    } catch (err: any) {
      console.error("Error al eliminar cuenta:", err);
      const message =
        err?.code === "auth/requires-recent-login"
          ? i18n.language?.startsWith("es")
            ? "Por seguridad, inicia sesión de nuevo y vuelve a intentar eliminar la cuenta."
            : "For security, sign in again and try deleting your account again."
          : err?.message || (i18n.language?.startsWith("es") ? "No se pudo eliminar la cuenta." : "Could not delete account.");
      Toast.show({
        type: "error",
        text2: `🚨 ${message}`,
      });
    } finally {
      setDeletingAccount(false);
    }
  };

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

  const handleOpenWebsite = async () => {
    const url = "https://mmortuaryservices.com/";
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Toast.show({
          type: "error",
          text2: "No se pudo abrir el sitio web",
        });
      }
    } catch (e) {
      console.error("Error abriendo sitio web:", e);
      Toast.show({
        type: "error",
        text2: "Error al abrir el sitio web",
      });
    }
  };

  return (
    <KeyboardAvoidingView
      style={[tw`flex-1`, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={{ flex: 1 }}>
        <ScrollView
          style={[
            tw`px-2 pt-2`,
            { flex: 1, backgroundColor: palette.background },
          ]}
          contentContainerStyle={{
            padding: 20,
            paddingBottom: 100,
            flexGrow: 1,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          onScrollBeginDrag={Keyboard.dismiss}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled={true}
          scrollEventThrottle={16}
          bounces={true}
          alwaysBounceVertical={false}
        >
            {/* HEADER SUPERIOR */}
            <View
              style={[tw`mb-10 pt-16 flex-row justify-between items-center`]}
            >
              <View>
                <Text
                  variant="headlineMedium"
                  style={{ color: palette.text, fontWeight: "700" }}
                >
                  {t("ProfileTitle")}
                </Text>
                <Text style={{ opacity: 0.7, color: palette.text }}>
                  {t("ProfileSubtitle")}
                </Text>
              </View>

              <View style={[tw`flex-row`]}>
                {/* Idioma */}
                <TouchableOpacity
                  onPress={toggleLanguage}
                  style={styles.roundBtn}
                  accessibilityLabel={t("Traductor")}
                >
                  <Ionicons name="globe-outline" size={22} color="#fff" />
                </TouchableOpacity>

                {/* separador horizontal de 12 */}
                <View style={{ width: 12 }} />

                {/* Logout */}
                <TouchableOpacity
                  onPress={handleLogout}
                  style={styles.roundBtnLogout}
                  accessibilityLabel={t("Logout")}
                >
                  <Ionicons name="log-out-outline" size={22} color="#1B2632" />
                </TouchableOpacity>
              </View>
            </View>

            {/* PERFIL HEADER */}
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Avatar.Text
                size={70}
                label={initials || "U"}
                color="#2B2B2B"
                style={{ backgroundColor: "#942821" }}
              />
              <View style={{ flex: 1, marginLeft: 16 }}>
                <Text
                  variant="titleLarge"
                  style={{
                    color: palette.text,
                    fontWeight: "700",
                    textTransform: "capitalize",
                  }}
                >
                  {localData?.name || t("MortuaryNameFallback")}
                </Text>
                <Text
                  style={[
                    tw`mt-1 capitalize`,
                    { color: scheme === "dark" ? "#C9C1B1" : palette.cardSubtitle },
                  ]}
                >
                  {localData?.mortuary_name || "-"}
                </Text>
                <Text style={{ color: palette.cardSubtitle, marginTop: 4 }}>
                  {localData?.role === "Cliente"
                    ? "Socio Funerario"
                    : (localData?.role || t("NoRole"))}
                </Text>
              </View>
            </View>

            {/* TABS */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-around",
                marginTop: 24,
                marginBottom: 16,
              }}
            >
              {["perfil", "funeraria"].map((tab) => (
                <TouchableOpacity
                  key={tab}
                  onPress={() => {
                    setActiveTab(tab as "perfil" | "funeraria");
                    setEditMode(false);
                    setChanges(false);
                  }}
                  style={{
                    paddingVertical: 8,
                    borderBottomWidth: 2,
                    borderColor: activeTab === tab ? "#942821" : "transparent",
                  }}
                >
                  <Text
                    style={{
                      color: activeTab === tab ? "#942821" : palette.text,
                      fontWeight: activeTab === tab ? "800" : "300",
                      fontSize: 18,
                    }}
                  >
                    {tab === "perfil" ? t("TabProfile") : t("TabFuneraria")}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Divider style={{ opacity: 0.3, marginBottom: 12 }} />

            {/* 🔹 TAB PERFIL */}
            {activeTab === "perfil" && (
              <View>
                <View
                  style={{
                    backgroundColor: palette.bgCard,
                    borderRadius: 16,
                    paddingVertical: 6,
                    overflow: "hidden",
                    elevation: 2,
                  }}
                >
                  {[
                    { labelKey: "Nombre", key: "name" },
                    { labelKey: "Correo", key: "email" },
                    { labelKey: "Telefono", key: "phone" },
                  ].map((item, i, arr) => (
                    <View
                      key={item.key}
                      style={[
                        tw`px-4 py-2`,
                        i < arr.length - 1 && tw`border-b border-gray-700`,
                      ]}
                    >
                      <Text
                        style={{
                          marginBottom: 2,
                          fontSize: 13,
                          color: palette.cardSubtitle,
                        }}
                      >
                        {t(item.labelKey)}
                      </Text>
                      <Input
                        mode="flat"
                        value={localData[item.key]?.toString() ?? ""}
                        onChangeText={(v) => handleChange(item.key, v)}
                        editable={editMode}
                        textColor={inputTextColor}
                        underlineColor="transparent"
                        style={{
                          backgroundColor: "transparent",
                          color: inputTextColor,
                          fontSize: 15,
                          height: 30,
                        }}
                        placeholderTextColor="#aaa"
                      />
                    </View>
                  ))}
                </View>

                {/* Botones acción PERFIL */}
                <View style={[tw`flex-row mt-6`]}>
                  {!editMode ? (
                    <Button
                      mode="contained"
                      style={styles.primaryBtn}
                      textColor="#fff"
                      labelStyle={{ fontSize: 15, fontWeight: "600" }}
                      onPress={() => setEditMode(true)}
                    >
                      {t("EditProfile")}
                    </Button>
                  ) : (
                    <View
                      style={[
                        tw`flex-row items-center justify-between`,
                        { width: "100%" },
                      ]}
                    >
                      <Button
                        mode="outlined"
                        disabled={saving}
                        onPress={() => {
                          setEditMode(false);
                          setChanges(false);
                        }}
                        contentStyle={styles.btnContent}
                        style={[
                          { flex: 1, marginRight: 8, borderColor: palette.border },
                        ]}
                        textColor={scheme === "dark" ? "#FFFFFF" : inputTextColor}
                      >
                        {t("Cancel")}
                      </Button>
                      <Button
                        mode="contained"
                        loading={saving}
                        disabled={!changes}
                        onPress={handleSave}
                        contentStyle={styles.btnContent}
                        style={[
                          {
                            flex: 1,
                            backgroundColor: "#942821",
                            opacity: !changes ? 0.5 : 1,
                          },
                        ]}
                        textColor="#fff"
                        labelStyle={{ fontWeight: "600" }}
                      >
                        {t("Save")}
                      </Button>
                    </View>
                  )}
                </View>

                {/* Cambiar contraseña + Eliminar cuenta */}
                <View
                  style={{
                    marginTop: 32,
                    flexDirection: "row",
                    justifyContent: "space-between",
                    gap: 12,
                    paddingHorizontal: 8,
                  }}
                >
                  <Button
                    mode="outlined"
                    onPress={openChangePasswordModal}
                    contentStyle={styles.btnContent}
                    style={{
                      flex: 1,
                      borderColor: "#942821",
                      borderWidth: 1.5,
                    }}
                    textColor="#942821"
                    icon="lock-reset"
                  >
                    {t("ChangePassword")}
                  </Button>
                  <Button
                    mode="outlined"
                    onPress={() => setDeleteModalVisible(true)}
                    contentStyle={styles.btnContent}
                    style={{
                      flex: 1,
                      borderColor: "#b91c1c",
                      borderWidth: 1.5,
                    }}
                    textColor="#b91c1c"
                    icon="delete-outline"
                  >
                    {t("DeleteAccount")}
                  </Button>
                </View>

                {/* TestPush solo visible para Admin */}
                {/* {userData?.role === "Admin" && <TestPush />} */}

                {/* Footer - Quienes somos */}
                <View
                  style={{
                    marginTop: 50,
                    paddingTop: 16,
                    borderTopWidth: 1,
                    borderTopColor: palette.text + "20",
                    alignItems: "flex-start",
                  }}
                >
                  <TouchableOpacity
                    onPress={handleOpenWebsite}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "flex-start",
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name="globe-outline"
                      size={20}
                      color={palette.text}
                      style={{ marginRight: 8 }}
                    />
                    <View style={{ alignItems: "flex-start" }}>
                      <Text
                        style={{
                          color: scheme === "dark" ? "#FFFFFF" : inputTextColor,
                          fontSize: 13,
                          fontWeight: "500",
                        }}
                      >
                        {t("WhoWeAre")}
                      </Text>
                      <Text
                        style={{
                          color: palette.text,
                          fontSize: 12,
                          fontWeight: "300",
                          opacity: 0.8,
                        }}
                      >
                        {t("MexicoMortuaryServices")}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* 🔹 TAB FUNERARIA */}
            {activeTab === "funeraria" && (
              <View>
                <View
                  style={{
                    backgroundColor: palette.bgCard,
                    borderRadius: 16,
                    paddingVertical: 6,
                    overflow: "hidden",
                    elevation: 2,
                  }}
                >
                  {[
                    { labelKey: "NombreFuneraria", key: "mortuary_name" },
                    { labelKey: "Direccion", key: "address" },
                    { labelKey: "Address2", key: "address2" },
                    { labelKey: "PostalCode", key: "postal_code" },
                    { labelKey: "Puesto", key: "puesto" },
                  ].map((item, i, arr) => (
                    <View
                      key={item.key}
                      style={[
                        tw`px-4 py-2`,
                        i < arr.length - 1 && tw`border-b border-gray-700`,
                      ]}
                    >
                      <Text
                        style={{
                          marginBottom: 1,
                          fontSize: 13,
                          color: palette.cardSubtitle,
                        }}
                      >
                        {t(item.labelKey)}
                      </Text>
                      <Input
                        mode="flat"
                        value={localData[item.key]?.toString() ?? ""}
                        onChangeText={(v) => handleChange(item.key, v)}
                        editable={editMode}
                        textColor={inputTextColor}
                        underlineColor="transparent"
                        style={{
                          backgroundColor: "transparent",
                          color: inputTextColor,
                          fontSize: 15,
                          height: 30,
                        }}
                        placeholderTextColor="#aaa"
                      />
                    </View>
                  ))}
                </View>

                {/* 🔹 Lista de sucursales (acordeón) */}
                <View style={{ marginTop: 24 }}>
                  <TouchableOpacity
                    onPress={() => setSucursalesOpen((o) => !o)}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 15,
                      marginTop: 15,
                      paddingVertical: 8,
                      paddingRight: 8,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                      <Text
                        style={{
                          color: palette.text,
                          fontSize: 23,
                          fontWeight: "700",
                        }}
                      >
                        {t("Branches")}
                      </Text>
                      <Ionicons
                        name={sucursalesOpen ? "chevron-up" : "chevron-down"}
                        size={24}
                        color={palette.text}
                        style={{ marginLeft: 12 }}
                      />
                    </View>

                    {editMode && (
                      <TouchableOpacity
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          const newSucursal = {
                            name: "",
                            address: "",
                            address2: "",
                            city: "",
                            country: "",
                            postal_code: "",
                            phone: "",
                            email: "",
                            fax: "",
                            sucursal_principal: false,
                          };
                          setLocalData((prev: LocalData) => ({
                            ...prev,
                            sucursales: [
                              ...(prev.sucursales || []),
                              newSucursal,
                            ],
                          }));
                          setSucursalesOpen(true);
                          setChanges(true);
                        }}
                        style={styles.addBtn}
                      >
                        <Ionicons name="add" size={18} color="#fff" />
                        <Text
                          style={[
                            {
                              padding: 8,
                              fontWeight: 600,
                              fontSize: 13,
                              backgroundColor: "#942821",
                            },
                          ]}
                        >
                          {t("Add")}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </TouchableOpacity>

                  {sucursalesOpen && (
                  <>
                  {Array.isArray(localData.sucursales) &&
                  localData.sucursales.length > 0 ? (
                    (localData.sucursales || []).map(
                      (sucursal: any, index: number) => (
                        <View
                          key={index}
                          style={[
                            tw`mb-4 p-4 rounded-xl`,
                            {
                              backgroundColor:
                                scheme === "dark" ? "rgba(255,255,255,0.05)" : "#E5E7EB",
                            },
                          ]}
                        >
                          <TouchableOpacity
                            onPress={() => {
                              const updated = (localData.sucursales || []).map(
                                (s: any, i: number) => ({
                                  ...s,
                                  sucursal_principal: i === index,
                                }),
                              );
                              setLocalData((prev: LocalData) => ({
                                ...prev,
                                sucursales: updated,
                              }));
                              setChanges(true);
                            }}
                            style={[
                              tw`flex-row items-center mb-3 pb-3`,
                              {
                                borderBottomWidth: 1,
                                borderBottomColor:
                                  scheme === "dark" ? "rgba(255,255,255,0.15)" : palette.border,
                              },
                            ]}
                          >
                            <Ionicons
                              name={
                                sucursal.sucursal_principal
                                  ? "star"
                                  : "star-outline"
                              }
                              size={22}
                              color={
                                sucursal.sucursal_principal
                                  ? "#fbbf24"
                                  : scheme === "dark"
                                    ? "#9CA3AF"
                                    : "#4B5563"
                              }
                            />
                            <Text
                              style={{
                                color: sucursal.sucursal_principal
                                  ? "#fbbf24"
                                  : scheme === "dark"
                                    ? "#D1D5DB"
                                    : "#374151",
                                fontSize: 14,
                                fontWeight: sucursal.sucursal_principal ? "600" : "400",
                                marginLeft: 8,
                              }}
                            >
                              {t("MainBranch")}
                            </Text>
                          </TouchableOpacity>

                          {/* <Text
                            style={{
                              color: scheme === "dark"
                                    ? "#D1D5DB"
                                    : "#374151",
                              fontWeight: "600",
                              marginBottom: 8,
                            }}
                          >
                            {sucursal.name || t("BranchN", { n: index + 1 })}
                          </Text> */}

                          {[
                            { labelKey: "Nombre", key: "name" },
                            { labelKey: "Direccion", key: "address" },
                            { labelKey: "Address2", key: "address2" },
                            { labelKey: "City", key: "city" },
                            { labelKey: "Country", key: "country" },
                            { labelKey: "PostalCode", key: "postal_code" },
                            { labelKey: "Telefono", key: "phone" },
                            { labelKey: "Correo", key: "email" },
                            { labelKey: "Fax", key: "fax" },
                          ].map((field) => (
                            <View key={field.key} style={{ marginBottom: 6 }}>
                              <Text
                                style={{
                                  color: palette.cardSubtitle,
                                  fontSize: 12,
                                  marginBottom: 2,
                                }}
                              >
                                {t(field.labelKey)}
                              </Text>
                              <Input
                                mode="flat"
                                value={sucursal[field.key] ?? ""}
                                onChangeText={(v) => {
                                  const updated = [
                                    ...(localData.sucursales || []),
                                  ];
                                  updated[index][field.key] = v;
                                  setLocalData((prev: LocalData) => ({
                                    ...prev,
                                    sucursales: updated,
                                  }));
                                  setChanges(true);
                                }}
                                editable={editMode}
                                textColor={branchInputTextColor}
                                underlineColor={scheme === "dark" ? "transparent" : "#6B7280"}
                                activeUnderlineColor={
                                  scheme === "dark" ? "#942821" : "#374151"
                                }
                                style={{
                                  backgroundColor: "transparent",
                                  borderRadius: scheme === "dark" ? 0 : 8,
                                  paddingHorizontal: scheme === "dark" ? 0 : 8,
                                  color: branchInputTextColor,
                                  fontSize: 14,
                                  height: 28,
                                }}
                                placeholderTextColor={palette.cardSubtitle}
                              />
                            </View>
                          ))}

                          {editMode && (
                            <TouchableOpacity
                              onPress={() => {
                                const filtered = (
                                  localData.sucursales || []
                                ).filter((_: any, i: number) => i !== index);
                                setLocalData((prev: LocalData) => ({
                                  ...prev,
                                  sucursales: filtered,
                                }));
                                setChanges(true);
                              }}
                              style={{
                                marginTop: 10,
                                alignSelf: "flex-end",
                                flexDirection: "row",
                                alignItems: "center",
                              }}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={18}
                                color="#ff7777"
                              />
                              <Text
                                style={{
                                  color: "#ff7777",
                                  marginLeft: 4,
                                  fontSize: 13,
                                }}
                              >
                                {t("Delete")}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ),
                    )
                  ) : (
                    <Text
                      style={{
                        color: palette.cardSubtitle,
                        fontSize: 14,
                        marginTop: 8,
                        textAlign: "center",
                        opacity: 0.7,
                      }}
                    >
                      {t("NoBranches")}
                    </Text>
                  )}
                  </>
                  )}
                </View>

                {/* 🔹 Botones acción */}
                <View style={[tw`flex-row mt-2 mb-6`]}>
                  {!editMode ? (
                    <Button
                      mode="contained"
                      style={styles.primaryBtn}
                      textColor="#fff"
                      labelStyle={{ fontSize: 15, fontWeight: "600" }}
                      onPress={() => setEditMode(true)}
                    >
                      {t("EditData")}
                    </Button>
                  ) : (
                    <View
                      style={[
                        tw`flex-row items-center justify-between`,
                        { width: "100%" },
                      ]}
                    >
                      <Button
                        mode="outlined"
                        disabled={saving}
                        onPress={() => {
                          setEditMode(false);
                          setChanges(false);
                        }}
                        contentStyle={styles.btnContent}
                        style={[
                          {
                            flex: 1,
                            marginRight: 8,
                            borderColor: scheme === "dark" ? "#fff" : "#4B5563",
                            backgroundColor: scheme === "dark" ? "transparent" : "#D1D5DB",
                          },
                        ]}
                        textColor={scheme === "dark" ? "#fff" : "#1F2937"}
                      >
                        {t("Cancel")}
                      </Button>
                      <View style={{ width: 12 }} />
                      <Button
                        mode="contained"
                        loading={saving}
                        disabled={!changes}
                        onPress={handleSave}
                        contentStyle={styles.btnContent}
                        style={[
                          {
                            flex: 1,
                            backgroundColor: "#942821",
                            opacity: !changes ? 0.5 : 1,
                          },
                        ]}
                        textColor="#fff"
                        labelStyle={{ fontWeight: "600" }}
                      >
                        {t("Save")}
                      </Button>
                    </View>
                  )}
                </View>
              </View>
            )}
        </ScrollView>
      </View>

      <Portal>
        <Modal
          visible={passwordModalVisible}
          onDismiss={() => !changingPassword && setPasswordModalVisible(false)}
          contentContainerStyle={{
            backgroundColor: palette.background,
            marginHorizontal: modalHorizontalMargin,
            marginVertical: 16,
            padding: 24,
            borderRadius: 16,
            maxHeight: passwordModalMaxHeight,
            alignSelf: "center",
            width: "100%",
            maxWidth: 560,
            borderWidth: 1,
            borderColor: palette.border,
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            // style={{ flex: 1, backgroundColor: palette.background }}
            // contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
          >
            <Text
              style={{
                fontSize: 18,
                fontWeight: "700",
                marginBottom: 16,
                color: palette.text,
              }}
            >
              {t("ChangePasswordTitle")}
            </Text>
            <Input
              label={t("ChangePasswordCurrent")}
              value={passwordCurrent}
              onChangeText={setPasswordCurrent}
              secureTextEntry={!showPasswordCurrent}
              mode="outlined"
              theme={passwordInputTheme}
              style={{
                marginBottom: 12,
                backgroundColor: palette.background,
              }}
              textColor={inputTextColor}
              outlineColor={palette.border}
              activeOutlineColor={palette.tint}
              placeholderTextColor={palette.cardSubtitle}
              right={
                <Input.Icon
                  icon={showPasswordCurrent ? "eye-off" : "eye"}
                  onPress={() => setShowPasswordCurrent((v) => !v)}
                  color={palette.icon}
                />
              }
            />
            <Input
              label={t("ChangePasswordNew")}
              value={passwordNew}
              onChangeText={setPasswordNew}
              secureTextEntry={!showPasswordNew}
              mode="outlined"
              theme={passwordInputTheme}
              style={{
                marginBottom: 12,
                backgroundColor: palette.background,
              }}
              textColor={inputTextColor}
              outlineColor={palette.border}
              activeOutlineColor={palette.tint}
              placeholderTextColor={palette.cardSubtitle}
              right={
                <Input.Icon
                  icon={showPasswordNew ? "eye-off" : "eye"}
                  onPress={() => setShowPasswordNew((v) => !v)}
                  color={palette.icon}
                />
              }
            />
            <Input
              label={t("ChangePasswordConfirm")}
              value={passwordConfirm}
              onChangeText={setPasswordConfirm}
              secureTextEntry={!showPasswordConfirm}
              mode="outlined"
              theme={passwordInputTheme}
              style={{
                marginBottom: 20,
                backgroundColor: palette.background,
              }}
              textColor={inputTextColor}
              outlineColor={palette.border}
              activeOutlineColor={palette.tint}
              placeholderTextColor={palette.cardSubtitle}
              right={
                <Input.Icon
                  icon={showPasswordConfirm ? "eye-off" : "eye"}
                  onPress={() => setShowPasswordConfirm((v) => !v)}
                  color={palette.icon}
                />
              }
            />
            <View style={{ flexDirection: "row", gap: 12, justifyContent: "flex-end" }}>
              <Button
                mode="outlined"
                onPress={() => !changingPassword && setPasswordModalVisible(false)}
                disabled={changingPassword}
                style={{ borderColor: palette.text }}
                textColor={palette.text}
              >
                {t("Cancel")}
              </Button>
              <Button
                mode="contained"
                onPress={handleChangePasswordSubmit}
                loading={changingPassword}
                disabled={changingPassword}
                style={{ backgroundColor: "#942821" }}
                textColor="#fff"
              >
                {t("ChangePasswordSubmit")}
              </Button>
            </View>
          </ScrollView>
        </Modal>

        <Modal
          visible={deleteModalVisible}
          onDismiss={() => !deletingAccount && setDeleteModalVisible(false)}
          contentContainerStyle={{
            backgroundColor: palette.background,
            margin: 24,
            padding: 24,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: palette.border,
          }}
        >
          <Text
            style={{
              fontSize: 18,
              fontWeight: "700",
              marginBottom: 12,
              color: palette.text,
            }}
          >
            {t("ConfirmDeleteAccount")}
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: palette.text,
              opacity: 0.9,
              marginBottom: 24,
            }}
          >
            {t("ConfirmDeleteAccountBody")}
          </Text>
          <View style={{ flexDirection: "row", gap: 12, justifyContent: "flex-end" }}>
            <Button
              mode="outlined"
              onPress={() => !deletingAccount && setDeleteModalVisible(false)}
              disabled={deletingAccount}
              style={{ borderColor: palette.border }}
              textColor={palette.text}
            >
              {t("Cancel") || "Cancelar"}
            </Button>
            <Button
              mode="contained"
              onPress={handleDeleteAccount}
              loading={deletingAccount}
              disabled={deletingAccount}
              style={{ backgroundColor: deleteActionColor }}
              textColor="#fff"
              icon="delete-outline"
            >
              {t("DeleteAccount")}
            </Button>
          </View>
        </Modal>
      </Portal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#942821",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  roundBtnLogout: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#C9C1B1",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  primaryBtn: {
    flex: 1,
    borderRadius: 13,
    backgroundColor: "#942821",
    paddingVertical: 5,
  },
  btnContent: { paddingVertical: 4 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#942821",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  addBtnText: {
    color: "#fff",
    marginLeft: 6,
    fontWeight: "600",
  },
});
