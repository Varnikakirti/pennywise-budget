import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, ArrowUp, Lightbulb, Plus, ShoppingCart, TrendingUp, Trophy, Wallet, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import piggy from "@/assets/piggy.png.asset.json";
import { useApp } from "@/components/app/app-context";
import { IncomeExpenseChart, LegendDot, SliceLegend, Sparkline, SpendingDonut } from "@/components/app/charts";
import { EmptyState, LoadingBlock } from "@/components/app/empty-state";
import { GoalBadges } from "@/components/app/goal-badges";
import { PageHeader } from "@/components/app/page-header";
import { TransactionDialog, TxnRow } from "@/components/app/txn-parts";
import { WellnessCard } from "@/components/app/wellness-card";
import { Button } from "@/components/ui/button";
import { useCategories, useTransactions } from "@/lib/data";
import { monthLabel, prevMonth } from "@/lib/dates";
import { categoryBreakdown, dailySeries, filterMonth, pctChange, savingsTip, summarize, topSlices } from "@/lib/finance";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/overview")({
  head: () => ({ meta: [{ title: "Overview — Pennywise" }] }),
  component: Overview,
});

function StatCard({
  icon: Icon,
  iconClass,
  label,
  value,
  trend,
  goodWhenUp,
  note,
  spark,
  color,
}: {
  icon: LucideIcon;
  iconClass: string;
  label: string;
  value: string;
  trend: number | null;
  goodWhenUp: boolean;
  note: string;
  spark: number[];
  color: string;
}) {
  const up = trend !== null && trend >= 0;
  const good = trend === null ? true : up === goodWhenUp;
  return (
    <article className="pw-card relative overflow-hidden px-5 pt-5">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
        <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-full", iconClass)}>
          <Icon className="size-6" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[0.95rem] text-foreground">{label}</p>
          <p className="mt-0.5 truncate font-serif text-[1.9rem] font-bold leading-tight">{value}</p>
          <p className={cn("mt-1 flex items-center gap-1 text-sm", trend === null ? "text-muted-foreground" : good ? "text-income" : "text-expense")}>
            {trend !== null && (up ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />)}
            {trend === null ? note : `${Math.abs(trend).toFixed(0)}% vs last month`}
          </p>
        </div>
      </div>
      <div className="-mx-5 mt-2">
        <Sparkline values={spark} color={color} />
      </div>
    </article>
  );
}

