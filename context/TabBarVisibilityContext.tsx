import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  ReactNode,
} from "react";

type Ctx = { hidden: boolean; hide: () => void; show: () => void };
const TabBarVisibilityContext = createContext<Ctx | null>(null);

export function TabBarVisibilityProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [hidden, setHidden] = useState(false);
  const value = useMemo(
    () => ({
      hidden,
      hide: () => setHidden(true),
      show: () => setHidden(false),
    }),
    [hidden]
  );
  return (
    <TabBarVisibilityContext.Provider value={value}>
      {children}
    </TabBarVisibilityContext.Provider>
  );
}

export function useTabBarVisibility() {
  const ctx = useContext(TabBarVisibilityContext);
  if (!ctx) throw new Error("useTabBarVisibility must be used inside provider");
  return ctx;
}
