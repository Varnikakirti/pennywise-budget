import { Star } from "lucide-react";
import { useMemo } from "react";
import { overallBudgetFor, useBudgets, useCategories, useTransactions } from "@/lib/data";
import { currentYearMonth } from "@/lib/dates";
import { categoryBreakdown, filterMonth, summarize, wellnessScore, type WellnessScore } from "@/lib/finance";
import { cn } from "@/lib/utils";
import { useApp } from "./app-context";

export function useWellness(thisMonthOnly = false): WellnessScore {
  const { ym, profile } = useApp();
  const { txns } = useTransactions();
  const { budgets } = useBudgets();
  const { nameOf } = useCategories();
  return useMemo(() => {
    const target = thisMonthOnly ? currentYearMonth() : ym;
    const month = filterMonth(txns, target);
    return wellnessScore(summarize(month), categoryBreakdown(month, nameOf), overallBudgetFor(budgets, profile, target).amountPaise);
  }, [txns, budgets, nameOf, profile, ym, thisMonthOnly]);
}

export function WellnessCard({ detailed = false, className }: { detailed?: boolean; className?: string }) {
  const wellness = useWellness();
  return (
    <section className={cn("relative overflow-hidden rounded-3xl border bg-mint/70 p-4", className)} aria-label="Financial wellness score">
      <div className="pointer-events-none absolute -bottom-8 -right-6 size-28 rounded-full bg-soft-teal/60" />
      <h2 className="relative font-sans text-sm font-semibold leading-snug">Your Financial Wellness Score</h2>
      <p className="relative mt-2 flex items-baseline gap-1.5">
        <Star className="size-5 translate-y-0.5 fill-orange text-orange" aria-hidden />
        {wellness.score === null ? (
          <span className="font-serif text-2xl font-bold">—</span>
        ) : (
          <>
            <span className="font-serif text-3xl font-bold">{wellness.score}</span>
            <span className="font-serif text-lg text-muted-foreground">/100</span>
          </>
        )}
      </p>
      <p className="relative mt-1 text-sm font-medium text-secondary-foreground">{wellness.label}</p>
      <p className="relative mt-2 text-xs leading-relaxed text-muted-foreground">{wellness.explanation}</p>
      {detailed && wellness.parts.length > 0 && (
        <ul className="relative mt-3 grid gap-1.5 text-xs">
          {wellness.parts.map((part) => (
            <li key={part.label} className="flex justify-between gap-2">
              <span className="text-muted-foreground">{part.label}</span>
              <span className="font-semibold">
                {part.points}/{part.max}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
