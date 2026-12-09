import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

const apiSchema = z.object({
  result: z.literal("success"),
  time_last_update_unix: z.number(),
  rates: z.record(z.string(), z.number()),
});

const cacheSchema = z.object({
  updatedAt: z.number(),
  rates: z.record(z.string(), z.number()),
});

export interface RatesResult {
  /** Units of each currency per 1 INR. */
  rates: Record<string, number>;
  /** When the provider last updated these rates (ms since epoch). */
  updatedAt: number;
  source: "live" | "cached";
}

const CACHE_KEY = "pennywise-rates-v1";

export const CURRENCIES: { code: string; name: string }[] = [
  { code: "INR", name: "Indian Rupee" },
  { code: "USD", name: "US Dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British Pound" },
  { code: "AED", name: "UAE Dirham" },
  { code: "JPY", name: "Japanese Yen" },
  { code: "CAD", name: "Canadian Dollar" },
  { code: "AUD", name: "Australian Dollar" },
  { code: "SGD", name: "Singapore Dollar" },
  { code: "CHF", name: "Swiss Franc" },
  { code: "CNY", name: "Chinese Yuan" },
  { code: "SAR", name: "Saudi Riyal" },
  { code: "NZD", name: "New Zealand Dollar" },
  { code: "ZAR", name: "South African Rand" },
  { code: "KRW", name: "South Korean Won" },
  { code: "THB", name: "Thai Baht" },
  { code: "MYR", name: "Malaysian Ringgit" },
  { code: "HKD", name: "Hong Kong Dollar" },
  { code: "SEK", name: "Swedish Krona" },
  { code: "BDT", name: "Bangladeshi Taka" },
  { code: "NPR", name: "Nepalese Rupee" },
  { code: "LKR", name: "Sri Lankan Rupee" },
];

async function loadRates(): Promise<RatesResult> {
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/INR");
    if (!response.ok) throw new Error(`Rates request failed (${response.status})`);
    const parsed = apiSchema.parse(await response.json());
    const result: RatesResult = {
      rates: parsed.rates,
      updatedAt: parsed.time_last_update_unix * 1000,
      source: "live",
    };
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ updatedAt: result.updatedAt, rates: result.rates }));
    } catch {
      // Storage can be unavailable (private mode); live rates still work.
    }
    return result;
  } catch (error) {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw !== null) {
      const cached = cacheSchema.safeParse(JSON.parse(raw));
      if (cached.success) return { ...cached.data, source: "cached" };
    }
    throw error instanceof Error ? error : new Error("Exchange rates are unavailable.");
  }
}

export function useRates() {
  return useQuery({
    queryKey: ["rates"],
    queryFn: loadRates,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });
}

/** Converts between any two currencies using INR-based rates. Returns null when a rate is missing. */
export function convert(amount: number, from: string, to: string, rates: Record<string, number>): number | null {
  const fromRate = rates[from];
  const toRate = rates[to];
  if (fromRate === undefined || toRate === undefined || fromRate <= 0) return null;
  return (amount / fromRate) * toRate;
}
