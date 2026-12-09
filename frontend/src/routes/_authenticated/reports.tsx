import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Download, Sparkles, ThumbsUp } from "lucide-react";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApp } from "@/components/app/app-context";
import { LegendDot, SliceLegend, SpendingDonut, tooltipStyle } from "@/components/app/charts";
import { EmptyState, LoadingBlock } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { WellnessCard } from "@/components/app/wellness-card";
import { Button } from "@/components/ui/button";
import { downloadCsv, toCsv } from "@/lib/csv";
import { overallBudgetFor, useBudgets, useCategories, useTransactions } from "@/lib/data";
import { monthLabel, shortMonthLabel } from "@/lib/dates";
import { buildMonthlyReport, categoryBreakdown, filterMonth, monthlySeries, summarize, topSlices } from "@/lib/finance";
import { compactRupees, paiseToInput } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Reports — Pennywise" }] }),
  component: Reports,
});

function Reports() {
  const { ym, fmt, profile } = useApp();
  const { txns, isLoading } = useTransactions();
  const { nameOf } = useCategories();
  const { budgets } = useBudgets();

  const data = useMemo(() => {
    const month = filterMonth(txns, ym);
    const budget = overallBudgetFor(budgets, profile, ym).amountPaise;
    const slices = categoryBreakdown(month, nameOf);
    const incomeSlices = categoryBreakdown(
      month.filter((t) => t.type === "income").map((t) => ({ ...t, type: "expense" as const })),
      nameOf,
    );
    return {
      summary: summarize(month),
      slices,
      incomeSlices,
      series: monthlySeries(txns, ym, 6).map((p) => ({ label: shortMonthLabel(p.ym), income: p.incomePaise, expense: p.expensePaise })),
      report: buildMonthlyReport(txns, ym, nameOf, budget),
    };
  }, [txns, ym, nameOf, budgets, profile]);

  const exportCsv = () => {
    const rows = [
      ...data.incomeSlices.map((s) => ["income", s.name, paiseToInput(s.amountPaise), s.percent.toFixed(1)]),
      ...data.slices.map((s) => ["expense", s.name, paiseToInput(s.amountPaise), s.percent.toFixed(1)]),
    ];
    downloadCsv(`pennywise-report-${ym.year}-${ym.month}.csv`, toCsv(["Type", "Category", "Total (INR)", "Share %"], rows));
  };

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`Category totals and trends for ${monthLabel(ym)}.`}
        showMonth
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={data.summary.count === 0} className="h-11 rounded-full" data-testid="report-export-btn">
            <Download /> Export CSV
          </Button>
        }
      />
      {isLoading ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-5">
          <section className="grid gap-4 sm:grid-cols-3" aria-label="Month totals">
            <div className="pw-card p-5"><p className="text-muted-foreground">Total income</p><p className="font-serif text-3xl font-bold text-income" data-testid="report-income">{fmt(data.summary.incomePaise)}</p></div>
            <div className="pw-card p-5"><p className="text-muted-foreground">Total expenses</p><p className="font-serif text-3xl font-bold text-expense" data-testid="report-expense">{fmt(data.summary.expensePaise)}</p></div>
            <div className="pw-card p-5"><p className="text-muted-foreground">Monthly balance</p><p className="font-serif text-3xl font-bold" data-testid="report-balance">{fmt(data.summary.netPaise)}</p></div>
          </section>

          <section className="pw-card p-6" aria-labelledby="ai-report">
            <h2 id="ai-report" className="flex items-center gap-2 text-2xl font-semibold"><Sparkles className="size-5 text-primary" /> Penny's monthly summary</h2>
            <p className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">Rule-based summary computed from your own numbers</p>
            <p className="mt-4 font-serif text-xl font-semibold" data-testid="report-headline">{data.report.headline}</p>
            {data.report.paragraphs.map((p) => <p key={p} className="mt-2 text-muted-foreground">{p}</p>)}
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {data.report.improvements.length > 0 && (
                <ul className="rounded-2xl bg-mint/60 p-4 text-sm">
                  {data.report.improvements.map((i) => <li key={i} className="flex gap-2 py-1"><ThumbsUp className="mt-0.5 size-4 shrink-0 text-income" />{i}</li>)}
                </ul>
              )}
              {data.report.attention.length > 0 && (
                <ul className="rounded-2xl bg-peach-soft/70 p-4 text-sm">
                  {data.report.attention.map((i) => <li key={i} className="flex gap-2 py-1"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-expense" />{i}</li>)}
                </ul>
              )}
            </div>
          </section>

          <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
            <section className="pw-card p-6" aria-labelledby="trend-title">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 id="trend-title" className="text-2xl font-semibold">Last 6 months</h2>
                <div className="flex gap-5"><LegendDot color="var(--chart-1)" label="Income" /><LegendDot color="var(--chart-2)" label="Expenses" /></div>
              </div>
              <div className="h-72" data-testid="report-trend-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.series}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} />
                    <YAxis tickFormatter={compactRupees} tickLine={false} axisLine={false} width={48} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(Number(v))} />
                    <Bar dataKey="income" name="Income" fill="var(--chart-1)" radius={[8, 8, 0, 0]} />
                    <Bar dataKey="expense" name="Expenses" fill="var(--chart-2)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="pw-card p-6" aria-labelledby="cat-title">
              <h2 id="cat-title" className="mb-4 text-2xl font-semibold">Spending by category</h2>
              {data.slices.length > 0 ? (
                <div className="grid items-center gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
                  <SpendingDonut slices={topSlices(data.slices, 5)} totalLabel={fmt(data.summary.expensePaise)} fmt={fmt} />
                  <SliceLegend slices={topSlices(data.slices, 5)} />
                </div>
              ) : (
                <EmptyState compact title="No expenses this month" message="Category totals appear once you add expenses." />
              )}
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <CategoryTable title="Expense totals" slices={data.slices} fmt={fmt} testid="report-expense-table" />
            <CategoryTable title="Income totals" slices={data.incomeSlices} fmt={fmt} testid="report-income-table" />
          </div>
          <WellnessCard detailed />
        </div>
      )}
    </>
  );
}

function CategoryTable({ title, slices, fmt, testid }: { title: string; slices: { name: string; amountPaise: number; percent: number }[]; fmt: (p: number) => string; testid: string }) {
  return (
    <section className="pw-card p-6" data-testid={testid}>
      <h2 className="mb-3 text-xl font-semibold">{title}</h2>
      {slices.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing recorded.</p>
      ) : (
        <table className="w-full text-sm">
          <tbody className="divide-y">
            {slices.map((s) => (
              <tr key={s.name}>
                <td className="py-2.5">{s.name}</td>
                <td className="py-2.5 text-right text-muted-foreground">{s.percent.toFixed(1)}%</td>
                <td className="py-2.5 text-right font-serif font-semibold">{fmt(s.amountPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
