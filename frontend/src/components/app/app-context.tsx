import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Profile } from "@/lib/data";
import { currentYearMonth, type YearMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { useRates } from "@/lib/rates";

interface AppContextValue {
  userId: string;
  email: string;
  profile: Profile;
  ym: YearMonth;
  setYm: (ym: YearMonth) => void;
  /** Formats stored INR paise in the user's preferred display currency. */
  fmt: (paise: number) => string;
  displayCurrency: string;
  /** True when amounts are shown converted from INR for display only. */
  converted: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  userId,
  email,
  profile,
  children,
}: {
  userId: string;
  email: string;
  profile: Profile;
  children: ReactNode;
}) {
  const [ym, setYm] = useState<YearMonth>(() => currentYearMonth());
  const rates = useRates();
  const currency = profile.preferred_currency;
  const rate = currency === "INR" ? null : (rates.data?.rates[currency] ?? null);
  const fmt = useCallback((paise: number) => formatMoney(paise, currency, rate), [currency, rate]);

  const value = useMemo<AppContextValue>(
    () => ({
      userId,
      email,
      profile,
      ym,
      setYm,
      fmt,
      displayCurrency: rate === null ? "INR" : currency,
      converted: rate !== null,
    }),
    [userId, email, profile, ym, fmt, rate, currency],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
