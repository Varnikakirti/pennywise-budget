import { describe, expect, it } from "vitest";
import {
  budgetLevel,
  categoryBreakdown,
  dailySeries,
  filterMonth,
  summarize,
  type TxnLike,
} from "@/lib/finance";
import { formatINR, paiseToInput, parseAmountToPaise } from "@/lib/money";
import { addMonths, daysInMonth, monthEnd } from "@/lib/dates";

const txn = (type: "income" | "expense", rupees: number, date: string, cat: string | null = null): TxnLike => ({
  type,
  amount_paise: rupees * 100,
  category_id: cat,
  occurred_on: date,
});

describe("financial rules", () => {
  it("₹1,000 income and ₹125 expense leave a ₹875 remaining balance", () => {
    const s = summarize([txn("income", 1000, "2026-12-01"), txn("expense", 125, "2026-12-02")]);
    expect(s.incomePaise).toBe(100000);
    expect(s.expensePaise).toBe(12500);
    expect(s.netPaise).toBe(87500);
    expect(formatINR(s.netPaise)).toBe("₹875");
    expect(s.savingsRate).toBeCloseTo(87.5);
  });

  it("savings rate is undefined without income and balance can go negative", () => {
    const s = summarize([txn("expense", 300, "2026-12-02")]);
    expect(s.savingsRate).toBeNull();
    expect(s.netPaise).toBe(-30000);
  });

  it("matches the brief's example: 12,000 earned, 8,500 spent is 29.2% saved", () => {
    const s = summarize([txn("income", 12000, "2025-04-01"), txn("expense", 8500, "2025-04-10")]);
    expect(s.netPaise).toBe(350000);
    expect(s.savingsRate?.toFixed(1)).toBe("29.2");
  });

  it("category percentage is category spend over total spend", () => {
    const slices = categoryBreakdown(
      [txn("expense", 300, "2026-01-01", "food"), txn("expense", 100, "2026-01-02", "bus"), txn("income", 900, "2026-01-02", "pay")],
      (id) => id ?? "none",
    );
    expect(slices.map((s) => [s.name, s.percent])).toEqual([
      ["food", 75],
      ["bus", 25],
    ]);
    expect(categoryBreakdown([], (id) => id ?? "")).toEqual([]);
  });

  it("only counts transactions inside the selected month, across year boundaries", () => {
    const all = [txn("income", 500, "2025-12-31"), txn("income", 700, "2026-01-01"), txn("expense", 50, "2026-01-31"), txn("expense", 60, "2026-02-01")];
    const jan = summarize(filterMonth(all, { year: 2026, month: 1 }));
    expect(jan.incomePaise).toBe(70000);
    expect(jan.expensePaise).toBe(5000);
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  });

  it("handles different month lengths", () => {
    expect(daysInMonth({ year: 2024, month: 2 })).toBe(29);
    expect(daysInMonth({ year: 2025, month: 2 })).toBe(28);
    expect(monthEnd({ year: 2026, month: 4 })).toBe("2026-04-30");
    expect(dailySeries([], { year: 2025, month: 2 })).toHaveLength(28);
  });

  it("budget warnings trigger at 75%, 90% and 100%", () => {
    expect(budgetLevel(7400, 10000)).toBe("ok");
    expect(budgetLevel(7500, 10000)).toBe("warn75");
    expect(budgetLevel(9000, 10000)).toBe("warn90");
    expect(budgetLevel(10000, 10000)).toBe("over");
  });
});

describe("amount entry", () => {
  it("stores rupees as integer paise without float errors", () => {
    expect(parseAmountToPaise("125")).toBe(12500);
    expect(parseAmountToPaise("0.1")).toBe(10);
    expect(parseAmountToPaise("1,250.55")).toBe(125055);
    expect(paiseToInput(125055)).toBe("1250.55");
  });

  it("rejects zero, negative and malformed amounts", () => {
    for (const bad of ["0", "0.00", "-5", "abc", "", "1.234", "1e3"]) {
      expect(parseAmountToPaise(bad)).toBeNull();
    }
  });
});
