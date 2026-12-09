import {
  addMonths,
  daysInMonth,
  monthEnd,
  monthLabel,
  monthStart,
  prevMonth,
  ymKey,
  type YearMonth,
} from "./dates";
import { formatINR } from "./money";

export interface TxnLike {
  type: "income" | "expense";
  amount_paise: number;
  category_id: string | null;
  occurred_on: string;
}

export interface Summary {
  incomePaise: number;
  expensePaise: number;
  /** Income minus expenses. This is net monthly savings, not a bank balance. */
  netPaise: number;
  /** Net / income * 100, or null when there is no income. */
  savingsRate: number | null;
  count: number;
}

export function inRange(t: TxnLike, from: string, to: string): boolean {
  return t.occurred_on >= from && t.occurred_on <= to;
}

export function filterRange<T extends TxnLike>(txns: readonly T[], from: string, to: string): T[] {
  return txns.filter((t) => inRange(t, from, to));
}

export function filterMonth<T extends TxnLike>(txns: readonly T[], ym: YearMonth): T[] {
  return filterRange(txns, monthStart(ym), monthEnd(ym));
}

export function summarize(txns: readonly TxnLike[]): Summary {
  let incomePaise = 0;
  let expensePaise = 0;
  for (const t of txns) {
    if (t.type === "income") incomePaise += t.amount_paise;
    else expensePaise += t.amount_paise;
  }
  const netPaise = incomePaise - expensePaise;
  return {
    incomePaise,
    expensePaise,
    netPaise,
    savingsRate: incomePaise > 0 ? (netPaise / incomePaise) * 100 : null,
    count: txns.length,
  };
}

/** Percentage change from previous to current, or null when there is nothing to compare with. */
export function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export interface CategorySlice {
  categoryId: string | null;
  name: string;
  amountPaise: number;
  /** Share of total expenses, 0 when there are no expenses. */
  percent: number;
}

export function categoryBreakdown(
  txns: readonly TxnLike[],
  nameOf: (categoryId: string | null) => string,
  type: "income" | "expense" = "expense",
): CategorySlice[] {
  const totals = new Map<string | null, number>();
  let total = 0;
  for (const t of txns) {
    if (t.type !== type) continue;
    totals.set(t.category_id, (totals.get(t.category_id) ?? 0) + t.amount_paise);
    total += t.amount_paise;
  }
  return [...totals.entries()]
    .map(([categoryId, amountPaise]) => ({
      categoryId,
      name: nameOf(categoryId),
      amountPaise,
      percent: total > 0 ? (amountPaise / total) * 100 : 0,
    }))
    .toSorted((a, b) => b.amountPaise - a.amountPaise);
}

/** Keeps the top slices and folds the rest into "Others" so a donut stays readable. */
export function topSlices(slices: readonly CategorySlice[], keep = 4): CategorySlice[] {
  if (slices.length <= keep + 1) return [...slices];
  const head = slices.slice(0, keep);
  const rest = slices.slice(keep);
  return [
    ...head,
    {
      categoryId: "__others__",
      name: "Others",
      amountPaise: rest.reduce((s, r) => s + r.amountPaise, 0),
      percent: rest.reduce((s, r) => s + r.percent, 0),
    },
  ];
}

export interface DayPoint {
  day: number;
  date: string;
  incomePaise: number;
  expensePaise: number;
  cumIncomePaise: number;
  cumExpensePaise: number;
}

export function dailySeries(txns: readonly TxnLike[], ym: YearMonth): DayPoint[] {
  const days = daysInMonth(ym);
  const key = ymKey(ym);
  const income: number[] = Array.from({ length: days }, () => 0);
  const expense: number[] = Array.from({ length: days }, () => 0);
  for (const t of txns) {
    if (!t.occurred_on.startsWith(key)) continue;
    const index = Number(t.occurred_on.slice(8, 10)) - 1;
    if (index < 0 || index >= days) continue;
    if (t.type === "income") income[index] = (income[index] ?? 0) + t.amount_paise;
    else expense[index] = (expense[index] ?? 0) + t.amount_paise;
  }
  const points: DayPoint[] = [];
  let ci = 0;
  let ce = 0;
  for (let i = 0; i < days; i += 1) {
    const inc = income[i] ?? 0;
    const exp = expense[i] ?? 0;
    ci += inc;
    ce += exp;
    points.push({
      day: i + 1,
      date: `${key}-${String(i + 1).padStart(2, "0")}`,
      incomePaise: inc,
      expensePaise: exp,
      cumIncomePaise: ci,
      cumExpensePaise: ce,
    });
  }
  return points;
}

