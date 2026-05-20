import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { auth, db } from "@/services/firebase";
import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  Unsubscribe,
} from "firebase/firestore";
import Toast from "react-native-toast-message";

interface UserData {
  id: string;
  email: string;
  role?: string;
  name?: string;
  phone?: string;
  mortuary_name?: string;
  address?: string;
  address2?: string;
  postal_code?: string;
  sucursales?: any[];
  statusAccount?: boolean;
  [key: string]: any; // Permitir campos adicionales de Firestore
}

const isActiveAccount = (value: unknown): boolean => {
  if (value === true) return true;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "true" || normalized === "activa" || normalized === "activo";
  }
  if (typeof value === "number") return value === 1;
  return false;
};

interface UserContextType {
  user: any | null;
  userData: UserData | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    data?: Partial<UserData>
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const UserContext = createContext<UserContextType | null>(null);

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<any | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const unsubscribeRef = useRef<Unsubscribe | null>(null);

  // 🔹 Escucha el estado de sesión
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (usr) => {
      setUser(usr);
      if (usr) {
        await setupUserListener(usr.uid, usr.email || undefined);
      } else {
        // Limpiar listener cuando no hay usuario
        if (unsubscribeRef.current) {
          unsubscribeRef.current();
          unsubscribeRef.current = null;
        }
        setUserData(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // 🔹 Configurar listener en tiempo real para el documento del usuario
  const setupUserListener = async (uid: string, email?: string) => {
    // Limpiar listener anterior si existe
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }

    // Primero intentar buscar por UID (formato estándar)
    const refByUid = doc(db, "users", uid);
    const snapByUid = await getDoc(refByUid);
    
    if (snapByUid.exists()) {
      // Establecer userData de inmediato (sesión persistida sin parpadeo)
      setUserData({ id: snapByUid.id, ...snapByUid.data() } as UserData);
      // Configurar listener en tiempo real para el documento con UID
      unsubscribeRef.current = onSnapshot(refByUid, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          setUserData({ id: snapshot.id, ...data } as UserData);
        } else {
          setUserData(null);
        }
      }, (error) => {
        console.error("Error en listener de usuario:", error);
      });
      return;
    }
    
    // Si no se encuentra por UID, buscar por email (formato alternativo usado en register.tsx)
    const emailToSearch = email || user?.email;
    if (emailToSearch) {
      const emailKey = emailToSearch.trim().toLowerCase();
      const qUser = query(
        collection(db, "users"),
        where("email", "==", emailKey)
      );
      const querySnapshot = await getDocs(qUser);
      
      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        const docId = docSnap.id;
        // Establecer userData de inmediato (sesión persistida sin parpadeo)
        setUserData({ id: docSnap.id, ...docSnap.data() } as UserData);
        // Configurar listener en tiempo real para el documento encontrado por email
        const refByEmail = doc(db, "users", docId);
        unsubscribeRef.current = onSnapshot(refByEmail, (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data();
            setUserData({ id: snapshot.id, ...data } as UserData);
          } else {
            setUserData(null);
          }
        }, (error) => {
          console.error("Error en listener de usuario:", error);
        });
        return;
      }
    }
    
    // Si no se encuentra el documento, limpiar userData
    setUserData(null);
  };

  // 🔹 Obtener datos del usuario desde Firestore (método síncrono para compatibilidad)
  const fetchUserData = async (uid: string, email?: string) => {
    // Primero intentar buscar por UID (formato estándar)
    const ref = doc(db, "users", uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      setUserData({ id: snap.id, ...snap.data() } as UserData);
      return true;
    }
    
    // Si no se encuentra por UID, buscar por email (formato alternativo usado en register.tsx)
    const emailToSearch = email || user?.email;
    if (emailToSearch) {
      const emailKey = emailToSearch.trim().toLowerCase();
      const qUser = query(
        collection(db, "users"),
        where("email", "==", emailKey)
      );
      const querySnapshot = await getDocs(qUser);
      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        const data = docSnap.data();
        setUserData({ id: docSnap.id, ...data } as UserData);
        return true;
      }
    }
    return false;
  };

  // 🔁 Forzar actualización manual (ahora el listener se encarga automáticamente, pero mantenemos esto por compatibilidad)
  const refreshUserData = async () => {
    if (user) {
      // Reconfigurar el listener para asegurar que está activo
      await setupUserListener(user.uid, user.email || undefined);
    }
  };

  // ✅ Login con querySnapshot (igual que en LoginView)
  const login = async (email: string, password: string) => {
    const emailKey = email.trim().toLowerCase();
    let res: any = null;

    try {
      res = await signInWithEmailAndPassword(auth, emailKey, password);
    } catch (authError: any) {
      const code = authError?.code;
      const canRecoverAuth =
        code === "auth/user-not-found" ||
        code === "auth/invalid-credential" ||
        code === "auth/invalid-email";

      if (!canRecoverAuth) {
        throw authError;
      }

      // Recuperación para cuentas antiguas: existen en Firestore pero no en Firebase Auth.
      const qRecovery = query(
        collection(db, "users"),
        where("email", "==", emailKey)
      );
      const recoverySnap = await getDocs(qRecovery);

      if (recoverySnap.empty) {
        throw authError;
      }

      const userDocData: any = recoverySnap.docs[0].data();
      const passwordFromFirestore = String(userDocData?.password ?? "").trim();
      const passwordProvided = password.trim();

      if (!passwordFromFirestore || passwordFromFirestore !== passwordProvided) {
        throw authError;
      }

      if (!isActiveAccount(userDocData?.statusAccount)) {
        throw new Error("AccountNotActive");
      }

      try {
        const created = await createUserWithEmailAndPassword(auth, emailKey, passwordProvided);
        res = created;
      } catch (createErr: any) {
        if (createErr?.code === "auth/email-already-in-use") {
          // Si ya se creó en Auth por otra vía, intentar login normal de nuevo.
          res = await signInWithEmailAndPassword(auth, emailKey, passwordProvided);
        } else {
          throw createErr;
        }
      }
    }

    // Buscar usuario en colección por correo
    const qUser = query(
      collection(db, "users"),
      where("email", "==", emailKey)
    );
    const querySnapshot = await getDocs(qUser);

    if (!querySnapshot.empty) {
      // El listener se configurará automáticamente en onAuthStateChanged
      // pero también podemos configurarlo aquí para asegurar que funcione
      const docSnap = querySnapshot.docs[0];
      const docId = docSnap.id;
      
      // Configurar listener en tiempo real
      await setupUserListener(res.user.uid, emailKey);
    } else {
      // 🚫 Si no hay documento en Firestore
      Toast.show({
        type: "error",
        text2:
          "🚨 Tu cuenta fue autenticada, pero no se encontraron datos de usuario en el sistema.",
      });
      await signOut(auth);
      setUser(null);
      setUserData(null);
      throw new Error("No user document found");
    }

    setUser(res.user);
  };

  // ✅ Registro (solo aquí se crean nuevos usuarios)
  const register = async (
    email: string,
    password: string,
    data: Partial<UserData> = {}
  ) => {
    const res = await createUserWithEmailAndPassword(auth, email, password);
    const uid = res.user.uid;

    const userDoc: UserData = {
      id: uid,
      email,
      role: "Cliente",
      ...data,
    };

    await setDoc(doc(db, "users", uid), userDoc);
    setUserData(userDoc);
    setUser(res.user);
  };

  // ✅ Logout
  const logout = async () => {
    // Limpiar listener antes de cerrar sesión
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
    await signOut(auth);
    setUser(null);
    setUserData(null);
  };

  // Limpiar listener al desmontar el componente
  useEffect(() => {
    return () => {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, []);

  return (
    <UserContext.Provider
      value={{
        user,
        userData,
        loading,
        login,
        register,
        logout,
        refreshUserData,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useUser debe usarse dentro de UserProvider");
  return ctx;
};
