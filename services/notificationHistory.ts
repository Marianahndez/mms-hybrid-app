// services/notificationHistory.ts
import {
  collection,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getDocs,
  doc,
  updateDoc,
  serverTimestamp,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "./firebase";
import type { NotificationData } from "./notifications";

const PAGE_SIZE = 20;

export interface NotificationRecord {
  id?: string;
  // Nuevo esquema
  for?: string;
  service_id?: string;
  track_id?: string;
  timestamp?: number;
  dateCreated?: string;
  createdAt?: any; // Puede ser string ("2:15 PM") o Timestamp legado
  // Campos legado / compatibilidad
  userId?: string;
  title: string;
  body: string;
  type?: NotificationData["type"];
  serviceId?: string; // normalizado para consumo en UI
  nip?: string;
  read: boolean;
  clickedAt?: any; // Timestamp cuando se hace click
}

function normalizeNotification(
  id: string,
  data: Record<string, any>
): NotificationRecord {
  const normalizedServiceId = data.service_id || data.serviceId;
  const normalizedTrackId = data.track_id || data.nip;
  const normalizedFor = data.for || data.userId;

  return {
    id,
    ...data,
    for: normalizedFor,
    userId: data.userId || normalizedFor,
    service_id: data.service_id || normalizedServiceId,
    serviceId: normalizedServiceId,
    track_id: data.track_id || normalizedTrackId,
    nip: data.nip || normalizedTrackId,
    read: Boolean(data.read),
  } as NotificationRecord;
}

/**
 * Guarda una notificación en el historial del usuario
 */
export async function saveNotificationToHistory(
  userId: string,
  title: string,
  body: string,
  data: NotificationData
): Promise<string | null> {
  try {
    // Construir el registro sin campos undefined (Firestore no los permite)
    const notificationRecord: any = {
      // Estructura nueva solicitada
      for: userId,
      title,
      body,
      timestamp: Date.now(),
      dateCreated: new Date().toLocaleDateString("es-MX"),
      createdAt: new Date().toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }),
      // Campos de compatibilidad
      userId,
      type: data.type,
      read: false,
      createdAtTs: serverTimestamp(),
    };

    // Solo agregar serviceId si existe
    if (data.serviceId) {
      notificationRecord.service_id = data.serviceId;
      notificationRecord.serviceId = data.serviceId;
    }

    // Solo agregar nip si existe
    if (data.nip) {
      notificationRecord.track_id = data.nip;
      notificationRecord.nip = data.nip;
    }

    const docRef = await addDoc(
      collection(db, "notifications"),
      notificationRecord
    );

    console.log("✅ Notificación guardada en historial:", docRef.id);
    return docRef.id;
  } catch (error) {
    console.error("❌ Error guardando notificación en historial:", error);
    // No lanzar el error para evitar que rompa el flujo de notificaciones
    return null;
  }
}

/**
 * Resultado paginado de notificaciones
 */
