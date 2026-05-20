// hooks/useTrackingNotifications.ts
import { useEffect, useRef } from "react";
import { doc, onSnapshot, Unsubscribe } from "firebase/firestore";
import { db } from "@/services/firebase";
import { useUser } from "@/context/UserContext";
import { sendLocalNotification, type NotificationData } from "@/services/notifications";
import { collection, query, where, getDocs } from "firebase/firestore";

/**
 * Hook que escucha cambios en tracking de servicios donde el usuario es familiar autorizado
 */
export function useTrackingNotifications() {
  const { userData } = useUser();
  const unsubscribeRefs = useRef<Unsubscribe[]>([]);
  const previousTrackingCountsRef = useRef<Map<string, number>>(new Map());
  const isInitialLoadRef = useRef<Map<string, boolean>>(new Map());
  const isSettingUpRef = useRef<boolean>(false);

  useEffect(() => {
    if ((!userData?.email && !userData?.phone) || isSettingUpRef.current) return;
    
    isSettingUpRef.current = true;

    // Buscar servicios donde el usuario es familiar autorizado
    const findAuthorizedServices = async () => {
      try {
        const servicesQuery = query(collection(db, "services"));
        const servicesSnapshot = await getDocs(servicesQuery);

        const authorizedServices: Array<{ id: string; nip: string }> = [];

        servicesSnapshot.forEach((docSnap) => {
          const serviceData = docSnap.data();
          const authEmails = (serviceData.auth_list_email || []).map((item: any) =>
            typeof item === "string" ? item : item.email
          );
          const authPhones = (serviceData.auth_list_phone || []).map((item: any) =>
            typeof item === "string" ? item : item.phone
          );

          const userEmail = (userData.email || "").toLowerCase();
          const userPhone = userData.phone || "";

          const isAuthorized =
            authEmails.some((email) => email.toLowerCase() === userEmail) ||
            authPhones.some((phone) => phone === userPhone);

          if (isAuthorized && serviceData.nip_rastreo) {
            authorizedServices.push({
              id: docSnap.id,
              nip: serviceData.nip_rastreo,
            });
          }
        });

        // Limpiar listeners anteriores
        unsubscribeRefs.current.forEach((unsub) => unsub());
        unsubscribeRefs.current = [];
        previousTrackingCountsRef.current.clear();
        isInitialLoadRef.current.clear();

        // Configurar listeners para cada servicio autorizado
        authorizedServices.forEach(({ id, nip }) => {
          const serviceRef = doc(db, "services", id);
          
          // Marcar como carga inicial para este servicio
          isInitialLoadRef.current.set(id, true);
          
          // Obtener el conteo inicial de tracking
          const initialDoc = servicesSnapshot.docs.find((d) => d.id === id);
          if (initialDoc) {
            const initialData = initialDoc.data();
            const initialTrackingCount = Array.isArray(initialData.rastreo)
              ? initialData.rastreo.length
              : 0;
            previousTrackingCountsRef.current.set(id, initialTrackingCount);
          }
          
          const unsubscribe = onSnapshot(
            serviceRef,
            (snapshot) => {
              if (snapshot.exists()) {
                const serviceData = snapshot.data();
                const currentTrackingCount = Array.isArray(serviceData.rastreo)
                  ? serviceData.rastreo.length
                  : 0;

                const previousCount =
                  previousTrackingCountsRef.current.get(id) || 0;
                const isInitialLoad = isInitialLoadRef.current.get(id) || false;

                // En la primera carga, solo actualizar el contador sin notificar
                if (isInitialLoad) {
                  previousTrackingCountsRef.current.set(id, currentTrackingCount);
                  isInitialLoadRef.current.set(id, false);
                  console.log(`📋 Carga inicial tracking servicio ${id}: ${currentTrackingCount} tracking existentes`);
                  return; // No enviar notificaciones en la carga inicial
                }

                // Si se agregó nuevo tracking después de la carga inicial
                if (currentTrackingCount > previousCount) {
                  previousTrackingCountsRef.current.set(id, currentTrackingCount);

                  console.log(`🔔 Nuevo tracking detectado en servicio ${id}`);
                  // Obtener userId del usuario actual para guardar en historial
                  const currentUserId = userData?.id || "";
                  // Usar setTimeout para evitar ejecuciones síncronas que puedan causar loops
                  setTimeout(() => {
                    sendLocalNotification(
                      "Nueva actualización de rastreo",
                      "Se ha agregado una nueva actualización al servicio que sigues",
                      {
                        type: "tracking_added",
                        serviceId: id,
                        nip,
                        role: "Familiar",
                      },
                      currentUserId
                    );
                  }, 100);
                } else if (currentTrackingCount !== previousCount) {
                  // Actualizar contador si cambió (aunque sea hacia abajo, no debería pasar)
                  previousTrackingCountsRef.current.set(id, currentTrackingCount);
                }
              }
            },
            (error) => {
              console.error(
                `Error en listener de tracking para servicio ${id}:`,
                error
              );
            }
          );

          unsubscribeRefs.current.push(unsubscribe);
        });
      } catch (error) {
        console.error("Error buscando servicios autorizados:", error);
      }
    };

    findAuthorizedServices();

    return () => {
      isSettingUpRef.current = false;
      unsubscribeRefs.current.forEach((unsub) => unsub());
      unsubscribeRefs.current = [];
      previousTrackingCountsRef.current.clear();
      isInitialLoadRef.current.clear();
    };
  }, [userData?.email, userData?.phone, userData?.id]);
}
