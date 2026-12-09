import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addMonths, currentYearMonth, monthLabel, monthName, type YearMonth } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useApp } from "./app-context";

const MONTH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function MonthSelect() {
  const { ym, setYm } = useApp();
  const pick = (next: YearMonth) => setYm(next);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-11 rounded-full bg-card px-4 text-sm font-medium" aria-label={`Month: ${monthLabel(ym)}`}>
          <CalendarDays className="size-4" />
          {monthLabel(ym)}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <Button variant="ghost" size="icon" aria-label="Previous year" onClick={() => pick({ year: ym.year - 1, month: ym.month })}>
            <ChevronLeft />
          </Button>
          <span className="font-serif text-lg font-semibold">{ym.year}</span>
          <Button variant="ghost" size="icon" aria-label="Next year" onClick={() => pick({ year: ym.year + 1, month: ym.month })}>
            <ChevronRight />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {MONTH_NUMBERS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => pick({ year: ym.year, month: m })}
              className={cn(
                "rounded-xl px-2 py-2 text-sm transition-colors",
                m === ym.month ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
              )}
            >
              {monthName(m).slice(0, 3)}
            </button>
          ))}
        </div>
        <div className="mt-3 flex justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => pick(addMonths(ym, -1))}>
            <ChevronLeft /> Previous
          </Button>
          <Button variant="secondary" size="sm" onClick={() => pick(currentYearMonth())}>
            This month
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
