import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import * as Localization from "expo-localization";

import es from "../locales/es.json";
import en from "../locales/en.json";

const deviceLang =
  Localization.locales && Localization.locales.length > 0
    ? Localization.locales[0].languageCode
    : "es";

i18n.use(initReactI18next).init({
  compatibilityJSON: "v3",
  lng: deviceLang === "es" ? "es" : "en",
  fallbackLng: "es",
  resources: {
    es: { translation: es },
    en: { translation: en },
  },
  interpolation: { escapeValue: false },
});

export default i18n;
