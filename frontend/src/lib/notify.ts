import { addDays, currentYearMonth, daysBetween, formatDate, monthLabel, prevMonth, ymKey, type YearMonth } from "./dates";
import type { Budget, Category, Goal, Profile, Recurring, Txn } from "./data";
import { categoryBudgetsFor, overallBudgetFor } from "./data";
import { budgetPercent, categoryBreakdown, filterMonth, pctChange, summarize } from "./finance";
import { formatINR } from "./money";

export interface NotificationDraft {
  dedupe_key: string;
  kind: string;
  title: string;
  message: string;
}

interface Input {
  txns: readonly Txn[];
  budgets: readonly Budget[];
  categories: readonly Category[];
  goals: readonly Goal[];
  recurring: readonly Recurring[];
  profile: Profile;
  today: string;
  ym?: YearMonth;
}

const THRESHOLDS = [100, 90, 75];

function thresholdText(level: number): string {
  if (level >= 100) return "You've used 100% or more";
  return `You've used ${level}% or more`;
}

/** Builds every notification the user's real data currently supports. Each has a stable key so it is only stored once. */
export function buildNotifications(input: Input): NotificationDraft[] {
  const { txns, budgets, categories, goals, recurring, profile, today } = input;
  const ym = input.ym ?? currentYearMonth();
  const key = ymKey(ym);
  const out: NotificationDraft[] = [];
  const nameOf = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "Uncategorised";
  const month = filterMonth(txns, ym);
  const summary = summarize(month);

  if (profile.notify_budget) {
    const overall = overallBudgetFor(budgets, profile, ym);
    if (overall.amountPaise !== null) {
      const pct = budgetPercent(summary.expensePaise, overall.amountPaise);
      const level = THRESHOLDS.find((t) => pct >= t);
      if (level !== undefined) {
        out.push({
          dedupe_key: `budget:${key}:overall:${level}`,
          kind: "budget",
          title: level >= 100 ? "Monthly budget exceeded" : `Monthly budget ${level}% used`,
          message: `${thresholdText(level)} of your ${formatINR(overall.amountPaise)} budget for ${monthLabel(ym)} — ${formatINR(summary.expensePaise)} spent so far.`,
        });
      }
    }
    const spentBy = new Map(categoryBreakdown(month, nameOf).map((s) => [s.categoryId, s.amountPaise]));
    for (const b of categoryBudgetsFor(budgets, ym)) {
      const spent = spentBy.get(b.category_id) ?? 0;
      const pct = budgetPercent(spent, b.amount_paise);
      const level = THRESHOLDS.find((t) => pct >= t);
      if (level === undefined) continue;
      out.push({
        dedupe_key: `budget:${key}:${b.category_id ?? "none"}:${level}`,
        kind: "budget",
        title: level >= 100 ? `${nameOf(b.category_id)} budget exceeded` : `${nameOf(b.category_id)} budget ${level}% used`,
        message: `${thresholdText(level)} of your ${formatINR(b.amount_paise)} ${nameOf(b.category_id)} budget — ${formatINR(spent)} spent in ${monthLabel(ym)}.`,
      });
    }
  }

  if (profile.notify_recurring) {
    const horizon = addDays(today, 3);
    for (const r of recurring) {
      if (!r.active || !r.reminder) continue;
      if (r.next_due_date < today || r.next_due_date > horizon) continue;
      const days = daysBetween(today, r.next_due_date);
      const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
      out.push({
        dedupe_key: `recurring:${r.id}:${r.next_due_date}`,
        kind: "recurring",
        title: `${r.name} is due ${when}`,
        message: `${r.type === "income" ? "Scheduled income" : "Scheduled payment"} of ${formatINR(r.amount_paise)} on ${formatDate(r.next_due_date)}.`,
      });
    }
  }

  if (profile.notify_goals) {
    for (const g of goals) {
      if (g.target_amount_paise <= 0) continue;
      const pct = (g.saved_amount_paise / g.target_amount_paise) * 100;
      const milestone = [100, 75, 50, 25].find((m) => pct >= m);
      if (milestone === undefined) continue;
      out.push({
        dedupe_key: `goal:${g.id}:${milestone}`,
        kind: "goal",
        title: milestone >= 100 ? `Goal reached: ${g.title}` : `${g.title} is ${milestone}% funded`,
        message:
          milestone >= 100
            ? `You saved ${formatINR(g.saved_amount_paise)} and reached your ${formatINR(g.target_amount_paise)} target. Well done!`
            : milestone >= 75
              ? `You're getting close to reaching your savings goal — ${formatINR(g.target_amount_paise - g.saved_amount_paise)} to go.`
              : `You've saved ${formatINR(g.saved_amount_paise)} of ${formatINR(g.target_amount_paise)}.`,
      });
    }
  }

  if (profile.notify_reports) {
    const last = prevMonth(ym);
    const lastTxns = filterMonth(txns, last);
    if (lastTxns.length > 0) {
      const s = summarize(lastTxns);
      const before = summarize(filterMonth(txns, prevMonth(last)));
      const top = categoryBreakdown(lastTxns, nameOf)[0];
      const change = pctChange(s.expensePaise, before.expensePaise);
      let message = `You earned ${formatINR(s.incomePaise)} and spent ${formatINR(s.expensePaise)} in ${monthLabel(last)}.`;
      if (change !== null) message += ` You spent ${Math.abs(change).toFixed(0)}% ${change <= 0 ? "less" : "more"} than the month before.`;
      if (top) message += ` ${top.name} was your highest spending category.`;
      out.push({
        dedupe_key: `report:${ymKey(last)}`,
        kind: "report",
        title: `Your ${monthLabel(last)} report is ready`,
        message,
      });
    }
  }

  return out;
}
