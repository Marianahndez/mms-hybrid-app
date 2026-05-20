import FloatingHeader from "@/components/FloatingHeader";
import { Colors } from "@/constants/Colors";
import { useColorScheme } from "@/hooks/useColorScheme";
import { db } from "@/services/firebase";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { collection, getDocs, query, where } from "firebase/firestore";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, TouchableOpacity, View } from "react-native";
import { TextInput as Input, Text } from "react-native-paper";
import tw from "tailwind-react-native-classnames";

const STATUS_FILTERS = [
  { key: "all", label: "Todas" },
  { key: "active", label: "Activas" },
  { key: "inactive", label: "Inactivas" },
];

export default function ClientsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const scheme = useColorScheme();
  const palette = Colors[scheme ?? "light"];

  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");
  const [sortAlphabetically, setSortAlphabetically] = useState(false);

  // ============================
  // SHARED LOAD FUNCTION
  // ============================
  const loadClients = useCallback(async () => {
    setLoading(true);

    try {
      const q = query(collection(db, "users"), where("role", "==", "Cliente"));

      const snapshot = await getDocs(q);

      const list: any[] = [];
      snapshot.forEach((doc) => {
        list.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      setClients(list);
    } catch (error) {
      console.log("Error loading clients:", error);
    }

    setLoading(false);
  }, []);

  // ============================
  // LOAD ONCE (initial load)
  // ============================
  useEffect(() => {
    loadClients();
  }, [loadClients]);

  // ============================
  // REFRESH WHEN SCREEN FOCUSES
  // ============================
  useFocusEffect(
    useCallback(() => {
      loadClients();
    }, [loadClients]),
  );

  // ============================
  // FILTERING LOGIC
  // ============================
  const filtered = useMemo(() => {
    let list = [...clients];

    if (filter === "active") {
      list = list.filter((c) => c.statusAccount === true);
    }

    if (filter === "inactive") {
      list = list.filter(
        (c) => c.statusAccount === false || c.statusAccount === undefined,
      );
    }

    if (search.trim()) {
      const term = search.toLowerCase();
      list = list.filter(
        (c) =>
          (c.mortuary_name || "").toLowerCase().includes(term) ||
          (c.name || "").toLowerCase().includes(term),
      );
    }

    // Sort alphabetically by director name (name)
    if (sortAlphabetically) {
      list.sort((a, b) => {
        const nameA = (a.name || "").toLowerCase();
        const nameB = (b.name || "").toLowerCase();
        return nameA.localeCompare(nameB);
      });
    }

    return list;
  }, [clients, filter, search, sortAlphabetically]);

  return (
    <View
      style={[
        tw`flex-1 px-5 pt-3 pb-10`,
        { backgroundColor: palette.background },
      ]}
    >
      <FloatingHeader
        canGoBack
        onBack={() => router.back()}
        title={t("Agenda")}
        horizontalPadding={6}
        backButtonPaddingLeft={4}
      />
      {/* SEARCH BAR WITH SORT */}
      <View style={tw`flex-row items-center`}>
        <View style={tw`flex-1 mr-2`}>
          <Input
            mode="outlined"
            placeholder={t("SearchPlaceholderClients")}
            value={search}
            onChangeText={setSearch}
            left={
              <Input.Icon
                icon={() => <Feather name="search" size={18} color="#86939e" />}
              />
            }
            right={
              search.length > 0 ? (
                <Input.Icon
                  icon={() => <Feather name="x" size={18} color={palette.text} />}
                  onPress={() => setSearch("")}
                  forceTextInputFocus={false}
                />
              ) : undefined
            }
            outlineStyle={{
              borderRadius: 9999,
              borderColor: palette.border,
            }}
            style={{ backgroundColor: "transparent" }}
            textColor={palette.text}
          />
        </View>
        <TouchableOpacity
          onPress={() => setSortAlphabetically(!sortAlphabetically)}
          style={[
            tw`px-4 py-3 rounded-full border items-center justify-center`,
            {
              borderColor: palette.border,
              backgroundColor: sortAlphabetically ? palette.tint : "transparent",
              minWidth: 50,
            },
          ]}
        >
          {/* Opciones de iconos para ordenamiento alfabético:
              - Ionicons: "swap-vertical" (flechas arriba/abajo)
              - Ionicons: "text" (texto/alfabético)
              - Ionicons: "list" (lista ordenada)
              - Ionicons: "funnel" (filtro/ordenamiento)
              - Feather: "arrow-up-down" (flechas arriba/abajo)
              - Feather: "filter" (filtro)
          */}
          <Ionicons
            name="swap-vertical"
            size={22}
            color={sortAlphabetically ? "#fff" : palette.text}
          />
        </TouchableOpacity>
      </View>

      {/* FILTER CHIPS */}
      <View style={tw`flex-row mb-6 mt-6`}>
        {STATUS_FILTERS.map((s) => (
          <TouchableOpacity
            key={s.key}
            onPress={() => setFilter(s.key as any)}
            style={[
              tw`px-4 py-2 mr-2 rounded-full border`,
              {
                borderColor: palette.border,
                backgroundColor:
                  filter === s.key ? palette.tint : "transparent",
              },
            ]}
          >
            <Text
              style={{
                color: filter === s.key ? "#fff" : palette.text,
                fontWeight: "600",
              }}
            >
              {s.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* CLIENT LIST */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: "/clients/[id]",
                params: { id: item.id },
              })
            }
            style={[
              tw`flex-row items-start p-4 mb-3 rounded-2xl`,
              { backgroundColor: "#F5F5F5" },
            ]}
          >
            <Ionicons name="person-circle-outline" size={45} color="#64748B" />

            <View style={tw`ml-2 flex-1`}>
              <Text style={tw`text-lg font-semibold text-black`}>
                {item.mortuary_name || "Sin nombre"}
              </Text>
              <Text style={tw`text-sm text-gray-600 mt-0.5`}>
                {t("DirectorFunerario")}: {item.name || "—"}
              </Text>

              <View
                style={[
                  tw`px-3 py-1 rounded-full mt-2`,
                  {
                    alignSelf: "flex-start",
                    backgroundColor: item.statusAccount
                      ? "rgba(16, 185, 129, 0.2)"
                      : "rgba(239, 68, 68, 0.2)",
                  },
                ]}
              >
                <Text
                  style={[
                    tw`text-xs font-semibold`,
                    {
                      color: item.statusAccount ? "#059669" : "#DC2626",
                    },
                  ]}
                >
                  {item.statusAccount ? "Activa" : "Inactiva"}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        )}
      />

      {loading && (
        <Text style={tw`text-center text-gray-500 mt-6`}>Cargando...</Text>
      )}
    </View>
  );
}
