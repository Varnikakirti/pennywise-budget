import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CategorySlice, DayPoint } from "@/lib/finance";
import { compactRupees } from "@/lib/money";

export const SLICE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--orange)",
  "var(--soft-teal)",
  "var(--expense)",
];

export function sliceColor(index: number): string {
  return SLICE_COLORS[index % SLICE_COLORS.length] ?? "var(--chart-1)";
}

export const tooltipStyle = {
  borderRadius: 14,
  border: "1px solid var(--border)",
  background: "var(--card)",
  color: "var(--foreground)",
  boxShadow: "var(--shadow-card)",
  fontSize: 13,
};

export function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <span className="size-3 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

export function IncomeExpenseChart({ points, fmt }: { points: DayPoint[]; fmt: (paise: number) => string }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="pw-income" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="pw-expense" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.3} />
            <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} interval="preserveStartEnd" minTickGap={18} />
        <YAxis tickLine={false} axisLine={false} width={44} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={(v) => compactRupees(Number(v))} />
        <Tooltip
          contentStyle={tooltipStyle}
          labelFormatter={(label) => `Day ${String(label)} — total so far`}
          formatter={(value, name) => [fmt(Number(value)), name === "cumIncomePaise" ? "Income" : "Expenses"]}
        />
        <Area type="monotone" dataKey="cumIncomePaise" stroke="var(--chart-1)" strokeWidth={2.5} fill="url(#pw-income)" dot={false} activeDot={{ r: 5 }} />
        <Area type="monotone" dataKey="cumExpensePaise" stroke="var(--chart-2)" strokeWidth={2.5} fill="url(#pw-expense)" dot={false} activeDot={{ r: 5 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function SpendingDonut({
  slices,
  totalLabel,
  fmt,
  size = 210,
}: {
  slices: CategorySlice[];
  totalLabel: string;
  fmt: (paise: number) => string;
  size?: number;
}) {
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={slices} dataKey="amountPaise" nameKey="name" innerRadius="58%" outerRadius="100%" paddingAngle={1.5} stroke="var(--card)" strokeWidth={2}>
            {slices.map((slice, index) => (
              <Cell key={slice.categoryId ?? "none"} fill={sliceColor(index)} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [fmt(Number(value)), String(name)]} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-serif text-xl font-bold">{totalLabel}</span>
        <span className="text-sm text-muted-foreground">Total</span>
      </div>
    </div>
  );
}

export function SliceLegend({ slices }: { slices: CategorySlice[] }) {
  return (
    <ul className="grid gap-3">
      {slices.map((slice, index) => (
        <li key={slice.categoryId ?? "none"} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <span className="size-3.5 rounded-full" style={{ background: sliceColor(index) }} />
          <span className="truncate">{slice.name}</span>
          <span className="font-serif font-semibold">{slice.percent.toFixed(0)}%</span>
        </li>
      ))}
    </ul>
  );
}

/** Small decorative trend line drawn from real daily values. */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const width = 240;
  const height = 48;
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const span = max - min;
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const y = (v: number) => (span === 0 ? height - 6 : height - 6 - ((v - min) / span) * (height - 12));
  const line = values.length === 0 ? `M0 ${height - 6} L${width} ${height - 6}` : values.map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-12 w-full" aria-hidden>
      <path d={`${line} L${width} ${height} L0 ${height} Z`} fill={color} opacity={0.14} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
