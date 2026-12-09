import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import confetti from "canvas-confetti";
import { PiggyBank, Plus, Trash2, Trophy } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { EmptyState, LoadingBlock } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { check, contributionsQuery, errorMessage, goalsQuery, useRefresh, type Goal } from "@/lib/data";
import { daysBetween, formatDate, todayISO } from "@/lib/dates";
import { parseAmountToPaise } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/goals")({
  head: () => ({ meta: [{ title: "Savings Goals — Pennywise" }] }),
  component: Goals,
});

const CONFETTI_COLORS = ["#1f6f6b", "#bfe6d6", "#f4c9a8", "#f6efe2", "#e08a3c"];

function celebrate() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const end = Date.now() + 1200;
  void confetti({ particleCount: 140, spread: 90, origin: { y: 0.6 }, colors: CONFETTI_COLORS });
  const frame = () => {
    void confetti({ particleCount: 4, angle: 60, spread: 55, origin: { x: 0 }, colors: CONFETTI_COLORS });
    void confetti({ particleCount: 4, angle: 120, spread: 55, origin: { x: 1 }, colors: CONFETTI_COLORS });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  frame();
}

function GoalCard({ goal }: { goal: Goal }) {
  const { fmt } = useApp();
  const refresh = useRefresh();
  const [amount, setAmount] = useState("");
  const pct = Math.min(100, (goal.saved_amount_paise / goal.target_amount_paise) * 100);
  const left = goal.target_amount_paise - goal.saved_amount_paise;
  const days = goal.target_date ? daysBetween(todayISO(), goal.target_date) : null;

  const contribute = async (e: FormEvent) => {
    e.preventDefault();
    const paise = parseAmountToPaise(amount);
    if (paise === null) return void toast.error("Enter an amount greater than zero.");
    try {
      check(await supabase.from("goal_contributions").insert({ goal_id: goal.id, amount_paise: paise }));
      setAmount("");
      await refresh("goals", "contributions");
      if (paise >= left) {
        celebrate();
        toast.success(`Goal reached: ${goal.title} — amazing!`);
      } else toast.success("Contribution added");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const remove = async () => {
    if (!window.confirm(`Delete "${goal.title}" and its contributions?`)) return;
    try {
      check(await supabase.from("savings_goals").delete().eq("id", goal.id));
      await refresh("goals", "contributions");
      toast.success("Goal deleted");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <article className="pw-card p-6" data-testid={`goal-card-${goal.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-orange-soft text-orange"><Trophy className="size-5" /></span>
          <div>
            <h3 className="text-xl font-semibold">{goal.title}</h3>
            {goal.target_date && <p className="text-sm text-muted-foreground">by {formatDate(goal.target_date)}{days !== null && days >= 0 ? ` · ${days} days left` : ""}</p>}
          </div>
        </div>
        <Button size="icon" variant="ghost" className="text-destructive" aria-label="Delete goal" onClick={() => void remove()} data-testid={`goal-delete-${goal.id}`}><Trash2 /></Button>
      </div>
      {goal.description && <p className="mt-3 text-sm text-muted-foreground">{goal.description}</p>}
      <p className="mt-4 font-serif text-2xl font-bold" data-testid={`goal-saved-${goal.id}`}>{fmt(goal.saved_amount_paise)} <span className="text-base font-normal text-muted-foreground">of {fmt(goal.target_amount_paise)}</span></p>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} /></div>
      <p className="mt-1.5 text-sm text-muted-foreground">{pct.toFixed(0)}% · {left > 0 ? `${fmt(left)} to go` : "Completed"}</p>
      <form onSubmit={(e) => void contribute(e)} className="mt-4 flex gap-2">
        <Input inputMode="decimal" placeholder="Add amount" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-full" aria-label="Contribution amount" data-testid={`goal-contribute-input-${goal.id}`} />
        <Button type="submit" className="h-10 rounded-full" data-testid={`goal-contribute-btn-${goal.id}`}><PiggyBank /> Save</Button>
      </form>
    </article>
  );
}

function Goals() {
  const { fmt } = useApp();
  const goals = useQuery(goalsQuery);
  const contributions = useQuery(contributionsQuery);
  const refresh = useRefresh();
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const paise = parseAmountToPaise(target);
    if (title.trim() === "") return void toast.error("Give your goal a name.");
    if (paise === null) return void toast.error("Enter a target greater than zero.");
    try {
      check(await supabase.from("savings_goals").insert({ title: title.trim(), target_amount_paise: paise, target_date: date === "" ? null : date, description: description.trim() === "" ? null : description.trim() }));
      setTitle(""); setTarget(""); setDate(""); setDescription("");
      await refresh("goals");
      toast.success("Goal created");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const list = goals.data ?? [];
  const totalSaved = list.reduce((s, g) => s + g.saved_amount_paise, 0);
  const goalName = (id: string) => list.find((g) => g.id === id)?.title ?? "Goal";

  return (
    <>
      <PageHeader title="Savings Goals" subtitle={`You've saved ${fmt(totalSaved)} across ${list.length} goal${list.length === 1 ? "" : "s"}.`} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid h-fit gap-5 md:grid-cols-2">
          {goals.isLoading ? <LoadingBlock /> : list.length === 0 ? (
            <div className="pw-card md:col-span-2"><EmptyState title="No goals yet" message="A new laptop, a trip, an emergency fund — create your first goal." /></div>
          ) : list.map((g) => <GoalCard key={g.id} goal={g} />)}
        </div>
        <div className="grid h-fit gap-5">
          <form onSubmit={(e) => void create(e)} className="pw-card grid gap-3 p-6" data-testid="goal-create-form">
            <h2 className="text-2xl font-semibold">New goal</h2>
            <div className="grid gap-1.5"><Label htmlFor="g-title">Name</Label><Input id="g-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} className="h-11 rounded-full" data-testid="goal-title-input" /></div>
            <div className="grid gap-1.5"><Label htmlFor="g-target">Target (₹)</Label><Input id="g-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} className="h-11 rounded-full" data-testid="goal-target-input" /></div>
            <div className="grid gap-1.5"><Label htmlFor="g-date">Target date (optional)</Label><Input id="g-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-11 rounded-full" data-testid="goal-date-input" /></div>
            <div className="grid gap-1.5"><Label htmlFor="g-desc">Description (optional)</Label><Input id="g-desc" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className="h-11 rounded-full" data-testid="goal-description-input" /></div>
            <Button type="submit" className="h-11 rounded-full" data-testid="goal-create-btn"><Plus /> Create goal</Button>
          </form>
          <section className="pw-card p-6" data-testid="goal-contributions">
            <h2 className="mb-2 text-xl font-semibold">Recent contributions</h2>
            {(contributions.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No contributions yet.</p> : (
              <ul className="divide-y text-sm">
                {(contributions.data ?? []).slice(0, 8).map((c) => (
                  <li key={c.id} className="flex justify-between py-2"><span>{goalName(c.goal_id)} · {formatDate(c.contributed_on)}</span><span className="font-semibold text-income">+ {fmt(c.amount_paise)}</span></li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
