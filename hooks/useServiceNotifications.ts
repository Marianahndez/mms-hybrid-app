// hooks/useServiceNotifications.ts
import { useEffect, useRef } from "react";
import { collection, query, where, onSnapshot, Unsubscribe } from "firebase/firestore";
import { db } from "@/services/firebase";
import { useUser } from "@/context/UserContext";
import { sendLocalNotification, type NotificationData } from "@/services/notifications";

/**
 * Hook que escucha cambios en servicios y envía notificaciones locales
 * según el rol del usuario
 */
export function useServiceNotifications() {
  const { userData } = useUser();
  const unsubscribeRef = useRef<Unsubscribe | null>(null);
  const previousServicesRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef<boolean>(true);
  const previousTrackingCountsRef = useRef<Map<string, number>>(new Map());
  const isSettingUpRef = useRef<boolean>(false);

  useEffect(() => {
    if (!userData?.id || isSettingUpRef.current) return;
    
    isSettingUpRef.current = true;

    // Limpiar listener anterior
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }

    // Resetear bandera de carga inicial cuando cambia el usuario
    isInitialLoadRef.current = true;
    previousServicesRef.current.clear();
    previousTrackingCountsRef.current.clear();

    // Configurar listener según el rol
    if (userData.role === "Admin") {
      // Admin: escuchar todos los servicios
      const servicesQuery = query(collection(db, "services"));

      unsubscribeRef.current = onSnapshot(
        servicesQuery,
        (snapshot) => {
          // En la primera carga, marcar todos los servicios existentes sin notificar
          if (isInitialLoadRef.current) {
            snapshot.docs.forEach((doc) => {
              previousServicesRef.current.add(doc.id);
            });
            isInitialLoadRef.current = false;
            console.log("📋 Carga inicial: servicios existentes marcados, sin notificaciones");
            return; // No enviar notificaciones en la carga inicial
          }

          // Solo procesar cambios después de la carga inicial
          snapshot.docChanges().forEach((change) => {
            if (change.type === "added") {
              const serviceId = change.doc.id;
              
              // Solo notificar si es un servicio realmente nuevo (no estaba en la lista anterior)
              if (!previousServicesRef.current.has(serviceId)) {
                previousServicesRef.current.add(serviceId);
                
                console.log("🔔 Nuevo servicio detectado:", serviceId);
                // Usar setTimeout para evitar ejecuciones síncronas que puedan causar loops
                setTimeout(() => {
                  sendLocalNotification(
                    "Nuevo servicio registrado",
                    "Se ha registrado un nuevo servicio en el sistema",
                    {
                      type: "new_service",
                      serviceId,
                      role: "Admin",
                    },
                    userData.id
                  );
                }, 100);
              }
            }
          });
        },
        (error) => {
          console.error("Error en listener de servicios para Admin:", error);
        }
      );
    } else if (userData.role === "Cliente") {
      // Cliente: escuchar cambios en sus servicios
      const clientServicesQuery = query(
        collection(db, "services"),
        where("user_id", "==", userData.id)
      );

      unsubscribeRef.current = onSnapshot(
        clientServicesQuery,
        (snapshot) => {
          // En la primera carga, marcar todos los servicios existentes y sus conteos de tracking
          if (isInitialLoadRef.current) {
            snapshot.docs.forEach((doc) => {
              const serviceData = doc.data();
              previousServicesRef.current.add(doc.id);
              const trackingCount = Array.isArray(serviceData.rastreo)
                ? serviceData.rastreo.length
                : 0;
              previousTrackingCountsRef.current.set(doc.id, trackingCount);
            });
            isInitialLoadRef.current = false;
            console.log("📋 Carga inicial Cliente: servicios existentes marcados, sin notificaciones");
            return; // No enviar notificaciones en la carga inicial
          }

          // Solo procesar cambios después de la carga inicial
          snapshot.docChanges().forEach((change) => {
            if (change.type === "modified") {
              const serviceId = change.doc.id;
              const serviceData = change.doc.data();
              
              // Verificar si el cambio es por tracking (no notificar aquí, se maneja en useTrackingNotifications)
              const currentTrackingCount = Array.isArray(serviceData.rastreo)
                ? serviceData.rastreo.length
                : 0;
              const previousTrackingCount =
                previousTrackingCountsRef.current.get(serviceId) || 0;

              // Si solo cambió el tracking, no notificar aquí
              if (currentTrackingCount !== previousTrackingCount) {
                previousTrackingCountsRef.current.set(serviceId, currentTrackingCount);
                // El tracking se maneja en useTrackingNotifications, no notificar aquí
                return;
              }

              // Notificar solo si hay cambios significativos (no tracking)
              console.log("🔔 Servicio actualizado (Cliente):", serviceId);
              // Usar setTimeout para evitar ejecuciones síncronas que puedan causar loops
              setTimeout(() => {
                sendLocalNotification(
                  "Servicio actualizado",
                  "Tu servicio ha sido actualizado",
                  {
                    type: "service_updated",
                    serviceId,
                    role: "Cliente",
                  },
                  userData.id
                );
              }, 100);
            }
          });
        },
        (error) => {
          console.error("Error en listener de servicios para Cliente:", error);
        }
      );
    }

    return () => {
      isSettingUpRef.current = false;
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, [userData?.id, userData?.role]);
}
