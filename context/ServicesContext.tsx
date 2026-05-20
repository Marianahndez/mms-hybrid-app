import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  collection,
  query,
  where,
  orderBy,
  limit as fsLimit,
  onSnapshot,
  startAfter,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  QueryConstraint,
  DocumentData,
  QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/services/firebase";
import { useUser } from "@/context/UserContext";

// ============================
// TYPES
// ============================

export type StatusKey =
  | "all"
  | "entregado"
  | "transito_mx"
  | "pendiente_cotizar"
  | "cotizado"
  | "pendiente_confirmar"
  | "confirmado"
  | "recoger_hoy"
  | "transito_usa";

export type Service = any;

type RefreshOpts = { silent?: boolean };

type Ctx = {
  items: Service[];
  filtered: Service[];
  loading: boolean;
  loadingMore: boolean;
  refreshing: boolean;
  error: Error | null;
  hasNext: boolean;

  status: StatusKey;
  setStatus: (s: StatusKey) => void;
  search: string;
  setSearch: (q: string) => void;

  refresh: (opts?: RefreshOpts) => void;
  loadMore: () => Promise<void>;
  addService: (payload: Partial<Service>) => Promise<string>;
  updateService: (id: string, changes: Partial<Service>) => Promise<void>;
  deleteService: (id: string) => Promise<void>;

  // 🆕 TRACKING
  getAllServicesForTracking: () => Promise<Service[]>;
};

const ServicesContext = createContext<Ctx | null>(null);

const WINDOW_SIZE = 20;

// ============================
// PROVIDER
// ============================

export function ServicesProvider({ children }: { children: React.ReactNode }) {
  const { userData } = useUser();

  const [status, setStatus] = useState<StatusKey>("all");
  const [search, setSearch] = useState("");

  const [items, setItems] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [hasNext, setHasNext] = useState(true);

  const lastDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  // ============================
  // BASE CONSTRAINTS (HOME)
  // ============================

  const baseConstraints = useMemo<QueryConstraint[]>(() => {
    const cs: QueryConstraint[] = [
      orderBy("timestamp", "desc"),
      fsLimit(WINDOW_SIZE),
    ];

    if (status !== "all") {
      cs.unshift(where("status", "==", status));
    }

    if (userData && userData.role !== "Admin" && userData.id) {
      cs.unshift(where("user_id", "==", userData.id));
    }

    return cs;
  }, [status, userData]);

  const makeQuery = useCallback(
    (useCursor: boolean) => {
      const colRef = collection(db, "services");
      const cs = [...baseConstraints];

      if (useCursor && lastDocRef.current) {
        const i = cs.findIndex(
          (x: any) => x.type === "limit" || x._queryConstraintsType === "limit"
        );
        if (i >= 0) cs.splice(i, 0, startAfter(lastDocRef.current));
        else cs.push(startAfter(lastDocRef.current));
      }

      return query(colRef, ...cs);
    },
    [baseConstraints]
  );

  // ============================
  // REALTIME WINDOW (HOME)
  // ============================

  const subscribeWindow = useCallback(() => {
    unsubRef.current?.();
    setLoading(true);
    setError(null);

    const q = makeQuery(false);

    unsubRef.current = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as Service[];

        setItems((prev) => {
          const prevExtra = prev.slice(WINDOW_SIZE);
          return [...rows, ...prevExtra];
        });

        lastDocRef.current = snap.docs.at(-1) ?? null;
        setHasNext(snap.docs.length === WINDOW_SIZE);
        setLoading(false);
        setRefreshing(false);
      },
      (err) => {
        setError(err as any);
        setLoading(false);
        setRefreshing(false);
        if ((err as any)?.code === "failed-precondition") {
          setHasNext(false);
        }
      }
    );
  }, [makeQuery]);

  useEffect(() => {
    subscribeWindow();
    return () => unsubRef.current?.();
  }, [subscribeWindow]);

  const refresh = useCallback(
    (opts?: RefreshOpts) => {
      if (!opts?.silent) setRefreshing(true);
      lastDocRef.current = null;
      subscribeWindow();
    },
    [subscribeWindow]
  );

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasNext) return;

    try {
      setLoadingMore(true);
      const q = makeQuery(true);
      const snap = await getDocs(q);

      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      })) as Service[];

      setItems((prev) => [...prev, ...rows]);
      lastDocRef.current = snap.docs.at(-1) ?? lastDocRef.current;
      setHasNext(snap.docs.length === WINDOW_SIZE);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, hasNext, makeQuery]);

  // ============================
  // LOCAL SEARCH
  // ============================

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;

    return items.filter((it: any) => {
      return (
        (it.origen ?? "").toLowerCase().includes(q) ||
        (it.destino ?? "").toLowerCase().includes(q) ||
        (it.status ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, search]);

  // ============================
  // 🆕 TRACKING (FULL DATASET)
  // ============================

  const getAllServicesForTracking = useCallback(async () => {
    if (!userData) return [];

    const colRef = collection(db, "services");

    const q =
      userData.role === "Admin"
        ? query(colRef, orderBy("timestamp", "desc"))
        : query(
            colRef,
            where("user_id", "==", userData.id),
            orderBy("timestamp", "desc")
          );

    const snap = await getDocs(q);

    return snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as Service[];
  }, [userData]);

  // ============================
  // WRITE HELPERS
  // ============================

  async function addService(payload: Partial<Service>) {
    const ref = await addDoc(collection(db, "services"), {
      ...payload,
      timestamp: serverTimestamp(),
    });
    return ref.id;
  }

  async function updateService(id: string, changes: Partial<Service>) {
    await updateDoc(doc(db, "services", id), changes);
  }

  async function deleteService(id: string) {
    await deleteDoc(doc(db, "services", id));
  }

  const value: Ctx = {
    items,
    filtered,
    loading,
    loadingMore,
    refreshing,
    error,
    hasNext,
    status,
    setStatus,
    search,
    setSearch,
    refresh,
    loadMore,
    addService,
    updateService,
    deleteService,
    getAllServicesForTracking,
  };

  return (
    <ServicesContext.Provider value={value}>
      {children}
    </ServicesContext.Provider>
  );
}

export function useServices() {
  const ctx = useContext(ServicesContext);
  if (!ctx)
    throw new Error("useServices must be used inside <ServicesProvider>");
  return ctx;
}
