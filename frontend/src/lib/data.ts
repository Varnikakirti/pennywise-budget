import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Enums, Tables } from "@/integrations/supabase/types";
import type { YearMonth } from "./dates";

export type Profile = Tables<"profiles">;
export type Category = Tables<"categories">;
export type Txn = Tables<"transactions">;
export type Budget = Tables<"budgets">;
export type Goal = Tables<"savings_goals">;
export type Contribution = Tables<"goal_contributions">;
export type Recurring = Tables<"recurring_transactions">;
export type AppNotification = Tables<"notifications">;
export type TxnType = Enums<"txn_type">;
export type PaymentMethod = Enums<"payment_method">;
export type Frequency = Enums<"recur_frequency">;

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "debit_card", label: "Debit card" },
  { value: "credit_card", label: "Credit card" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "other", label: "Other" },
];

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

export function toPaymentMethod(value: string): PaymentMethod | null {
  return PAYMENT_METHODS.find((m) => m.value === value)?.value ?? null;
}

export function paymentLabel(value: PaymentMethod | null): string {
  return PAYMENT_METHODS.find((m) => m.value === value)?.label ?? "—";
}

export function toFrequency(value: string): Frequency | null {
  return FREQUENCIES.find((f) => f.value === value)?.value ?? null;
}

export function toTxnType(value: string): TxnType | null {
  return value === "income" || value === "expense" ? value : null;
}

/** Turns a failed database call into a thrown Error with a readable message. */
export function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

async function fetchProfile(userId: string): Promise<Profile> {
  const existing = check(await supabase.from("profiles").select("*").eq("id", userId).maybeSingle());
  if (existing) return existing;
  return check(await supabase.from("profiles").insert({ id: userId }).select("*").single());
}

async function fetchAllTransactions(): Promise<Txn[]> {
  const out: Txn[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const page = check(
      await supabase
        .from("transactions")
        .select("*")
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, from + size - 1),
    );
    out.push(...page);
    if (page.length < size) break;
  }
  return out;
}

export const profileQuery = (userId: string) =>
  queryOptions({ queryKey: ["profile", userId], queryFn: () => fetchProfile(userId) });

export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  queryFn: async () => check(await supabase.from("categories").select("*").order("name")),
});

export const transactionsQuery = queryOptions({
  queryKey: ["transactions"],
  queryFn: fetchAllTransactions,
});

export const budgetsQuery = queryOptions({
  queryKey: ["budgets"],
  queryFn: async () => check(await supabase.from("budgets").select("*")),
});

export const goalsQuery = queryOptions({
  queryKey: ["goals"],
  queryFn: async () => check(await supabase.from("savings_goals").select("*").order("created_at")),
});

export const contributionsQuery = queryOptions({
  queryKey: ["contributions"],
  queryFn: async () =>
    check(
      await supabase
        .from("goal_contributions")
        .select("*")
        .order("contributed_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1000),
    ),
});

export const recurringQuery = queryOptions({
  queryKey: ["recurring"],
  queryFn: async () =>
    check(await supabase.from("recurring_transactions").select("*").order("next_due_date")),
});

export const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  queryFn: async () =>
    check(
      await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
    ),
});

const EMPTY_TXNS: Txn[] = [];
const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_BUDGETS: Budget[] = [];

export function useTransactions() {
  const q = useQuery(transactionsQuery);
  return { txns: q.data ?? EMPTY_TXNS, isLoading: q.isLoading, error: q.error };
}

export function useCategories() {
  const q = useQuery(categoriesQuery);
  const categories = q.data ?? EMPTY_CATEGORIES;
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const nameOf = useCallback(
    (id: string | null) => (id === null ? "Uncategorised" : (byId.get(id)?.name ?? "Uncategorised")),
    [byId],
  );
  return { categories, byId, nameOf, isLoading: q.isLoading };
}

export function useBudgets() {
  const q = useQuery(budgetsQuery);
  return { budgets: q.data ?? EMPTY_BUDGETS, isLoading: q.isLoading };
}

/** Returns a function that refreshes the named data sets after a change. */
export function useRefresh() {
  const qc = useQueryClient();
  return useCallback(
    (...keys: string[]) =>
      Promise.all(keys.map((key) => qc.invalidateQueries({ queryKey: [key] }))).then(() => undefined),
    [qc],
  );
}

/** The overall spending budget that applies to a month: that month's own budget, else the profile default. */
export function overallBudgetFor(
  budgets: readonly Budget[],
  profile: Pick<Profile, "monthly_budget_paise">,
  ym: YearMonth,
): { amountPaise: number | null; source: "month" | "default" | "none"; row: Budget | null } {
  const row = budgets.find((b) => b.category_id === null && b.year === ym.year && b.month === ym.month);
  if (row) return { amountPaise: row.amount_paise, source: "month", row };
  if (profile.monthly_budget_paise !== null && profile.monthly_budget_paise > 0) {
    return { amountPaise: profile.monthly_budget_paise, source: "default", row: null };
  }
  return { amountPaise: null, source: "none", row: null };
}

export function categoryBudgetsFor(budgets: readonly Budget[], ym: YearMonth): Budget[] {
  return budgets.filter((b) => b.category_id !== null && b.year === ym.year && b.month === ym.month);
}
