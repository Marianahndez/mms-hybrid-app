import { AuthorizedContactsSection } from "@/components/AuthorizedContactsSection";
import FloatingHeader from "@/components/FloatingHeader";
import { Colors } from "@/constants/Colors";
import { useServices } from "@/context/ServicesContext";
import { useUser } from "@/context/UserContext";
import { db, storage } from "@/services/firebase";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc, onSnapshot, updateDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytesResumable } from "firebase/storage";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  useWindowDimensions,
  View
} from "react-native";
import { Button, Menu, Modal, Portal, Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { WebView } from "react-native-webview";
import tw from "tailwind-react-native-classnames";

export default function ServiceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { items } = useServices();
  const { userData } = useUser();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const palette = Colors[scheme ?? "light"];
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isLandscape = windowWidth > windowHeight;
  const previewModalHeight = Math.max(
    280,
    Math.floor(windowHeight * (isLandscape ? 0.82 : 0.72)),
  );
  const previewModalHorizontalMargin =
    windowWidth >= 768 ? Math.max(24, Math.round(windowWidth * 0.12)) : 12;
  const { t } = useTranslation();

  const [statusMenuVisible, setStatusMenuVisible] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [anchorWidth, setAnchorWidth] = useState(0);
  const [currencyMenuVisible, setCurrencyMenuVisible] = useState(false);
  const [sucursalMenuVisible, setSucursalMenuVisible] = useState(false);
  const [ataudMenuVisible, setAtaudMenuVisible] = useState(false);
  const [timePickerField, setTimePickerField] = useState<"hora_desde" | "hora_hasta" | null>(null);
  const [tempTime, setTempTime] = useState<Date>(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState<Date>(() => new Date());
  const [showDeliveryDatePicker, setShowDeliveryDatePicker] = useState(false);
  const [tempDeliveryDate, setTempDeliveryDate] = useState<Date>(() => new Date());

  // 🔁 NUEVO: estados para Autorizado (UI de agregar / enviar)
  // UI de Autorizado
  const [authChannel, setAuthChannel] = useState<"whatsapp" | "email">(
    "whatsapp"
  );
  const [authName, setAuthName] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [sendingTpl, setSendingTpl] = useState(false);

  const role = userData?.role || "Cliente";

  // Sucursal principal (para mostrar teléfono de funeraria que recibe)
  const principalSucursal = useMemo(
    () =>
      (userData?.sucursales ?? []).find(
        (s: any) => s?.sucursal_principal === true
      ),
    [userData?.sucursales]
  );

  const STATUS_OPTIONS = [
    { value: "pendiente_cotizar", labelKey: "LBLStatusPendienteCotizar" },
    { value: "cotizado", labelKey: "LBLStatusCotizado" },
    { value: "pendiente_confirmar", labelKey: "LBLStatusPendienteConfirmar" },
    { value: "confirmado", labelKey: "LBLStatusConfirmado" },
    { value: "recoger_hoy", labelKey: "LBLStatusRecogerHoy" },
    { value: "transito_usa", labelKey: "EnTransitoUSA" },
    { value: "transito_mx", labelKey: "EnTransitoMX" },
    { value: "entregado", labelKey: "LBLStatusEntregado" },
  ] as const;

  const getStatusLabel = (v?: string) => {
    const found = STATUS_OPTIONS.find((o) => o.value === v);
    return found ? t(found.labelKey) : t("SelectStatusPlaceholder");
  };

  const ATAUD_OPTIONS = [
    { value: "americano", labelKey: "TamanoAtaudAmericano" },
    { value: "optima", labelKey: "TamanoAtaudOptima" },
    { value: "oversize_x", labelKey: "TamanoAtaudOversizeX" },
    { value: "oversize_2x", labelKey: "TamanoAtaudOversize2X" },
    { value: "oversize_3x", labelKey: "TamanoAtaudOversize3X" },
    { value: "oversize_4x", labelKey: "TamanoAtaudOversize4X" },
    { value: "combo", labelKey: "TamanoAtaudCombo" },
  ] as const;

  const getAtaudLabel = (v?: string) => {
    const found = ATAUD_OPTIONS.find((o) => o.value === (v || "").trim());
    return found ? t(found.labelKey) : (v && String(v).trim()) || t("SelectTamanoAtaud");
  };

  const SERVICE_ID_TO_LABEL_KEY: Record<string, string> = {
    "t-translado": "serviceOptions.traslado",
    "t-tramites": "serviceOptions.tramites",
    "e-punta": "serviceOptions.entregaEnPunto",
    "e-ruta": "serviceOptions.enRuta",
  };
  const getServiceLabel = (v?: string) =>
    (v && SERVICE_ID_TO_LABEL_KEY[v]) ? t(SERVICE_ID_TO_LABEL_KEY[v]) : (v ?? "—");

  const serviceFromCtx = useMemo(
    () => items.find((s: any) => String(s.id) === String(id)),
    [items, id]
  );

  const [serviceDoc, setServiceDoc] = useState<any>(serviceFromCtx || null);
  const [loadingDoc, setLoadingDoc] = useState<boolean>(!serviceFromCtx);

  // ====== CAMPOS DE DOCUMENTOS ======
  const DOC_FIELDS: { key: string; labelKey: string }[] = [
    { key: "doc_acta_defuncion", labelKey: "ActaDefuncion" },
    { key: "doc_permiso_transito", labelKey: "PermisoTransito" },
    { key: "doc_visado_consular", labelKey: "VisadoConsular" },
    { key: "doc_constncia_cpreparado", labelKey: "ConstanciaCuerpo" },
    { key: "doc_finalizado", labelKey: "FinishedDocument" },
  ];

  const service = serviceFromCtx || serviceDoc;

  // ====== CAMPOS EDITABLES (todos deben guardarse en Firebase) ======
  const EDITABLE_STRING_KEYS = [
    "status",
    "titulo_servicio",
    "cotizacion",
    "nombre_finado",
    "nombre_contacto",
    "nombre_familiar_recibe",
    "parentesco",
    "fecha",
    "fecha_recoleccion",
    "hora_desde",
    "hora_hasta",
    "sitio",
    "sucursal",
    "direccion_alterna",
    "origen",
    "destino",
    "director_funerario",
    "mortuary_name",
    "telefono_funeraria",
    "email_funeraria",
    "direcion_entrega",
    "fecha_entrega",
    "municipio",
    "estado",
    "ataud",
    "nip_rastreo",
    "notas",
    "funeraria_recibe",
  ] as const;

  // ====== HELPER: Construir payload para guardar ======
  const buildSavePayload = useCallback(
    (data: any) => {
      const payload: any = {};

      // 1) Todos los campos string editables
      EDITABLE_STRING_KEYS.forEach((key) => {
        const v = data[key];
        payload[key] =
          v === undefined || v === null ? "" : String(v).trim();
      });

      // 2) Arrays (autorizados y rastreo)
      payload.auth_list_email = Array.isArray(data.auth_list_email)
        ? data.auth_list_email
        : [];
      payload.auth_list_phone = Array.isArray(data.auth_list_phone)
        ? data.auth_list_phone
        : [];
      payload.rastreo = Array.isArray(data.rastreo) ? data.rastreo : [];

      // 3) Documentos (URLs)
      DOC_FIELDS.forEach((f) => {
        payload[f.key] =
          data[f.key] === undefined || data[f.key] === null
            ? ""
            : String(data[f.key]);
      });

      // 4) Preservar campos que no editamos pero que pueden existir en el doc (ej. user_id, timestamp)
      const skipKeys = new Set([
        "id",
        "new_tracking_input",
        ...EDITABLE_STRING_KEYS,
        "auth_list_email",
        "auth_list_phone",
        "rastreo",
        ...DOC_FIELDS.map((f) => f.key),
      ]);
      Object.keys(data).forEach((key) => {
        if (skipKeys.has(key)) return;
        if (data[key] !== undefined && data[key] !== null) {
          payload[key] = data[key];
        }
      });

      return payload;
    },
    []
  );

  const handleStatusChange = async (nextStatus: string) => {
    if (!service?.id) return;
    try {
      setSavingStatus(true);
      setStatusMenuVisible(false);
      
      // Actualizar el estado local con el nuevo status (para reflejar en UI)
      // PERO preservar todos los demás cambios pendientes
      setEditData((prev: any) => ({ ...prev, status: nextStatus }));
      
      // Guardar SOLO el status en Firebase, sin afectar otros campos
      const refDoc = doc(db, "services", String(service.id));
      await updateDoc(refDoc, { status: nextStatus });
      
      // NO resetear hasChanges porque pueden haber otros cambios pendientes
      Toast.show({ type: "success", text2: t("ToastStatusUpdated") });
    } catch (e: any) {
      // Revertir solo el status en caso de error, preservando otros cambios
      setEditData((prev: any) => ({ ...prev, status: service?.status }));
      Toast.show({
        type: "error",
        text2: e?.message || t("ToastStatusUpdateFailed"),
      });
    } finally {
      setSavingStatus(false);
    }
  };

  // ---------------- uriToBlob ----------------
  const uriToBlob = (uri: string): Promise<Blob> =>
    new Promise((resolve, reject) => {
      try {
        const xhr = new XMLHttpRequest();
        xhr.onerror = () => reject(new Error("uriToBlob failed"));
        xhr.onreadystatechange = () => {
          if (xhr.readyState === 4) {
            if (xhr.status === 200) resolve(xhr.response);
            else reject(new Error(`uriToBlob bad status ${xhr.status}`));
          }
        };
        xhr.responseType = "blob";
        xhr.open("GET", uri, true);
        xhr.send(null);
      } catch (e) {
        reject(e);
      }
    });

  // Estado de edición
  const [editData, setEditData] = useState<any>({});
  const [hasChanges, setHasChanges] = useState(false);
  const hasChangesRef = useRef(false);
  useEffect(() => {
    hasChangesRef.current = hasChanges;
  }, [hasChanges]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false); // Protección adicional contra múltiples ejecuciones
  // ✅ Mensaje temporal al finalizar servicio (5s)
  const [showFinishedMsg, setShowFinishedMsg] = useState(false);
  const finishMsgTimerRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (finishMsgTimerRef.current) {
        clearTimeout(finishMsgTimerRef.current);
        finishMsgTimerRef.current = null;
      }
    };
  }, []);

  // Preview modal
  const [preview, setPreview] = useState<{
    url: string;
    type: "image" | "pdf" | "other";
  } | null>(null);

  // Upload por campo
  const [uploads, setUploads] = useState<
    Record<
      string,
      {
        progress: number;
        uploading: boolean;
        error?: string;
        url?: string;
        localUri?: string;
        mime?: string;
      }
    >
  >({});

  // ✅ FIX HOOKS: estos useMemo deben estar SIEMPRE antes de cualquier return condicional
  const anyUploading = useMemo(
    () => Object.values(uploads).some((u) => u.uploading),
    [uploads]
  );

  const currentUpload = useMemo(
    () => Object.entries(uploads).find(([_, u]) => u.uploading)?.[1],
    [uploads]
  ) as { progress?: number } | undefined;

  const globalPct = Math.round(
    ((currentUpload?.progress as number) || 0) * 100
  );

  // ====== FETCH DOC (si no vino por contexto) ======
  useEffect(() => {
    let mounted = true;
    const fetchIfNeeded = async () => {
      if (serviceFromCtx) {
        setServiceDoc(serviceFromCtx);
        setLoadingDoc(false);
        return;
      }
      if (!id) return;
      try {
        setLoadingDoc(true);
        const refDoc = doc(db, "services", String(id));
        const snap = await getDoc(refDoc);
        if (!mounted) return;
        if (snap.exists()) {
          setServiceDoc({ id: snap.id, ...snap.data() });
        } else {
          setServiceDoc(null);
        }
      } catch {
        setServiceDoc(null);
      } finally {
        if (mounted) setLoadingDoc(false);
      }
    };
    fetchIfNeeded();
    return () => {
      mounted = false;
    };
  }, [id, serviceFromCtx]);

  // Normaliza editData al cargar service (solo cuando cambia el servicio, no cuando hay cambios pendientes)
  const [isInitialized, setIsInitialized] = useState(false);
  useEffect(() => {
    if (service && !isInitialized) {
      const base: any = { ...service };
      DOC_FIELDS.forEach((f) => {
        if (base[f.key] === undefined) base[f.key] = "";
      });
      if (!Array.isArray(base.auth_list_email)) base.auth_list_email = [];
      if (!Array.isArray(base.auth_list_phone)) base.auth_list_phone = [];
      if (!Array.isArray(base.rastreo)) base.rastreo = [];
      base.hora_desde = base.hora_desde ?? "";
      base.hora_hasta = base.hora_hasta ?? "";
      base.sucursal = base.sucursal ?? "";
      base.fecha = base.fecha ?? "";
      base.fecha_recoleccion = base.fecha_recoleccion ?? "";
      base.sitio = base.sitio ?? "";
      base.direccion_alterna = base.direccion_alterna ?? "";
      setEditData(base);
      setHasChanges(false);
      setIsInitialized(true);
    }
  }, [service, isInitialized]);

  // Listener en tiempo real: actualizar editData cuando el documento cambie en Firebase (otro dispositivo, notificación, etc.)
  useEffect(() => {
    if (!id) return;
    const refDoc = doc(db, "services", String(id));
    const unsub = onSnapshot(
      refDoc,
      (snap) => {
        if (!snap.exists()) return;
        if (hasChangesRef.current) return;
        const data: any = { id: snap.id, ...snap.data() };
        DOC_FIELDS.forEach((f) => {
          if (data[f.key] === undefined) data[f.key] = "";
        });
        if (!Array.isArray(data.auth_list_email)) data.auth_list_email = [];
        if (!Array.isArray(data.auth_list_phone)) data.auth_list_phone = [];
        if (!Array.isArray(data.rastreo)) data.rastreo = [];
        data.hora_desde = data.hora_desde ?? "";
        data.hora_hasta = data.hora_hasta ?? "";
        data.sucursal = data.sucursal ?? "";
        data.fecha = data.fecha ?? "";
        data.fecha_recoleccion = data.fecha_recoleccion ?? "";
        data.fecha_entrega = data.fecha_entrega ?? "";
        data.sitio = data.sitio ?? "";
        data.direccion_alterna = data.direccion_alterna ?? "";
        setEditData((prev: any) => ({ ...data, new_tracking_input: prev?.new_tracking_input ?? "" }));
        setServiceDoc(data);
      },
      (err) => console.warn("Service snapshot error:", err),
    );
    return () => unsub();
  }, [id]);

  const COTIZACION_CURRENCIES = ["MXN", "DLS"] as const;
  const cotizacionParsed = useMemo(() => {
    const cot = editData.cotizacion;
    if (!cot || !String(cot).trim()) return { number: "", currency: "MXN" as const };
    const s = String(cot).trim();
    const last = s.split(/\s+/).pop()?.toUpperCase();
    const currency = last === "DLS" ? "DLS" : "MXN";
    const number = last === "MXN" || last === "DLS" ? s.slice(0, -last.length).trim() : s;
    return { number, currency: currency as "MXN" | "DLS" };
  }, [editData.cotizacion]);

  // ====== HELPERS ======
  const isPdfUrl = (u: string) => /\.pdf($|\?)/i.test(u || "");
  const isImageExt = (u: string) =>
    /\.(png|jpe?g|gif|webp|heic|heif)($|\?)/i.test((u || "").toLowerCase());

  const timeStringToDate = (timeStr: string | undefined): Date => {
    if (!timeStr || !/^\d{1,2}:\d{2}$/.test(timeStr.trim())) return new Date();
    const [h, m] = timeStr.trim().split(":").map(Number);
    const d = new Date();
    d.setHours(isNaN(h) ? 0 : h, isNaN(m) ? 0 : m, 0, 0);
    return d;
  };
  const dateToTimeString = (d: Date): string => {
    const h = d.getHours();
    const m = d.getMinutes();
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  };
  const timeStringToAmPm = (timeStr: string | undefined): string => {
    if (!timeStr || !/^\d{1,2}:\d{2}$/.test(timeStr.trim())) return "";
    const d = timeStringToDate(timeStr);
    const h = d.getHours();
    const m = d.getMinutes();
    const h12 = h % 12 || 12;
    const ampm = h < 12 ? "AM" : "PM";
    return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
  };

  const dateStringToDate = (dateStr: string | undefined): Date => {
    if (!dateStr || !dateStr.trim()) return new Date();
    const s = dateStr.trim();
    const iso = s.includes("T") ? s.slice(0, 10) : s;
    const parts = iso.split(/[/\-.]/);
    if (parts.length >= 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        const date = new Date(y, m, d);
        if (!isNaN(date.getTime())) return date;
      }
      const d2 = parseInt(parts[0], 10);
      const m2 = parseInt(parts[1], 10) - 1;
      const y2 = parseInt(parts[2], 10);
      if (!isNaN(y2) && !isNaN(m2) && !isNaN(d2)) {
        const date = new Date(y2, m2, d2);
        if (!isNaN(date.getTime())) return date;
      }
    }
    return new Date();
  };
  const dateToYMDString = (d: Date): string =>
    `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  const formatFechaToYMD = (dateStr: string | undefined): string => {
    if (!dateStr || !dateStr.trim()) return "";
    return dateToYMDString(dateStringToDate(dateStr));
  };

  const guessType = (uri: string, mime?: string): "image" | "pdf" | "other" => {
    const m = (mime || "").toLowerCase();
    if (m.startsWith("image/")) return "image";
    if (m === "application/pdf" || m === "application/x-pdf") return "pdf";

    const u = (uri || "").toLowerCase();
    if (!u) return "other";
    if (
      u.startsWith("content:") ||
      u.startsWith("blob:") ||
      u.startsWith("file:")
    ) {
      if (u.endsWith(".pdf")) return "pdf";
      return "image";
    }
    if (isPdfUrl(u)) return "pdf";
    if (isImageExt(u)) return "image";
    return "other";
  };

  const handleChange = (key: string, value: any) => {
    setEditData((prev: any) => {
      const updated = { ...prev, [key]: value };
      if (role === "Admin" && key === "cotizacion") {
        const monto = parseFloat(String(value).replace(/,/g, "."));
        updated.status =
          !isNaN(monto) && monto > 0 ? "cotizado" : "pendiente_cotizar";
      }
      return updated;
    });
    setHasChanges(true);
  };

  // ====== UPLOAD INMEDIATO ======
  const uploadSelectedAsset = async (
    fieldKey: string,
    labelKey: string,
    asset: {
      uri: string;
      name?: string;
      mimeType?: string;
    }
  ) => {
    const uri: string = asset.uri;
    const name: string | undefined = asset.name;
    const mimeType: string | undefined = asset.mimeType;

    Toast.show({
      type: "info",
      text2: t("UploadingDocInfo", { label: t(labelKey) }),
    });

    handleChange(fieldKey, uri);
    setUploads((prev) => ({
      ...prev,
      [fieldKey]: {
        progress: 0,
        uploading: true,
        url: undefined,
        error: undefined,
        localUri: uri,
        mime: mimeType,
      },
    }));

    const ext =
      name?.split(".").pop()?.toLowerCase() ||
      (mimeType?.includes("pdf") ? "pdf" : "jpg");
    const safe = `${fieldKey}_${Date.now()}.${ext}`;
    const path = `services/${String(service.id)}/${safe}`;
    const storageRef = ref(storage, path);

    const blob: Blob = await uriToBlob(uri);
    const task = uploadBytesResumable(storageRef, blob);

    task.on(
      "state_changed",
      (snap) => {
        const p = snap.totalBytes ? snap.bytesTransferred / snap.totalBytes : 0;
        setUploads((prev) => ({
          ...prev,
          [fieldKey]: {
            ...(prev[fieldKey] || {}),
            uploading: true,
            progress: p,
          },
        }));
      },
      (err) => {
        console.error("Upload error", err);
        setUploads((prev) => ({
          ...prev,
          [fieldKey]: {
            ...(prev[fieldKey] || {}),
            uploading: false,
            progress: 0,
            error: err?.message || t("ToastUploadError"),
          },
        }));
        Toast.show({
          type: "error",
          text2: `❌ ${t(labelKey)}: ${t("ToastUploadError")}`,
        });
      },
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        const refDoc = doc(db, "services", String(service.id));
        await updateDoc(refDoc, { [fieldKey]: url });

        handleChange(fieldKey, url);
        setUploads((prev) => ({
          ...prev,
          [fieldKey]: { uploading: false, progress: 1, url },
        }));

        Toast.show({
          type: "success",
          text2: `✅ ${t(labelKey)}: ${t("ToastChangesSaved")}`,
        });
        setPreview({ url, type: guessType(url) });
      }
    );
  };

  const pickAndUploadFromFiles = async (fieldKey: string, labelKey: string) => {
    try {
      const res: any = await DocumentPicker.getDocumentAsync({
        multiple: false,
        copyToCacheDirectory: true,
        type: ["application/pdf", "image/*"],
      });

      const canceled =
        ("canceled" in res && res.canceled === true) ||
        (res.type && res.type !== "success");
      if (canceled) return;

      const asset = res.assets?.[0] || res;
      await uploadSelectedAsset(fieldKey, labelKey, {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
      });
    } catch (e: any) {
      console.error(e);
      setUploads((prev) => ({
        ...prev,
        [fieldKey]: {
          ...(prev[fieldKey] || {}),
          uploading: false,
          progress: 0,
          error: e?.message || "Error",
        },
      }));
      Toast.show({ type: "error", text2: t("ToastUploadError") });
    }
  };

  const pickAndUploadFromGallery = async (fieldKey: string, labelKey: string) => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Toast.show({
          type: "info",
          text2:
            "Necesitas permitir acceso a la galeria para subir imagenes.",
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.9,
        allowsEditing: false,
      });

      if (result.canceled) return;

      const imageAsset = result.assets?.[0];
      if (!imageAsset?.uri) return;

      await uploadSelectedAsset(fieldKey, labelKey, {
        uri: imageAsset.uri,
        name: imageAsset.fileName ?? `image_${Date.now()}.jpg`,
        mimeType: imageAsset.mimeType ?? "image/jpeg",
      });
    } catch (e: any) {
      console.error(e);
      Toast.show({ type: "error", text2: t("ToastUploadError") });
    }
  };

  const pickAndUpload = (fieldKey: string, labelKey: string) => {
    Alert.alert(
      t("UploadDocument"),
      "Selecciona de donde deseas cargar el documento",
      [
        {
          text: "Archivos / Drive",
          onPress: () => {
            void pickAndUploadFromFiles(fieldKey, labelKey);
          },
        },
        {
          text: "Galeria de fotos",
          onPress: () => {
            void pickAndUploadFromGallery(fieldKey, labelKey);
          },
        },
        { text: t("Cancel"), style: "cancel" },
      ]
    );
  };

  // ====== GUARDAR (otros campos) ======
  const handleSave = async () => {
    if (!service?.id || saving || savingRef.current) {
      console.log("⚠️ Guardado ya en progreso o sin servicio, ignorando llamada");
      return;
    }
    
    savingRef.current = true;
    setSaving(true);
    try {
      const refDoc = doc(db, "services", String(service.id));
      
      // Detectar si se agregó tracking comparando arrays antes de guardar
      const previousRastreo = Array.isArray(service?.rastreo) ? service.rastreo : [];
      const newRastreo = Array.isArray(editData.rastreo) ? editData.rastreo : [];
      const trackingAdded = newRastreo.length > previousRastreo.length;
      
      // Usar la función helper para construir el payload
      const payload = buildSavePayload(editData);
      
      console.log("💾 Guardando cambios - editData actual:", editData);
      console.log("💾 Payload a guardar:", payload);
      console.log("📊 Tracking agregado:", trackingAdded, `(${previousRastreo.length} → ${newRastreo.length})`);
      
      await updateDoc(refDoc, payload);
      
      // Recargar el documento desde Firestore para obtener los datos actualizados
      const updatedDoc = await getDoc(refDoc);
      if (updatedDoc.exists()) {
        const updatedData: any = { id: updatedDoc.id, ...updatedDoc.data() };
        
        // Normalizar los datos actualizados
        DOC_FIELDS.forEach((f) => {
          if (updatedData[f.key] === undefined) updatedData[f.key] = "";
        });
        if (!Array.isArray(updatedData.auth_list_email)) updatedData.auth_list_email = [];
        if (!Array.isArray(updatedData.auth_list_phone)) updatedData.auth_list_phone = [];
        if (!Array.isArray(updatedData.rastreo)) updatedData.rastreo = [];
        
        // Actualizar editData con los datos recién guardados
        setEditData((prev: any) => ({
          ...updatedData,
          new_tracking_input: prev.new_tracking_input || "",
        }));
        
        // Actualizar también serviceDoc si existe
        if (serviceDoc) {
          setServiceDoc(updatedData);
        }
        
        // Actualizar el servicio en el contexto si está disponible
        // Esto asegura que los cambios se reflejen en toda la app
        console.log("✅ Datos guardados y actualizados correctamente:", updatedData);

        // Notificar a usuarios según su role cuando se actualiza un servicio
        const { sendLocalNotification } = await import("@/services/notifications");
        const { collection: col, query, where, getDocs } = await import("firebase/firestore");
        
        const notificationPromises = [];
        
        // 1. Notificar a todos los usuarios Admin cuando se actualiza un servicio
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
                "Servicio actualizado",
                "Un servicio ha sido actualizado en el sistema",
                {
                  type: "service_updated",
                  serviceId: String(service.id),
                  role: "Admin",
                },
                adminData.id
              )
            );
          }
        }
        
        // 2. Notificar al cliente propietario del servicio cuando se actualiza
        const serviceUserId = updatedData.user_id || service?.user_id;
        if (serviceUserId) {
          // Si es Admin actualizando, siempre notificar al cliente propietario
          // Si es Cliente actualizando su propio servicio, no notificar (evitar auto-notificación)
          if (userData?.role === "Admin" || userData?.id !== serviceUserId) {
            notificationPromises.push(
              sendLocalNotification(
                "Servicio actualizado",
                "Tu servicio ha sido actualizado",
                {
                  type: "service_updated",
                  serviceId: String(service.id),
                  role: "Cliente",
                },
                serviceUserId
              )
            );
          }
        }
        
        // Ejecutar todas las notificaciones en paralelo pero esperar a que terminen
        await Promise.all(notificationPromises);

        // Notificar a familiares autorizados SOLO cuando se agrega tracking
        if (trackingAdded) {
          if (updatedData.nip_rastreo) {
            const notifiedTokens = new Set<string>();

            // Procesar emails autorizados con tokens push guardados
            const authorizedEmails = updatedData.auth_list_email || [];
            for (const item of authorizedEmails) {
              const email = typeof item === "string" ? item : (item.email || "").toLowerCase();
              const pushToken = item.pushToken;
              
              if (email && pushToken && !notifiedTokens.has(pushToken)) {
                notifiedTokens.add(pushToken);
                
                // Buscar si existe un usuario con este email para guardar en historial
                try {
                  const userQuery = query(
                    col(db, "users"),
                    where("email", "==", email)
                  );
                  const userSnapshot = await getDocs(userQuery);
                  
                  let userId: string | undefined = undefined;
                  if (!userSnapshot.empty) {
                    userId = userSnapshot.docs[0].data().id;
                  }
                  
                  console.log("🔔 Notificando a familiar autorizado (email):", email, "Token:", pushToken);
                  await sendLocalNotification(
                    "Nueva actualización de rastreo",
                    "Se ha agregado una nueva actualización al traslado que sigues",
                    {
                      type: "tracking_added",
                      serviceId: String(service.id),
                      nip: updatedData.nip_rastreo,
                      role: "Familiar",
                    },
                    userId // Si tiene cuenta, guardar en historial; si no, solo notificación local
                  );
                } catch (error) {
                  console.warn("Error notificando a familiar autorizado por email:", error);
                }
              }
            }

            // Procesar teléfonos autorizados con tokens push guardados
            const authorizedPhones = updatedData.auth_list_phone || [];
            for (const item of authorizedPhones) {
              const phone = typeof item === "string" ? item : item.phone;
              const pushToken = item.pushToken;
              
              if (phone && pushToken && !notifiedTokens.has(pushToken)) {
                notifiedTokens.add(pushToken);
                
                // Buscar si existe un usuario con este teléfono para guardar en historial
                try {
                  const userQuery = query(
                    col(db, "users"),
                    where("phone", "==", phone)
                  );
                  const userSnapshot = await getDocs(userQuery);
                  
                  let userId: string | undefined = undefined;
                  if (!userSnapshot.empty) {
                    userId = userSnapshot.docs[0].data().id;
                  }
                  
                  console.log("🔔 Notificando a familiar autorizado (teléfono):", phone, "Token:", pushToken);
                  await sendLocalNotification(
                    "Nueva actualización de rastreo",
                    "Se ha agregado una nueva actualización al traslado que sigues",
                    {
                      type: "tracking_added",
                      serviceId: String(service.id),
                      nip: updatedData.nip_rastreo,
                      role: "Familiar",
                    },
                    userId // Si tiene cuenta, guardar en historial; si no, solo notificación local
                  );
                } catch (error) {
                  console.warn("Error notificando a familiar autorizado por teléfono:", error);
                }
              }
            }
          }
        }
      }
      
      setHasChanges(false);
      Toast.show({ type: "success", text2: t("ToastChangesSaved") });
    } catch (err: any) {
      console.error("Error guardando cambios:", err);
      Toast.show({ 
        type: "error", 
        text2: err?.message || t("ToastSaveError") 
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // ====== WHATSAPP TEMPLATE (fetch) ======
  const sendTemplate = async (phone: string) => {
    if (!phone?.trim()) {
      Toast.show({ type: "info", text2: t("ToastPhoneRequired") });
      return;
    }
    try {
      console.log("phone", phone);
      setSendingTpl(true);
      const resp = await fetch("https://be-mmsapp.onrender.com/send-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: phone,
          templateName: "hello_world",
        }),
      });
      
      // Leer la respuesta una sola vez
      const contentType = resp.headers.get("content-type");
      let responseData: any = null;
      
      if (contentType && contentType.includes("application/json")) {
        responseData = await resp.json();
      } else {
        const txt = await resp.text();
        if (txt) {
          try {
            responseData = JSON.parse(txt);
          } catch {
            responseData = { message: txt };
          }
        }
      }
      
      if (!resp.ok) {
        // Extraer mensaje de error de la estructura de respuesta
        let errorMessage = t("ToastTemplateError");
        
        if (responseData) {
          // Manejar diferentes estructuras de error
          if (responseData.error?.error?.message) {
            errorMessage = responseData.error.error.message;
          } else if (responseData.error?.message) {
            errorMessage = responseData.error.message;
          } else if (responseData.error && typeof responseData.error === "string") {
            errorMessage = responseData.error;
          } else if (responseData.message) {
            errorMessage = responseData.message;
          }
        }
        
        // Mensaje específico para errores de OAuth de Facebook/WhatsApp
        if (
          errorMessage.includes("Account not registered") ||
          errorMessage.includes("OAuthException") ||
          errorMessage.includes("133010")
        ) {
          errorMessage = t("ToastWhatsAppAccountNotRegistered") || 
            "La cuenta de WhatsApp no está registrada. Contacta al administrador.";
        }
        
        throw new Error(errorMessage);
      }
      
      Toast.show({ type: "success", text2: t("ToastTemplateSent") });
    } catch (e: any) {
      console.error("Error sending WhatsApp template:", e);
      
      // Extraer mensaje del error
      let errorMsg = t("ToastTemplateError");
      
      // Manejar diferentes formatos de error
      if (e?.message) {
        errorMsg = e.message;
      } else if (e?.error?.error?.message) {
        errorMsg = e.error.error.message;
      } else if (e?.error?.message) {
        errorMsg = e.error.message;
      } else if (typeof e === "string") {
        errorMsg = e;
      } else if (e?.toString) {
        // Intentar extraer del string del error
        const errorStr = e.toString();
        try {
          const parsed = JSON.parse(errorStr);
          if (parsed.error?.error?.message) {
            errorMsg = parsed.error.error.message;
          } else if (parsed.error?.message) {
            errorMsg = parsed.error.message;
          }
        } catch {
          errorMsg = errorStr;
        }
      }
      
      // Mensaje específico para errores de cuenta no registrada
      if (
        errorMsg.includes("Account not registered") ||
        errorMsg.includes("OAuthException") ||
        errorMsg.includes("133010")
      ) {
        errorMsg = t("ToastWhatsAppAccountNotRegistered") || 
          "La cuenta de WhatsApp no está registrada. Contacta al administrador.";
      }
      
      Toast.show({
        type: "error",
        text2: errorMsg,
      });
    } finally {
      setSendingTpl(false);
    }
  };

  // ====== UI ======
  if (loadingDoc) {
    return (
      <View style={tw`flex-1 items-center justify-center`}>
        <ActivityIndicator color={palette.icon} />
        <Text style={{ marginTop: 8, color: palette.text }}>
          {t("LoadingEllipsis")}
        </Text>
      </View>
    );
  }

  if (!service) {
    return (
      <View style={tw`flex-1 items-center justify-center`}>
        <Text>{t("ServiceNotFound")}</Text>
        <Button onPress={() => router.back()}>{t("Back")}</Button>
      </View>
    );
  }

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

      <View style={tw`flex-1`}>
        <ScrollView
          style={tw`flex-1`}
          contentContainerStyle={[tw`px-6`, { paddingBottom: 24 + 72 + insets.bottom }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >

         {/* Información general */}
        <View
          style={[
            scheme === "dark"
              ? tw`rounded-2xl py-6 px-5 mb-6 shadow-sm border border-white`
              : tw`rounded-2xl py-6 px-5 mb-6 shadow-sm border border-gray-500`,
          ]}
        >
          <Text style={tw`text-xl font-bold mb-3`}>{t("GeneralInfo")}</Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 mb-3 text-base`
                : tw`text-gray-800 mb-3 text-base`
            }
          >
            <Text style={tw`font-semibold`}>📍 {t("Origin")}:</Text>{" "}
            {editData.origen}
          </Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 mb-3 text-base`
                : tw`text-gray-800 mb-3 text-base`
            }
          >
            <Text style={tw`font-semibold`}>📍 {t("Destination")}:</Text>{" "}
            {editData.destino}
          </Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 mb-3 text-base`
                : tw`text-gray-800 mb-3 text-base`
            }
          >
            <Text style={tw`font-semibold`}>📅 {t("CollectionDate")}:</Text>{" "}
            {editData.fecha_recoleccion ? formatFechaToYMD(editData.fecha_recoleccion) : "—"}
          </Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 mb-3 text-base`
                : tw`text-gray-800 mb-3 text-base`
            }
          >
            <Text style={tw`font-semibold`}>📅 {t("DeliveryDate")}:</Text>{" "}
            {editData.fecha_entrega ? formatFechaToYMD(editData.fecha_entrega) : "—"}
          </Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 mb-3 text-base`
                : tw`text-gray-800 mb-3 text-base`
            }
          >
            <Text style={tw`font-semibold`}>📋 {t("Service")}:</Text>{" "}
            {getServiceLabel(editData.service)}
          </Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 mb-3 text-base`
                : tw`text-gray-800 mb-3 text-base`
            }
          >
            <Text style={tw`font-semibold`}>💰 {t("Cotizacion")}:</Text>{" "}
            {editData.cotizacion ? String(editData.cotizacion).trim() : "—"}
          </Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 mb-3 text-base`
                : tw`text-gray-800 mb-3 text-base`
            }
          >
            <Text style={tw`font-semibold`}>⏰ {t("Status")}:</Text>{" "}
            {getStatusLabel(editData.status)}
          </Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 mb-3 text-base`
                : tw`text-gray-800 mb-3 text-base`
            }
          >
            <Text style={tw`font-semibold`}>⛪ {t("MortuaryToDeliver")}:</Text>{" "}
            {editData.mortuary_name}
          </Text>
          <Text
            style={
              scheme === "dark"
                ? tw`text-gray-300 text-base`
                : tw`text-gray-800 text-base`
            }
          >
            <Text style={tw`font-semibold`}>✝️ {t("Deceased")}:</Text>{" "}
            {editData.nombre_finado}
          </Text>
          <TouchableOpacity
            style={tw`flex-row items-center mt-3`}
            onPress={async () => {
              const nip = editData.nip_rastreo ? String(editData.nip_rastreo).trim() : "";
              if (nip) {
                await Clipboard.setStringAsync(nip);
                Toast.show({ type: "success", text2: t("NipCopied") });
              }
            }}
            disabled={!editData.nip_rastreo || !String(editData.nip_rastreo).trim()}
            activeOpacity={0.7}
          >
            <Ionicons name="key-outline" size={18} color="#9ca3af" style={tw`mr-2`} />
            <Text
              style={
                scheme === "dark"
                  ? tw`text-gray-300 text-base flex-1`
                  : tw`text-gray-800 text-base flex-1`
              }
            >
              <Text style={tw`font-semibold`}>{t("NIP")}:</Text>{" "}
              {editData.nip_rastreo ? String(editData.nip_rastreo).trim() : "—"}
            </Text>
            <Ionicons name="copy-outline" size={18} color="#9ca3af" />
          </TouchableOpacity>
        </View>
        {role === "Cliente" &&
          (editData.status === "cotizado" || editData.status === "pendiente_confirmar") && (
          <Section title={t("RequestTransfer")}>
            <SliderConfirm
              label={t("RequestTransfer")}
              onConfirm={async () => {
                try {
                  const refDoc = doc(db, "services", String(service.id));
                  await updateDoc(refDoc, { status: "pendiente_confirmar" });
                  handleChange("status", "pendiente_confirmar");
                  Toast.show({
                    type: "success",
                    text2: t("ToastChangesSaved"),
                  });
                } catch {
                  Toast.show({
                    type: "error",
                    text2: t("ToastStatusUpdateFailed"),
                  });
                }
              }}
            />
          </Section>
        )}
        {/* Admin: Configuración rápida */}
        {role === "Admin" && (
          <Section title={t("AdminServiceConfig")}>
             {/* Selector de estatus (solo Admin) */}
            <View
              style={[
                tw`rounded-xl my-4`,
                { backgroundColor: scheme === "dark" ? "#fff" : palette.bgCard },
              ]}
            >
              <Text style={[tw`px-4 pt-4 pb-2 text-sm`, { color: "#6b7280" }]}>
                {t("ServiceStatus")}
              </Text>

              <View
                onLayout={(e) => setAnchorWidth(e.nativeEvent.layout.width)}
                style={[tw`px-4 pb-4`, { width: "100%" }]}
              >
                <Menu
                  visible={statusMenuVisible}
                  onDismiss={() => setStatusMenuVisible(false)}
                  contentStyle={{ width: anchorWidth }}
                  anchor={
                    <TouchableOpacity
                      onPress={() => setStatusMenuVisible(true)}
                      activeOpacity={0.8}
                      style={{
                        width: "100%",
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: "#d1d5db",
                        paddingHorizontal: 14,
                        height: 44,
                        justifyContent: "center",
                        backgroundColor: "transparent",
                      }}
                      accessibilityLabel={t("ServiceStatus")}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <Text
                          style={{
                            color: "#374151",
                            fontSize: 16,
                            fontWeight: "500",
                          }}
                        >
                          {getStatusLabel(editData?.status)}
                        </Text>
                        <Ionicons
                          name="chevron-down"
                          size={18}
                          color="#374151"
                          style={{
                            transform: [
                              { rotate: statusMenuVisible ? "180deg" : "0deg" },
                            ],
                          }}
                        />
                      </View>
                    </TouchableOpacity>
                  }
                  anchorPosition="bottom"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <Menu.Item
                      key={opt.value}
                      onPress={() => handleStatusChange(opt.value)}
                      title={t(opt.labelKey)}
                    />
                  ))}
                </Menu>
              </View>
            </View>
            
            <InputGroup>
              <EditableInput
                label={t("TitleMax15")}
                value={editData.titulo_servicio || ""}
                onChangeText={(v) => {
                  if (v.length <= 15) handleChange("titulo_servicio", v);
                }}
              />
              <View style={tw`px-4 py-3`}>
                <Text style={tw`text-gray-500 text-sm mb-1`}>
                  {t("QuoteCostMXN")}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <TextInput
                    value={cotizacionParsed.number}
                    onChangeText={(v) =>
                      handleChange("cotizacion", `${v} ${cotizacionParsed.currency}`)
                    }
                    keyboardType="numeric"
                    placeholder="0"
                    style={[
                      tw`text-base text-gray-900 flex-1`,
                      { paddingVertical: 4, paddingHorizontal: 0 },
                    ]}
                    placeholderTextColor="#999"
                  />
                  <View style={{ minWidth: 80 }}>
                    <Menu
                      key={`currency-${currencyMenuVisible}`}
                      visible={currencyMenuVisible}
                      onDismiss={() => setCurrencyMenuVisible(false)}
                      contentStyle={{ minWidth: 100 }}
                      anchor={
                        <TouchableOpacity
                          onPress={() => setCurrencyMenuVisible((v) => !v)}
                          activeOpacity={0.8}
                          style={{
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: "#d1d5db",
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            minWidth: 72,
                          }}
                        >
                          <Text style={{ color: "#374151", fontSize: 14, fontWeight: "500" }}>
                            {cotizacionParsed.currency}
                          </Text>
                          <Ionicons name="chevron-down" size={16} color="#6b7280" />
                        </TouchableOpacity>
                      }
                    >
                      {COTIZACION_CURRENCIES.map((curr) => (
                        <Menu.Item
                          key={curr}
                          onPress={() => {
                            handleChange(
                              "cotizacion",
                              `${cotizacionParsed.number} ${curr}`.trim()
                            );
                            setTimeout(() => setCurrencyMenuVisible(false), 0);
                          }}
                          title={curr}
                        />
                      ))}
                    </Menu>
                  </View>
                </View>
              </View>
            </InputGroup>

           
          </Section>
        )}

        {/* Contacto autorizado */}
        {/* <View
          style={[tw`rounded-2xl py-6 px-5 mb-6 shadow-sm border border-white`]}
        >
          <Text style={tw`text-xl font-bold mb-3`}>
            {t("AuthorizedSectionTitle")}
          </Text>
          <Text style={tw`text-gray-300 mb-3 text-base`}>
            <Text style={tw`font-semibold`}>👤 {t("NombreContacto")}:</Text>{" "}
            {editData.nombre_contacto ?? ""}
          </Text>
          <Text style={tw`text-gray-300 mb-3 text-base`}>
            <Text style={tw`font-semibold`}>👥 {t("NombreFamiliarRecibe")}:</Text>{" "}
            {editData.nombre_familiar_recibe ?? ""}
          </Text>
          <Text style={tw`text-gray-300 text-base`}>
            <Text style={tw`font-semibold`}>🔗 {t("Parentesco")}:</Text>{" "}
            {editData.parentesco ?? ""}
          </Text>
        </View> */}

        {/* Recolección */}
        <Section title={t("Collection")}>
          <InputGroup>
            <TouchableOpacity
              style={[
                tw`px-4 py-3`,
                {
                  borderBottomWidth: 1,
                  borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                },
              ]}
              onPress={() => {
                if (timePickerField !== null) {
                  setTimePickerField(null);
                }
                if (Platform.OS === "ios" && showDatePicker) {
                  setShowDatePicker(false);
                  return;
                }
                setTempDate(dateStringToDate(editData.fecha_recoleccion));
                setShowDatePicker(true);
              }}
            >
              <Text style={tw`text-gray-500 text-sm mb-1`}>{t("CollectionDate")}</Text>
              <Text style={tw`text-base text-gray-900`}>
                {editData.fecha_recoleccion ? formatFechaToYMD(editData.fecha_recoleccion) : t("SelectDate")}
              </Text>
            </TouchableOpacity>
            {showDatePicker && (
              <View style={tw`mt-3 pt-3 border border-gray-700 rounded-xl bg-black overflow-hidden`}>
                <DateTimePicker
                  value={tempDate}
                  mode="date"
                  display={Platform.OS === "android" ? "default" : "spinner"}
                  onChange={(event, d) => {
                    if (!d) {
                      if (Platform.OS === "android") setShowDatePicker(false);
                      return;
                    }

                    setTempDate(d);
                    handleChange("fecha_recoleccion", dateToYMDString(d));

                    if (Platform.OS === "android") {
                      setShowDatePicker(false);
                    }
                  }}
                  style={tw`mb-2`}
                  themeVariant="dark"
                  accentColor="#e8a598"
                />
              </View>
            )}
            <TouchableOpacity
              style={[
                tw`px-4 py-3`,
                {
                  borderBottomWidth: 1,
                  borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                },
              ]}
              onPress={() => {
                if (showDatePicker) {
                  setShowDatePicker(false);
                }
                if (Platform.OS === "ios" && timePickerField === "hora_desde") {
                  setTimePickerField(null);
                  return;
                }
                setTempTime(timeStringToDate(editData.hora_desde));
                setTimePickerField("hora_desde");
              }}
            >
              <Text style={tw`text-gray-500 text-sm mb-1`}>{t("TimeFrom")}</Text>
              <Text style={tw`text-base text-gray-900`}>
                {editData.hora_desde ? timeStringToAmPm(editData.hora_desde) : t("SelectTime")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                tw`px-4 py-3`,
                {
                  borderBottomWidth: 1,
                  borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                },
              ]}
              onPress={() => {
                if (showDatePicker) {
                  setShowDatePicker(false);
                }
                if (Platform.OS === "ios" && timePickerField === "hora_hasta") {
                  setTimePickerField(null);
                  return;
                }
                setTempTime(timeStringToDate(editData.hora_hasta));
                setTimePickerField("hora_hasta");
              }}
            >
              <Text style={tw`text-gray-500 text-sm mb-1`}>{t("TimeTo")}</Text>
              <Text style={tw`text-base text-gray-900`}>
                {editData.hora_hasta ? timeStringToAmPm(editData.hora_hasta) : t("SelectTime")}
              </Text>
            </TouchableOpacity>
            {timePickerField !== null && (
              <View style={tw`mt-3 pt-3 border border-gray-700 rounded-xl bg-black overflow-hidden`}>
                <DateTimePicker
                  value={tempTime}
                  mode="time"
                  display={Platform.OS === "android" ? "default" : "spinner"}
                  onChange={(event, d) => {
                    if (!d) {
                      if (Platform.OS === "android") setTimePickerField(null);
                      return;
                    }

                    setTempTime(d);
                    handleChange(timePickerField, dateToTimeString(d));

                    if (Platform.OS === "android") {
                      setTimePickerField(null);
                    }
                  }}
                  style={tw`mb-2`}
                  themeVariant="dark"
                  accentColor="#e8a598"
                />
              </View>
            )}
          </InputGroup>

          <Text
            style={
              scheme === "dark"
                ? tw`text-lg font-semibold mt-5 mb-3 text-gray-300`
                : tw`text-lg font-semibold mt-5 mb-3 text-gray-800`
            }
          >
            {t("CollectionSite")}
          </Text>

          <View style={tw`flex-row items-center mb-4`}>
            <TouchableOpacity
              style={tw`flex-row items-center mr-6`}
              onPress={() => handleChange("sitio", "sucursal")}
            >
              <Ionicons
                name={
                  editData.sitio === "sucursal"
                    ? "radio-button-on"
                    : "radio-button-off"
                }
                size={20}
                color="#942821"
              />
              <Text style={scheme === "dark" ? tw`ml-2 text-gray-300` : tw`ml-2 text-gray-800`}>
                {t("AtFuneralHome")}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={tw`flex-row items-center`}
              onPress={() => handleChange("sitio", "otro")}
            >
              <Ionicons
                name={
                  editData.sitio === "otro"
                    ? "radio-button-on"
                    : "radio-button-off"
                }
                size={20}
                color="#942821"
              />
              <Text style={scheme === "dark" ? tw`ml-2 text-gray-300` : tw`ml-2 text-gray-800`}>
                {t("OtherSite")}
              </Text>
            </TouchableOpacity>
          </View>

          {editData.sitio === "sucursal" ? (
            <InputGroup>
              <Menu
                visible={sucursalMenuVisible}
                onDismiss={() => setSucursalMenuVisible(false)}
                contentStyle={{ minWidth: 220 }}
                anchor={
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[
                      tw`px-4 py-3`,
                      {
                        borderBottomWidth: 1,
                        borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                      },
                    ]}
                    onPress={() => setSucursalMenuVisible((v) => !v)}
                  >
                    <Text style={tw`text-gray-500 text-sm mb-1`}>{t("FuneralBranch")}</Text>
                    <Text style={tw`text-base text-gray-900`}>
                      {editData.sucursal || t("SelectBranch")}
                    </Text>
                  </TouchableOpacity>
                }
                anchorPosition="bottom"
              >
                {(userData?.sucursales ?? []).length === 0 ? (
                  <Menu.Item
                    onPress={() => setTimeout(() => setSucursalMenuVisible(false), 0)}
                    title={t("SelectBranch")}
                    disabled
                  />
                ) : (
                  (userData?.sucursales ?? []).map((suc, idx) => {
                    const name =
                      (typeof suc === "object" && suc !== null && (suc as any).name) != null
                        ? String((suc as any).name)
                        : String(suc ?? "");
                    return (
                      <Menu.Item
                        key={idx}
                        onPress={() => {
                          handleChange("sucursal", name);
                          setTimeout(() => setSucursalMenuVisible(false), 0);
                        }}
                        title={name || t("SelectBranch")}
                      />
                    );
                  })
                )}
              </Menu>
            </InputGroup>
          ) : (
            <InputGroup>
              <EditableInput
                label={t("AlternateAddress")}
                value={editData.direccion_alterna || ""}
                onChangeText={(v) => handleChange("direccion_alterna", v)}
                isLast
              />
            </InputGroup>
          )}
        </Section>

        {/* Finado */}
        <Section title={t("DeceasedSection")}>
          <InputGroup>
            <EditableInput
              label={t("NombreFinado")}
              value={editData.nombre_finado || ""}
              onChangeText={(v) => handleChange("nombre_finado", v)}
            />
          </InputGroup>
        </Section>

        {/* 🔁 Familiar Autorizado con canal Email/WhatsApp */}
        <Section title={t("AuthorizedSectionTitleWhatsApp")}>
          <AuthorizedContactsSection
            t={t}
            serviceId={String(service.id)}
            editData={editData}
            onChange={handleChange}
            sendTemplate={sendTemplate}
          />
        </Section>

        {/* Entrega */}
        <Section title={t("DeliverySectionTitle")}>
          <InputGroup>
            <TouchableOpacity
              style={[
                tw`px-4 py-3`,
                {
                  borderBottomWidth: 1,
                  borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                },
              ]}
              onPress={() => {
                if (showDatePicker) {
                  setShowDatePicker(false);
                }
                if (timePickerField !== null) {
                  setTimePickerField(null);
                }
                if (Platform.OS === "ios" && showDeliveryDatePicker) {
                  setShowDeliveryDatePicker(false);
                  return;
                }
                setTempDeliveryDate(dateStringToDate(editData.fecha_entrega));
                setShowDeliveryDatePicker(true);
              }}
            >
              <Text style={tw`text-gray-500 text-sm mb-1`}>{t("DeliveryDate")}</Text>
              <Text style={tw`text-base text-gray-900`}>
                {editData.fecha_entrega ? formatFechaToYMD(editData.fecha_entrega) : t("SelectDate")}
              </Text>
            </TouchableOpacity>
            {showDeliveryDatePicker && (
              <View style={tw`mt-3 pt-3 border border-gray-700 rounded-xl bg-black overflow-hidden`}>
                <DateTimePicker
                  value={tempDeliveryDate}
                  mode="date"
                  display={Platform.OS === "android" ? "default" : "spinner"}
                  onChange={(event, d) => {
                    if (!d) {
                      if (Platform.OS === "android") setShowDeliveryDatePicker(false);
                      return;
                    }

                    setTempDeliveryDate(d);
                    handleChange("fecha_entrega", dateToYMDString(d));

                    if (Platform.OS === "android") {
                      setShowDeliveryDatePicker(false);
                    }
                  }}
                  style={tw`mb-2`}
                  themeVariant="dark"
                  accentColor="#e8a598"
                />
              </View>
            )}
            <EditableInput
              label={t("NombreFamiliarRecibe")}
              value={editData.nombre_familiar_recibe ?? ""}
              onChangeText={(v) => handleChange("nombre_familiar_recibe", v)}
            />
            <EditableInput
              label={t("Parentesco")}
              value={editData.parentesco ?? ""}
              onChangeText={(v) => handleChange("parentesco", v)}
            />
            <EditableInput
              label={t("DirectorFunerario")}
              value={editData.director_funerario ?? ""}
              onChangeText={(v) => handleChange("director_funerario", v)}
            />
            <EditableInput
              label={t("FunerariaRecibe")}
              value={editData.mortuary_name ?? ""}
              onChangeText={(v) => handleChange("mortuary_name", v)}
            />
            <EditableInput
              label={t("CorreoDeLaFuneraria")}
              value={editData.email_funeraria ?? ""}
              onChangeText={(v) => handleChange("email_funeraria", v)}
              keyboardType="email-address"
              placeholder={
                principalSucursal?.user_email || principalSucursal?.email || ""
              }
            />
            <EditableInput
              label={t("TelefonoDeLaFuneraria")}
              value={editData.telefono_funeraria ?? ""}
              onChangeText={(v) => handleChange("telefono_funeraria", v)}
              keyboardType="phone-pad"
              placeholder={
                principalSucursal?.telefono_funeraria ||
                principalSucursal?.phone ||
                ""
              }
            />
            <EditableInput
              label={t("DireccionEntrega")}
              value={editData.direcion_entrega ?? ""}
              onChangeText={(v) => handleChange("direcion_entrega", v)}
            />
            <EditableInput
              label={t("Municipio")}
              value={editData.municipio ?? ""}
              onChangeText={(v) => handleChange("municipio", v)}
            />
            <EditableInput
              label={t("Estado")}
              value={editData.estado ?? ""}
              onChangeText={(v) => handleChange("estado", v)}
              isLast
            />
          </InputGroup>
        </Section>

        {/* Información */}
        <Section title={t("InfoSectionTitle")}>
          <InputGroup>
            <Menu
              visible={ataudMenuVisible}
              onDismiss={() => setAtaudMenuVisible(false)}
              contentStyle={{ minWidth: 260 }}
              anchor={
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[
                    tw`px-4 py-3`,
                    {
                      borderBottomWidth: 1,
                      borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                    },
                  ]}
                  onPress={() => setAtaudMenuVisible((v) => !v)}
                >
                  <Text style={tw`text-gray-500 text-sm mb-1`}>{t("TamanoAtaud")}</Text>
                  <Text style={tw`text-base text-gray-900`}>
                    {getAtaudLabel(editData.ataud)}
                  </Text>
                </TouchableOpacity>
              }
              anchorPosition="bottom"
            >
              {ATAUD_OPTIONS.map((opt) => (
                <Menu.Item
                  key={opt.value}
                  onPress={() => {
                    handleChange("ataud", opt.value);
                    setTimeout(() => setAtaudMenuVisible(false), 0);
                  }}
                  title={t(opt.labelKey)}
                />
              ))}
            </Menu>
            <EditableInput
              label={t("Notas")}
              value={editData.notas ?? ""}
              onChangeText={(v) => handleChange("notas", v)}
              multiline
              isLast
            />
          </InputGroup>
        </Section>

        {/* Documentos */}

        <Section title={t("Documents")}>
          <View style={tw`rounded-2xl bg-white p-4`}>
            {DOC_FIELDS.map((f) => {
              const urlFinal: string = editData[f.key] || "";
              const up = uploads[f.key];
              const uploading = Boolean(up?.uploading);
              const progressPct = Math.round((up?.progress || 0) * 100);
              const displayUrl = urlFinal || up?.localUri || "";
              const hasDoc = Boolean(displayUrl);
              const type = hasDoc ? guessType(displayUrl) : "other";

              return (
                <View
                  key={f.key}
                  style={[
                    tw`mb-4 pb-4`,
                    {
                      borderBottomWidth: 1,
                      borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                    },
                  ]}
                >
                  <Text style={tw`text-gray-700 font-semibold mb-2`}>
                    {t(f.labelKey)}
                  </Text>

                  {hasDoc ? (
                    <TouchableOpacity
                      onPress={() => setPreview({ url: displayUrl, type })}
                      activeOpacity={0.9}
                      style={{ minHeight: 48 }}
                    >
                      {type === "image" ? (
                        <Image
                          source={{ uri: displayUrl }}
                          style={{
                            width: "100%",
                            height: 180,
                            borderRadius: 10,
                            resizeMode: "cover",
                            backgroundColor: "#f3f4f6",
                          }}
                          onError={() =>
                            Toast.show({
                              type: "error",
                              text2: t("ToastPreviewImageError"),
                            })
                          }
                        />
                      ) : type === "pdf" ? (
                        <View
                          style={{
                            height: 56,
                            borderRadius: 10,
                            backgroundColor: "#f3f4f6",
                            alignItems: "center",
                            justifyContent: "center",
                            paddingHorizontal: 12,
                          }}
                        >
                          <Text style={{ color: "#374151", fontWeight: "600" }}>
                            {t("PDFLoadedTapToOpen")}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: "#6b7280",
                              fontSize: 12,
                              marginTop: 2,
                            }}
                          >
                            {displayUrl}
                          </Text>
                        </View>
                      ) : (
                        <Text style={tw`text-gray-500`}>
                          {t("DocLoadedTapToOpen")}
                        </Text>
                      )}
                    </TouchableOpacity>
                  ) : (
                    <Text style={tw`text-gray-500 mb-2`}>
                      {t("NoDocUploaded")}
                    </Text>
                  )}

                  {uploading && (
                    <View style={[tw`flex-row items-center mt-3`]}>
                      <ActivityIndicator color="#942821" />
                      <Text style={{ marginLeft: 8, color: "#374151" }}>
                        {t("UploadingPct", { pct: progressPct })}
                      </Text>
                    </View>
                  )}
                  {!!up?.error && (
                    <Text style={{ marginTop: 6, color: "#b91c1c" }}>
                      {up.error}
                    </Text>
                  )}

                  <View style={tw`flex-row mt-3`}>
                    <Button
                      mode="contained-tonal"
                      icon="upload"
                      onPress={() => pickAndUpload(f.key, f.labelKey)}
                      style={{ borderRadius: 10 }}
                      disabled={uploading}
                    >
                      {hasDoc ? t("Replace") : t("UploadDocument")}
                    </Button>

                    {urlFinal ? (
                      <Button
                        mode="text"
                        textColor="#6b7280"
                        onPress={async () => {
                          try {
                            const refDoc = doc(
                              db,
                              "services",
                              String(service.id)
                            );
                            await updateDoc(refDoc, { [f.key]: "" });
                            handleChange(f.key, "");
                            setUploads((prev) => {
                              const next = { ...prev };
                              delete next[f.key];
                              return next;
                            });
                            Toast.show({
                              type: "success",
                              text2: t("ToastRemovedDoc"),
                            });
                          } catch {
                            Toast.show({
                              type: "error",
                              text2: t("ToastRemoveDocError"),
                            });
                          }
                        }}
                      >
                        {t("Remove")}
                      </Button>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </Section>

        {/* 🔁 Rastreo - Actualizaciones del traslado (solo Admin) */}
        {role === "Admin" ? (
        <Section title={t("TrackingUpdates")}>
          <View
            style={[
              tw`rounded-xl border border-gray-300 overflow-hidden bg-white mb-4`,
              { shadowColor: "transparent" },
            ]}
          >
            <View style={[tw`px-4 py-3`]}>
              <Text style={tw`text-gray-500 text-sm mb-1`}>
                {t("AddTrackingUpdate")}
              </Text>

              <TextInput
                placeholder={t("WriteTrackingUpdate")}
                placeholderTextColor="#999"
                value={editData.new_tracking_input || ""}
                onChangeText={(v) => handleChange("new_tracking_input", v)}
                multiline
                style={tw`text-base text-gray-900`}
              />

              <Button
                mode="contained-tonal"
                style={{ marginTop: 12, borderRadius: 10 }}
                onPress={() => {
                  const txt = (editData.new_tracking_input || "").trim();
                  if (!txt) return;

                  const newEntry = {
                    date: new Date().toISOString(),
                    edit: false,
                    tracking_info: txt,
                  };

                  const updated = Array.isArray(editData.rastreo)
                    ? [...editData.rastreo, newEntry]
                    : [newEntry];

                  handleChange("rastreo", updated);
                  handleChange("new_tracking_input", "");
                }}
              >
                {t("Add")}
              </Button>
            </View>
          </View>

          {/* Listado de rastreo */}
          <View style={tw`rounded-xl bg-white p-4`}>
            {Array.isArray(editData.rastreo) && editData.rastreo.length > 0 ? (
              editData.rastreo.map((item: any, idx: number) => (
                <View
                  key={idx}
                  style={[
                    tw`mb-4 pb-4`,
                    {
                      borderBottomWidth: 1,
                      borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
                    },
                  ]}
                >
                  <Text style={tw`text-gray-700 font-semibold`}>
                    {t("Update")}
                  </Text>

                  <Text style={tw`text-gray-500 mt-1 text-sm`}>
                    {new Date(item.date).toLocaleString()}
                  </Text>

                  <Text style={tw`text-gray-800 mt-2`}>
                    {item.tracking_info}
                  </Text>

                  <Button
                    mode="text"
                    textColor="#b91c1c"
                    style={{ marginTop: 6 }}
                    onPress={() => {
                      const updated = editData.rastreo.filter(
                        (_: any, i: number) => i !== idx
                      );
                      handleChange("rastreo", updated);
                    }}
                  >
                    {t("Remove")}
                  </Button>
                </View>
              ))
            ) : (
              <Text style={tw`text-gray-500`}>{t("NoTrackingYet")}</Text>
            )}
            {role === "Admin" &&
            ((editData.status === "entregado" || showFinishedMsg) ||
              (editData.status !== "entregado" &&
                Array.isArray(editData.rastreo) &&
                editData.rastreo.length > 0)) ? (
              <Section title={t("FinalizeService")}>
                {editData.status !== "entregado" &&
                Array.isArray(editData.rastreo) &&
                editData.rastreo.length > 0 ? (
                  <SliderConfirm
                    label={t("SlideToFinish")}
                    onConfirm={async () => {
                      try {
                        const refDoc = doc(db, "services", String(service.id));
                        await updateDoc(refDoc, { status: "entregado" });

                        handleChange("status", "entregado");

                        // ✅ mostrar mensaje 5s y luego ocultar
                        setShowFinishedMsg(true);
                        if (finishMsgTimerRef.current)
                          clearTimeout(finishMsgTimerRef.current);
                        finishMsgTimerRef.current = setTimeout(() => {
                          setShowFinishedMsg(false);
                          finishMsgTimerRef.current = null;
                        }, 5000);

                        Toast.show({
                          type: "success",
                          text2: t("ServiceFinished"),
                        });
                      } catch {
                        Toast.show({
                          type: "error",
                          text2: t("ToastStatusUpdateFailed"),
                        });
                      }
                    }}
                  />
                ) : (
                  <View style={{ alignItems: "center", marginTop: 16 }}>
                    <Text
                      style={{
                        fontWeight: "700",
                        fontSize: 16,
                        color: "#16a34a",
                      }}
                    >
                      Servicio Finalizado
                    </Text>
                    <Text
                      style={{ marginTop: 6, fontSize: 12, color: "#6b7280" }}
                    >
                      sus cambios se guardaron con exito
                    </Text>
                  </View>
                )}
              </Section>
            ) : null}
          </View>
        </Section>
        ) : null}

        {/* Modal de preview (imagen o PDF) */}
        <Portal>
          <Modal
            visible={!!preview}
            onDismiss={() => setPreview(null)}
            contentContainerStyle={{
              backgroundColor: scheme === "dark" ? "#000" : "#fff",
              marginHorizontal: previewModalHorizontalMargin,
              marginBottom: 12,
              marginTop: 24,
              borderRadius: 16,
              overflow: "hidden",
            }}
          >
            <View style={{ height: previewModalHeight }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                }}
              >
                <Text
                  style={{
                    fontWeight: "700",
                    fontSize: 16,
                    color: scheme === "dark" ? "#d1d5db" : "#1f2937",
                  }}
                >
                  {t("Documents")}
                </Text>
                <Button
                  mode="text"
                  onPress={() => setPreview(null)}
                  textColor={scheme === "dark" ? "#d1d5db" : "#1f2937"}
                  icon="close"
                >
                  {t("Close")}
                </Button>
              </View>

              {preview?.type === "pdf" ? (
                <WebView
                  source={{ uri: preview.url }}
                  style={{ flex: 1, backgroundColor: "#000" }}
                  startInLoadingState
                  renderLoading={() => (
                    <View style={[tw`flex-1 items-center justify-center`]}>
                      <ActivityIndicator color="#fff" />
                      <Text style={{ color: "#fff", marginTop: 6 }}>
                        {t("LoadingEllipsis")}
                      </Text>
                    </View>
                  )}
                />
              ) : preview?.type === "image" ? (
                <Image
                  source={{ uri: preview.url }}
                  style={{
                    width: "100%",
                    height: "100%",
                    resizeMode: "contain",
                    backgroundColor: "#000",
                  }}
                  onError={() =>
                    Toast.show({
                      type: "error",
                      text2: t("ToastPreviewImageError"),
                    })
                  }
                />
              ) : (
                <View style={[tw`flex-1 items-center justify-center`]}>
                  <Text
                    style={{ color: scheme === "dark" ? "#d1d5db" : "#1f2937" }}
                  >
                    {t("PreviewNotAvailable")}
                  </Text>
                </View>
              )}
            </View>
          </Modal>
        </Portal>
        </ScrollView>

        {/* Botón Guardar fijo en la parte inferior */}
        <View
          style={[
            tw`px-6 pt-3 border-t border-gray-700`,
            {
              backgroundColor: palette.background,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <Button
            mode="contained"
            disabled={!hasChanges}
            loading={saving}
            onPress={handleSave}
            style={[
              tw`rounded-2xl py-1`,
              { backgroundColor: "#942821" },
            ]}
            labelStyle={{ fontSize: 16, fontWeight: "600" }}
            textColor="#fff"
          >
            {t("Save")}
          </Button>
        </View>
      </View>

      {/* Overlay: Guardando cambios (estatus u otros) */}
      {savingStatus && (
        <View style={overlayStyles.backdrop}>
          <View style={overlayStyles.card}>
            <ActivityIndicator color="#fff" />
            <Text style={overlayStyles.title}>{t("SavingOverlayTitle")}</Text>
            <Text style={overlayStyles.sub}>{t("SavingOverlaySub")}</Text>
          </View>
        </View>
      )}

      {/* Overlay: Subiendo documento… */}
      {anyUploading && (
        <View pointerEvents="none" style={overlayStyles.backdrop}>
          <View style={overlayStyles.card}>
            <ActivityIndicator color="#fff" />
            <Text style={{ color: "#fff", marginTop: 8, fontWeight: "600" }}>
              {t("UploadingOverlayTitle", { pct: globalPct })}
            </Text>
            <Text style={overlayStyles.sub}>{t("UploadingOverlaySub")}</Text>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/* --- COMPONENTES AUXILIARES --- */
const Section = ({ title, children, style }: any) => {
  const scheme = useColorScheme();
  return (
    <View style={[tw`mb-8`]}>
      <Text
        style={[
          scheme === "dark"
            ? tw`text-2xl font-bold my-3 text-gray-300`
            : tw`text-2xl font-bold my-3 text-gray-800`,
          style,
        ]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
};

const InputGroup = ({ children }: any) => (
  <View
    style={[
      tw`rounded-xl border border-gray-300 overflow-hidden bg-white`,
      { shadowColor: "transparent" },
    ]}
  >
    {children}
  </View>
);

const EditableInput = ({
  label,
  value,
  onChangeText,
  multiline = false,
  isLast = false,
  keyboardType = "default",
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
  isLast?: boolean;
  keyboardType?: any;
  placeholder?: string;
}) => {
  const scheme = useColorScheme();
  return (
    <View
      style={[
        tw`px-4 py-3`,
        !isLast && {
          borderBottomWidth: 1,
          borderBottomColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
        },
      ]}
    >
      <Text style={tw`text-gray-500 text-sm mb-1`}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        keyboardType={keyboardType}
        placeholder={placeholder}
        style={tw`text-base text-gray-900`}
        placeholderTextColor="#999"
      />
    </View>
  );
};

const overlayStyles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#1B2632",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 9999,
  },
  card: {
    backgroundColor: "#1B2632",
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: "center",
    minWidth: 220,
  },
  title: { color: "#fff", marginTop: 8, fontWeight: "600" },
  sub: { color: "#d1d5db", marginTop: 4, fontSize: 12 },
});

const SliderConfirm = ({
  label = "Desliza para finalizar",
  onConfirm,
}: {
  label?: string;
  onConfirm: () => void;
}) => {
  const scheme = useColorScheme();
  const trackWidth = 350;
  const thumbSize = 56;
  const maxTranslate = trackWidth - thumbSize;

  const translateX = useRef(new Animated.Value(0)).current;
  const [locked, setLocked] = useState(false);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !locked,
      onMoveShouldSetPanResponder: () => !locked,

      onPanResponderMove: (_, gesture) => {
        const next = Math.max(0, Math.min(gesture.dx, maxTranslate));
        translateX.setValue(next);
      },

      onPanResponderRelease: (_, gesture) => {
        const dx = Math.max(0, Math.min(gesture.dx, maxTranslate));

        if (dx >= maxTranslate * 0.9) {
          setLocked(true);
          Animated.timing(translateX, {
            toValue: maxTranslate,
            duration: 150,
            useNativeDriver: false,
          }).start(() => {
            onConfirm();
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: false,
          }).start();
        }
      },
    })
  ).current;

  return (
    <View style={{ alignItems: "center", marginTop: 16 }}>
      <View
        style={{
          width: trackWidth,
          height: thumbSize,
          backgroundColor: scheme === "dark" ? "#d1d5db" : "#1f2937",
          borderRadius: thumbSize / 2,
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <Text
          style={{
            position: "absolute",
            alignSelf: "center",
            color: "#6b7280",
            fontWeight: "600",
          }}
        >
          {label}
        </Text>

        <Animated.View
          {...panResponder.panHandlers}
          style={{
            transform: [{ translateX }],
            width: thumbSize,
            height: thumbSize,
            borderRadius: thumbSize / 2,
            backgroundColor: "#942821",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="chevron-forward" size={28} color="#fff" />
        </Animated.View>
      </View>
    </View>
  );
};