function Overview() {
  const { profile, ym, fmt } = useApp();
  const { txns, isLoading } = useTransactions();
  const { nameOf } = useCategories();
  const [quickAdd, setQuickAdd] = useState(false);

  const data = useMemo(() => {
    const month = filterMonth(txns, ym);
    const summary = summarize(month);
    const previous = summarize(filterMonth(txns, prevMonth(ym)));
    const slices = categoryBreakdown(month, nameOf);
    const points = dailySeries(month, ym);
    return { month, summary, previous, slices, donut: topSlices(slices, 4), points };
  }, [txns, ym, nameOf]);

  const { summary, previous, points } = data;
  const firstName = profile.full_name.trim().split(/\s+/)[0] ?? "";
  const hasData = summary.count > 0;
  const savingsLabel = summary.savingsRate === null ? "—" : `${summary.savingsRate.toFixed(1)}%`;

  return (
    <>
      <PageHeader
        title={
          <>
            Hello, {firstName === "" ? "there" : firstName}! <span aria-hidden>👋</span>
          </>
        }
        subtitle="Here's your financial overview for this month."
        showMonth
        actions={
          <Button onClick={() => setQuickAdd(true)} className="h-11 rounded-full px-5">
            <Plus /> Quick add
          </Button>
        }
      />

      {isLoading ? (
        <LoadingBlock label="Adding up your month…" />
      ) : (
        <div className="grid gap-5">
          <GoalBadges />
          <section aria-label="Monthly summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={TrendingUp}
              iconClass="bg-mint text-income"
              label="Total Income"
              value={fmt(summary.incomePaise)}
              trend={pctChange(summary.incomePaise, previous.incomePaise)}
              goodWhenUp
              note="No data for last month"
              spark={points.map((p) => p.cumIncomePaise)}
              color="var(--income)"
            />
            <StatCard
              icon={ShoppingCart}
              iconClass="bg-peach-soft text-expense"
              label="Total Expenses"
              value={fmt(summary.expensePaise)}
              trend={pctChange(summary.expensePaise, previous.expensePaise)}
              goodWhenUp={false}
              note="No data for last month"
              spark={points.map((p) => p.cumExpensePaise)}
              color="var(--expense)"
            />
            <StatCard
              icon={Wallet}
              iconClass="bg-soft-teal text-primary"
              label="Remaining Balance"
              value={fmt(summary.netPaise)}
              trend={previous.netPaise > 0 ? pctChange(summary.netPaise, previous.netPaise) : null}
              goodWhenUp
              note="Income minus expenses"
              spark={points.map((p) => p.cumIncomePaise - p.cumExpensePaise)}
              color="var(--primary)"
            />
            <article className="pw-card relative overflow-hidden px-5 pt-5">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-orange-soft text-orange">
                  <Trophy className="size-6" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[0.95rem]">Total Savings</p>
                  <p className="mt-0.5 truncate font-serif text-[1.9rem] font-bold leading-tight">{savingsLabel}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {summary.savingsRate === null ? "Add income to see your rate" : `of your income · ${fmt(summary.netPaise)} net`}
                  </p>
                </div>
              </div>
              <div className="-mx-5 mt-2">
                <Sparkline values={points.map((p) => p.cumIncomePaise - p.cumExpensePaise)} color="var(--orange)" />
              </div>
            </article>
          </section>

          <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
            <section className="pw-card p-6" aria-labelledby="ive-title">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 id="ive-title" className="text-2xl font-semibold">
                  Income vs Expenses
                </h2>
                <div className="flex gap-5">
                  <LegendDot color="var(--chart-1)" label="Income" />
                  <LegendDot color="var(--chart-2)" label="Expenses" />
                </div>
              </div>
              {hasData ? (
                <IncomeExpenseChart points={points} fmt={fmt} />
              ) : (
                <EmptyState compact title={`Nothing recorded for ${monthLabel(ym)}`} message="Your running income and spending will be charted here as you add transactions." />
              )}
            </section>

            <section className="pw-card p-6" aria-labelledby="sb-title">
              <h2 id="sb-title" className="mb-4 text-2xl font-semibold">
                Spending Breakdown
              </h2>
              {data.donut.length > 0 ? (
                <div className="grid items-center gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
                  <SpendingDonut slices={data.donut} totalLabel={fmt(summary.expensePaise)} fmt={fmt} />
                  <SliceLegend slices={data.donut} />
                </div>
              ) : (
                <EmptyState compact title="No expenses yet" message="Add an expense to see which categories your money goes to." />
              )}
            </section>
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
            <section className="pw-card p-6" aria-labelledby="rt-title">
              <div className="mb-2 flex items-center justify-between">
                <h2 id="rt-title" className="text-2xl font-semibold">
                  Recent Transactions
                </h2>
                <Link to="/transactions" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
                  View All <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
              {data.month.length > 0 ? (
                <ul className="divide-y">
                  {data.month.slice(0, 5).map((t) => (
                    <li key={t.id}>
                      <TxnRow txn={t} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  compact
                  title="No transactions this month"
                  message="Start with your allowance or today's lunch."
                  action={
                    <Button onClick={() => setQuickAdd(true)} className="rounded-full">
                      <Plus /> Add your first transaction
                    </Button>
                  }
                />
              )}
            </section>

            <div className="grid gap-5">
              <section className="relative overflow-hidden rounded-3xl pw-tip p-7 text-primary-foreground shadow-lg" aria-labelledby="tip-title">
                <div className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full bg-primary-foreground/10" />
                <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
                  <div>
                    <h2 id="tip-title" className="flex items-center gap-2 text-2xl font-semibold">
                      Smart Savings Tip <Lightbulb className="size-5 fill-orange text-orange" aria-hidden />
                    </h2>
                    <p className="mt-3 text-lg leading-relaxed opacity-95">{savingsTip(summary, data.slices)}</p>
                    <p className="mt-1 text-xs uppercase tracking-wide opacity-70">From Penny · based on {monthLabel(ym)}</p>
                    <Link to="/reports" className="mt-5 inline-flex items-center gap-2 rounded-full bg-card px-6 py-3 font-semibold text-primary shadow-md hover:bg-card/90">
                      View Detailed Report <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </div>
                  <img src={piggy.url} alt="" width={176} height={176} loading="lazy" className="w-28 object-contain sm:w-44" />
                </div>
              </section>
              <WellnessCard detailed className="lg:hidden" />
            </div>
          </div>
        </div>
      )}

      <TransactionDialog open={quickAdd} onOpenChange={setQuickAdd} />
    </>
  );
}