export interface MonthPoint extends Summary {
  ym: YearMonth;
  key: string;
}

/** Summaries for `count` months ending at `end` (inclusive), oldest first. */
export function monthlySeries(txns: readonly TxnLike[], end: YearMonth, count: number): MonthPoint[] {
  const out: MonthPoint[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const ym = addMonths(end, -i);
    out.push({ ...summarize(filterMonth(txns, ym)), ym, key: ymKey(ym) });
  }
  return out;
}

export type BudgetLevel = "ok" | "warn75" | "warn90" | "over";

export function budgetPercent(spentPaise: number, budgetPaise: number): number {
  return budgetPaise > 0 ? (spentPaise / budgetPaise) * 100 : 0;
}

export function budgetLevel(spentPaise: number, budgetPaise: number): BudgetLevel {
  const pct = budgetPercent(spentPaise, budgetPaise);
  if (pct >= 100) return "over";
  if (pct >= 90) return "warn90";
  if (pct >= 75) return "warn75";
  return "ok";
}

export interface WellnessScore {
  /** 0-100, or null when there is not enough data to score. */
  score: number | null;
  label: string;
  explanation: string;
  parts: { label: string; points: number; max: number }[];
}

/**
 * Wellness score out of 100 for one month:
 *  - up to 50 points for the savings rate (20% or more saved earns all 50)
 *  - up to 30 points for staying within the monthly budget (or, with no budget, within income)
 *  - up to 20 points for a balanced spread (no single category above half of spending)
 */
export function wellnessScore(
  summary: Summary,
  slices: readonly CategorySlice[],
  budgetPaise: number | null,
): WellnessScore {
  if (summary.count === 0) {
    return {
      score: null,
      label: "No data yet",
      explanation: "Add a few transactions and your score will appear here.",
      parts: [],
    };
  }
  const rate = summary.savingsRate;
  const savingsPoints =
    rate === null ? 0 : Math.round(Math.max(0, Math.min(1, rate / 20)) * 50);

  let budgetPoints: number;
  if (budgetPaise !== null && budgetPaise > 0) {
    const used = summary.expensePaise / budgetPaise;
    budgetPoints = used <= 1 ? 30 : Math.round(Math.max(0, 1 - (used - 1) * 2) * 30);
  } else if (summary.incomePaise > 0) {
    const used = summary.expensePaise / summary.incomePaise;
    budgetPoints = used <= 1 ? 30 : Math.round(Math.max(0, 1 - (used - 1) * 2) * 30);
  } else {
    budgetPoints = 0;
  }

  const topShare = slices[0]?.percent ?? 0;
  const balancePoints =
    summary.expensePaise === 0
      ? 20
      : topShare <= 50
        ? 20
        : Math.round(Math.max(0, 1 - (topShare - 50) / 50) * 20);

  const score = savingsPoints + budgetPoints + balancePoints;
  const label =
    score >= 80
      ? "You're doing great!"
      : score >= 60
        ? "Good — keep going!"
        : score >= 40
          ? "Room to improve"
          : "Needs attention";
  const rateText =
    rate === null ? "no income recorded yet" : `a savings rate of ${rate.toFixed(1)}%`;
  const budgetText =
    budgetPaise !== null && budgetPaise > 0
      ? `${Math.round((summary.expensePaise / budgetPaise) * 100)}% of your budget used`
      : "spending compared with income";
  return {
    score,
    label,
    explanation: `Based on ${rateText}, ${budgetText}, and how evenly your spending is spread across categories.`,
    parts: [
      { label: "Savings rate", points: savingsPoints, max: 50 },
      { label: "Budget discipline", points: budgetPoints, max: 30 },
      { label: "Balanced spending", points: balancePoints, max: 20 },
    ],
  };
}

export interface MonthlyReport {
  headline: string;
  paragraphs: string[];
  improvements: string[];
  attention: string[];
}

