import { getFunctions, httpsCallable } from "firebase/functions";
import { app } from "@/services/firebase";

type SendTplArgs = { phone: string; templateName?: string; langCode?: string };

export async function sendWhatsAppTemplateClient(args: SendTplArgs) {
  const functions = getFunctions(app, "us-central1"); // SIEMPRE PROD
  const callable = httpsCallable(functions, "sendWhatsAppTemplate");

  if (!args?.phone) throw new Error("Falta phone en argumentos del cliente");

  const payload = {
    messaging_product: "whatsapp",
    to: String(args.phone).replace(/\D/g, ""),
    type: "template",
    template: { name: "hello_world", language: { code: "en_US" } },
  };

  // Logs útiles en la consola de Expo
  console.log("[sendWhatsAppTemplate][CLIENT] →", payload);

  const res = await callable(payload);
  console.log("[sendWhatsAppTemplate][CLIENT] ←", res.data);
  return res.data;
}
