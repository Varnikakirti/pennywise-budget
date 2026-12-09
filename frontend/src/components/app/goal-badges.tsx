import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Trophy } from "lucide-react";
import { useApp } from "@/components/app/app-context";
import { goalsQuery } from "@/lib/data";

export function GoalBadges() {
  const { fmt } = useApp();
  const goals = useQuery(goalsQuery);
  const done = (goals.data ?? []).filter((g) => g.saved_amount_paise >= g.target_amount_paise);
  if (done.length === 0) return null;
  return (
    <section aria-label="Completed savings goals" className="pw-card flex flex-wrap items-center gap-3 p-4" data-testid="goal-badges">
      <span className="text-sm font-semibold text-muted-foreground">Goals completed</span>
      {done.map((g, i) => (
        <Link
          key={g.id}
          to="/goals"
          title={`${g.title} — ${fmt(g.target_amount_paise)} saved`}
          className="inline-flex animate-in fade-in zoom-in-95 items-center gap-1.5 rounded-full bg-orange-soft py-1.5 pl-1.5 pr-3 text-sm font-medium text-foreground transition-transform hover:-translate-y-0.5"
          style={{ animationDelay: `${i * 60}ms` }}
          data-testid={`goal-badge-${g.id}`}
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-orange text-white"><Trophy className="size-3.5" /></span>
          {g.title}
        </Link>
      ))}
    </section>
  );
}