/** Plain-language monthly report built only from the numbers passed in. */
export function buildMonthlyReport(
  txns: readonly TxnLike[],
  ym: YearMonth,
  nameOf: (categoryId: string | null) => string,
  budgetPaise: number | null,
): MonthlyReport {
  const month = filterMonth(txns, ym);
  const previous = filterMonth(txns, prevMonth(ym));
  const s = summarize(month);
  const p = summarize(previous);
  const slices = categoryBreakdown(month, nameOf);
  const prevSlices = categoryBreakdown(previous, nameOf);
  const label = monthLabel(ym);

  if (s.count === 0) {
    return {
      headline: `No transactions recorded for ${label} yet.`,
      paragraphs: ["Add income and expenses to generate your monthly report."],
      improvements: [],
      attention: [],
    };
  }

  const paragraphs: string[] = [];
  const top = slices[0];
  let main = `You earned ${formatINR(s.incomePaise)} in ${label} and spent ${formatINR(s.expensePaise)}.`;
  if (s.netPaise >= 0) {
    main += ` Your net savings were ${formatINR(s.netPaise)}`;
    main += s.savingsRate === null ? "." : `, representing ${s.savingsRate.toFixed(1)}% of your income.`;
  } else {
    main += ` You spent ${formatINR(-s.netPaise)} more than you earned.`;
  }
  if (top) main += ` ${top.name} was your highest spending category at ${formatINR(top.amountPaise)} (${top.percent.toFixed(0)}% of spending).`;
  paragraphs.push(main);

  const improvements: string[] = [];
  const attention: string[] = [];

  if (p.count > 0) {
    const change = pctChange(s.expensePaise, p.expensePaise);
    if (change !== null) {
      const dir = change <= 0 ? "less" : "more";
      paragraphs.push(
        `Compared with ${monthLabel(prevMonth(ym))}, you spent ${Math.abs(change).toFixed(0)}% ${dir} (${formatINR(p.expensePaise)} → ${formatINR(s.expensePaise)}) and your net savings moved from ${formatINR(p.netPaise)} to ${formatINR(s.netPaise)}.`,
      );
      if (change < 0) improvements.push(`Overall spending fell by ${Math.abs(change).toFixed(0)}% versus last month.`);
      if (change > 10) attention.push(`Overall spending rose by ${change.toFixed(0)}% versus last month.`);
    }
    const prevBy = new Map(prevSlices.map((x) => [x.categoryId, x.amountPaise]));
    for (const slice of slices) {
      const before = prevBy.get(slice.categoryId);
      if (before === undefined || before <= 0) continue;
      const delta = pctChange(slice.amountPaise, before);
      if (delta === null) continue;
      if (delta <= -10) improvements.push(`${slice.name} spending dropped ${Math.abs(delta).toFixed(0)}% (${formatINR(before)} → ${formatINR(slice.amountPaise)}).`);
      if (delta >= 20) attention.push(`${slice.name} spending rose ${delta.toFixed(0)}% (${formatINR(before)} → ${formatINR(slice.amountPaise)}).`);
    }
  } else {
    paragraphs.push("There is no data for the previous month to compare against yet.");
  }

  if (s.savingsRate !== null && s.savingsRate >= 20) improvements.push(`You saved ${s.savingsRate.toFixed(1)}% of your income — above the 20% guideline.`);
  if (s.netPaise < 0) attention.push("Expenses were higher than income this month.");
  if (top && top.percent > 50) attention.push(`${top.name} made up ${top.percent.toFixed(0)}% of all spending.`);
  if (budgetPaise !== null && budgetPaise > 0) {
    const used = budgetPercent(s.expensePaise, budgetPaise);
    if (used >= 100) attention.push(`You used ${used.toFixed(0)}% of your ${formatINR(budgetPaise)} budget.`);
    else improvements.push(`You stayed within budget, using ${used.toFixed(0)}% of ${formatINR(budgetPaise)}.`);
  }

  return {
    headline: `${label} at a glance`,
    paragraphs,
    improvements: improvements.slice(0, 5),
    attention: attention.slice(0, 5),
  };
}

/** One short, data-backed savings tip for the dashboard. */
export function savingsTip(summary: Summary, slices: readonly CategorySlice[]): string {
  if (summary.count === 0) return "Add your first income and expense to get a personalised savings tip from Penny.";
  const top = slices[0];
  if (summary.incomePaise === 0) {
    return `You've recorded ${formatINR(summary.expensePaise)} of spending but no income yet. Add your income so Penny can work out your savings rate.`;
  }
  if (summary.netPaise < 0) {
    return `You've spent ${formatINR(-summary.netPaise)} more than you earned this month.${top ? ` Start with ${top.name} — it's ${formatINR(top.amountPaise)} of your spending.` : ""}`;
  }
  const rate = summary.savingsRate ?? 0;
  if (rate >= 20) {
    return `You've saved ${rate.toFixed(1)}% of your income this month! Keep going, you're on track.`;
  }
  if (top) {
    const cut = Math.round(top.amountPaise * 0.1);
    return `You're saving ${rate.toFixed(1)}% of your income. Trimming ${top.name} by 10% would free up ${formatINR(cut)} more.`;
  }
  return `You're saving ${rate.toFixed(1)}% of your income this month. Aim for 20% to build a healthy cushion.`;
}
