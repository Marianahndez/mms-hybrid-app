// src/hooks/useFirestoreCollection.ts
import { useEffect, useMemo, useState } from "react";
import {
  collection,
  onSnapshot,
  query as fsQuery,
  QueryConstraint,
  FirestoreError,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export function useFirestoreCollection<T = any>(
  path: string,
  constraints: QueryConstraint[] = []
) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  const q = useMemo(() => {
    const colRef = collection(db, path);
    return constraints.length ? fsQuery(colRef, ...constraints) : colRef;
  }, [path, JSON.stringify(constraints)]);

  useEffect(() => {
    setLoading(true);
    const unsub = onSnapshot(
      q as any,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as T[];
        setData(items);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [q]);

  return { data, loading, error };
}
