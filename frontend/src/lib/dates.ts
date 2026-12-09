/** Dates are plain "YYYY-MM-DD" strings in the user's local calendar, so no timezone shifts. */

export interface YearMonth {
  year: number;
  /** 1-12 */
  month: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function currentYearMonth(): YearMonth {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export function ymKey(ym: YearMonth): string {
  return `${ym.year}-${pad(ym.month)}`;
}

export function ymOfDate(iso: string): string {
  return iso.slice(0, 7);
}

export function daysInMonth(ym: YearMonth): number {
  return new Date(ym.year, ym.month, 0).getDate();
}

export function monthStart(ym: YearMonth): string {
  return `${ymKey(ym)}-01`;
}

export function monthEnd(ym: YearMonth): string {
  return `${ymKey(ym)}-${pad(daysInMonth(ym))}`;
}

export function addMonths(ym: YearMonth, delta: number): YearMonth {
  const index = ym.year * 12 + (ym.month - 1) + delta;
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 };
}

export function prevMonth(ym: YearMonth): YearMonth {
  return addMonths(ym, -1);
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? "";
}

export function monthLabel(ym: YearMonth): string {
  return `${monthName(ym.month)} ${ym.year}`;
}

export function shortMonthLabel(ym: YearMonth): string {
  return `${monthName(ym.month).slice(0, 3)} ${String(ym.year).slice(2)}`;
}

/** "2025-04-24" -> "Apr 24, 2025" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  const month = monthName(Number(m)).slice(0, 3);
  return `${month} ${Number(d)}, ${y ?? ""}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return toISODate(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
}

export function daysBetween(fromIso: string, toIso: string): number {
  const parse = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((parse(toIso) - parse(fromIso)) / 86400000);
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y ?? 0, (m ?? 1) - 1, d ?? 1);
  return date.getFullYear() === y && date.getMonth() + 1 === m && date.getDate() === d;
}
