import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { CategoryIcon } from "@/components/app/category-icon";
import { EmptyState, LoadingBlock } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { categoryBudgetsFor, check, errorMessage, overallBudgetFor, useBudgets, useCategories, useRefresh, useTransactions } from "@/lib/data";
import { monthLabel } from "@/lib/dates";
import { budgetLevel, budgetPercent, filterMonth, type BudgetLevel } from "@/lib/finance";
import { parseAmountToPaise } from "@/lib/money";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/budgets")({
  head: () => ({ meta: [{ title: "Budgets — Pennywise" }] }),
  component: Budgets,
});

const BAR: Record<BudgetLevel, string> = { ok: "bg-income", warn75: "bg-orange", warn90: "bg-orange", over: "bg-expense" };

function Meter({ spent, budget, fmt, testid }: { spent: number; budget: number; fmt: (p: number) => string; testid: string }) {
  const pct = budgetPercent(spent, budget);
  const level = budgetLevel(spent, budget);
  return (
    <div data-testid={testid}>
      <div className="h-3 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full transition-[width] duration-500", BAR[level])} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className={cn("mt-1.5 text-sm", level === "over" ? "text-expense" : "text-muted-foreground")}>
        {fmt(spent)} of {fmt(budget)} · {pct.toFixed(0)}%{level === "over" ? ` · over by ${fmt(spent - budget)}` : ` · ${fmt(budget - spent)} left`}
      </p>
    </div>
  );
}

function Budgets() {
  const { ym, fmt, profile, userId } = useApp();
  const { budgets, isLoading } = useBudgets();
  const { txns } = useTransactions();
  const { categories, nameOf } = useCategories();
  const refresh = useRefresh();
  const [overall, setOverall] = useState("");
  const [catId, setCatId] = useState("");
  const [catAmount, setCatAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const overallBudget = overallBudgetFor(budgets, profile, ym);
  const catBudgets = categoryBudgetsFor(budgets, ym);
  const spentBy = useMemo(() => {
    const map = new Map<string | null, number>();
    let total = 0;
    for (const t of filterMonth(txns, ym)) {
      if (t.type !== "expense") continue;
      total += t.amount_paise;
      map.set(t.category_id, (map.get(t.category_id) ?? 0) + t.amount_paise);
    }
    return { map, total };
  }, [txns, ym]);
  const expenseCats = categories.filter((c) => c.type === "expense" && !catBudgets.some((b) => b.category_id === c.id));

  const save = async (categoryId: string | null, input: string) => {
    const amount = parseAmountToPaise(input);
    if (amount === null) { toast.error("Enter an amount greater than zero."); return false; }
    setBusy(true);
    try {
      const existing = budgets.find((b) => b.category_id === categoryId && b.year === ym.year && b.month === ym.month);
      if (existing) check(await supabase.from("budgets").update({ amount_paise: amount }).eq("id", existing.id));
      else check(await supabase.from("budgets").insert({ user_id: userId, category_id: categoryId, amount_paise: amount, year: ym.year, month: ym.month }));
      await refresh("budgets");
      toast.success("Budget saved");
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      check(await supabase.from("budgets").delete().eq("id", id));
      await refresh("budgets");
      toast.success("Budget removed");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const onOverall = async (e: FormEvent) => {
    e.preventDefault();
    if (await save(null, overall)) setOverall("");
  };
  const onCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (catId === "") return void toast.error("Choose a category.");
    if (await save(catId, catAmount)) { setCatId(""); setCatAmount(""); }
  };

  return (
    <>
      <PageHeader title="Budgets" subtitle={`Set spending limits for ${monthLabel(ym)} and track them live.`} showMonth />
      {isLoading ? <LoadingBlock /> : (
        <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
          <section className="pw-card h-fit p-6" aria-labelledby="overall-title">
            <h2 id="overall-title" className="text-2xl font-semibold">Monthly budget</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {overallBudget.source === "month" ? "Set for this month." : overallBudget.source === "default" ? "Using your default from Settings." : "No budget set yet."}
            </p>
            {overallBudget.amountPaise !== null && (
              <div className="mt-4"><Meter spent={spentBy.total} budget={overallBudget.amountPaise} fmt={fmt} testid="budget-overall-meter" /></div>
            )}
            <form onSubmit={(e) => void onOverall(e)} className="mt-5 flex gap-2">
              <Input inputMode="decimal" placeholder="e.g. 15000" value={overall} onChange={(e) => setOverall(e.target.value)} className="h-11 rounded-full" data-testid="budget-overall-input" aria-label="Monthly budget amount" />
              <Button type="submit" disabled={busy} className="h-11 rounded-full px-5" data-testid="budget-overall-save">Save</Button>
            </form>
            {overallBudget.row && (
              <Button variant="ghost" className="mt-2 text-destructive" onClick={() => overallBudget.row && void remove(overallBudget.row.id)} data-testid="budget-overall-remove">Remove this month's budget</Button>
            )}
          </section>

          <section className="pw-card p-6" aria-labelledby="cat-budget-title">
            <h2 id="cat-budget-title" className="text-2xl font-semibold">Category budgets</h2>
            <form onSubmit={(e) => void onCategory(e)} className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-end">
              <div className="grid gap-1.5">
                <Label>Category</Label>
                <Select value={catId} onValueChange={setCatId}>
                  <SelectTrigger className="h-11 w-full rounded-full" data-testid="budget-category-select"><SelectValue placeholder="Choose category" /></SelectTrigger>
                  <SelectContent>{expenseCats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cat-amt">Limit (₹)</Label>
                <Input id="cat-amt" inputMode="decimal" value={catAmount} onChange={(e) => setCatAmount(e.target.value)} className="h-11 rounded-full" data-testid="budget-category-amount" />
              </div>
              <Button type="submit" disabled={busy} className="h-11 rounded-full" data-testid="budget-category-add"><Plus /> Add</Button>
            </form>
            {catBudgets.length === 0 ? (
              <EmptyState compact title="No category budgets" message="Add a limit for categories like Food or Shopping." />
            ) : (
              <ul className="mt-5 grid gap-4" data-testid="budget-category-list">
                {catBudgets.map((b) => (
                  <li key={b.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                    <CategoryIcon name={nameOf(b.category_id)} type="expense" />
                    <div className="min-w-0">
                      <p className="font-medium">{nameOf(b.category_id)}</p>
                      <Meter spent={spentBy.map.get(b.category_id) ?? 0} budget={b.amount_paise} fmt={fmt} testid={`budget-meter-${b.id}`} />
                    </div>
                    <Button size="icon" variant="ghost" aria-label="Remove budget" className="text-destructive" onClick={() => void remove(b.id)} data-testid={`budget-remove-${b.id}`}><Trash2 /></Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