export interface GetNotificationsResult {
  notifications: NotificationRecord[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

/**
 * Obtiene notificaciones paginadas (20 en 20).
 * Para Admin: retorna todas; para Cliente: solo donde userId coincide.
 * @param userId - ID del usuario
 * @param userRole - "Admin" | otro
 * @param options - limit (default 20) y cursor para siguiente página
 */
export async function getUserNotificationsPaginated(
  userId: string,
  userRole?: string,
  options?: {
    pageSize?: number;
    startAfterDoc?: DocumentSnapshot | QueryDocumentSnapshot | null;
  }
): Promise<GetNotificationsResult> {
  const pageSize = options?.pageSize ?? PAGE_SIZE;

  try {
    const coll = collection(db, "notifications");
    const startAfterDoc = options?.startAfterDoc ?? null;

    // Query principal con estructura nueva (timestamp + for)
    let snapshot;
    try {
      snapshot =
        userRole === "Admin"
          ? await getDocs(
              startAfterDoc
                ? query(
                    coll,
                    orderBy("timestamp", "desc"),
                    startAfter(startAfterDoc),
                    limit(pageSize)
                  )
                : query(coll, orderBy("timestamp", "desc"), limit(pageSize))
            )
          : await getDocs(
              startAfterDoc
                ? query(
                    coll,
                    where("for", "==", userId),
                    orderBy("timestamp", "desc"),
                    startAfter(startAfterDoc),
                    limit(pageSize)
                  )
                : query(
                    coll,
                    where("for", "==", userId),
                    orderBy("timestamp", "desc"),
                    limit(pageSize)
                  )
            );
    } catch {
      // Fallback de compatibilidad para documentos legados
      try {
        snapshot =
          userRole === "Admin"
            ? await getDocs(
                startAfterDoc
                  ? query(
                      coll,
                      orderBy("createdAtTs", "desc"),
                      startAfter(startAfterDoc),
                      limit(pageSize)
                    )
                  : query(coll, orderBy("createdAtTs", "desc"), limit(pageSize))
              )
            : await getDocs(
                startAfterDoc
                  ? query(
                      coll,
                      where("userId", "==", userId),
                      orderBy("createdAtTs", "desc"),
                      startAfter(startAfterDoc),
                      limit(pageSize)
                    )
                  : query(
                      coll,
                      where("userId", "==", userId),
                      orderBy("createdAtTs", "desc"),
                      limit(pageSize)
                    )
              );
      } catch {
        snapshot =
          userRole === "Admin"
            ? await getDocs(
                startAfterDoc
                  ? query(
                      coll,
                      orderBy("createdAt", "desc"),
                      startAfter(startAfterDoc),
                      limit(pageSize)
                    )
                  : query(coll, orderBy("createdAt", "desc"), limit(pageSize))
              )
            : await getDocs(
                startAfterDoc
                  ? query(
                      coll,
                      where("userId", "==", userId),
                      orderBy("createdAt", "desc"),
                      startAfter(startAfterDoc),
                      limit(pageSize)
                    )
                  : query(
                      coll,
                      where("userId", "==", userId),
                      orderBy("createdAt", "desc"),
                      limit(pageSize)
                    )
              );
      }
    }

    const notifications = snapshot.docs.map((d) =>
      normalizeNotification(d.id, d.data() as Record<string, any>)
    );
    const lastDoc =
      snapshot.docs.length > 0
        ? snapshot.docs[snapshot.docs.length - 1]
        : null;
    const hasMore = snapshot.docs.length === pageSize;

    return { notifications, lastDoc, hasMore };
  } catch (error) {
    console.error("❌ Error obteniendo notificaciones paginadas:", error);
    return { notifications: [], lastDoc: null, hasMore: false };
  }
}

/**
 * Obtiene todas las notificaciones de un usuario (sin paginación, para compatibilidad).
 * Para Admin: retorna todas las notificaciones
 * Para Cliente: retorna solo las notificaciones donde userId coincide
 */
export async function getUserNotifications(
  userId: string,
  userRole?: string
): Promise<NotificationRecord[]> {
  const all: NotificationRecord[] = [];
  let lastDoc: QueryDocumentSnapshot | null = null;

  do {
    const result = await getUserNotificationsPaginated(userId, userRole, {
      pageSize: PAGE_SIZE,
      startAfterDoc: lastDoc ?? undefined,
    });
    all.push(...result.notifications);
    lastDoc = result.lastDoc;
    if (!result.hasMore) break;
  } while (lastDoc);

  return all;
}

/**
 * Marca una notificación como leída
 */
export async function markNotificationAsRead(
  notificationId: string
): Promise<void> {
  try {
    const notificationRef = doc(db, "notifications", notificationId);
    await updateDoc(notificationRef, {
      read: true,
      clickedAt: serverTimestamp(),
    });
    console.log("✅ Notificación marcada como leída:", notificationId);
  } catch (error) {
    console.error("❌ Error marcando notificación como leída:", error);
  }
}

/**
 * Obtiene el conteo de notificaciones no leídas de un usuario
 * Para Admin: cuenta todas las notificaciones no leídas
 * Para Cliente: cuenta solo sus notificaciones no leídas
 */
export async function getUnreadNotificationCount(
  userId: string,
  userRole?: string
): Promise<number> {
  try {
    let notificationsQuery;
    
    if (userRole === "Admin") {
      // Admin cuenta todas las notificaciones no leídas
      notificationsQuery = query(
        collection(db, "notifications"),
        where("read", "==", false)
      );
    } else {
      // Cliente cuenta solo sus notificaciones no leídas
      notificationsQuery = query(
        collection(db, "notifications"),
        where("for", "==", userId),
        where("read", "==", false)
      );
    }

    const snapshot = await getDocs(notificationsQuery);
    return snapshot.size;
  } catch (error) {
    console.error("❌ Error obteniendo conteo de notificaciones no leídas:", error);
    return 0;
  }
}
