import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { CategoryIcon } from "@/components/app/category-icon";
import { EmptyState, LoadingBlock } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Amount } from "@/components/app/txn-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { check, errorMessage, FREQUENCIES, recurringQuery, toFrequency, useCategories, useRefresh, type Frequency, type Recurring, type TxnType } from "@/lib/data";
import { formatDate, todayISO } from "@/lib/dates";
import { parseAmountToPaise } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/recurring")({
  head: () => ({ meta: [{ title: "Recurring — Pennywise" }] }),
  component: RecurringPage,
});

function RecurringPage() {
  const { fmt } = useApp();
  const q = useQuery(recurringQuery);
  const { categories, nameOf } = useCategories();
  const refresh = useRefresh();
  const [name, setName] = useState("");
  const [type, setType] = useState<TxnType>("expense");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("monthly");
  const [start, setStart] = useState(todayISO());

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const paise = parseAmountToPaise(amount);
    if (name.trim() === "") return void toast.error("Give it a name, like Netflix or Rent.");
    if (paise === null) return void toast.error("Enter an amount greater than zero.");
    try {
      check(await supabase.from("recurring_transactions").insert({ name: name.trim(), type, amount_paise: paise, category_id: categoryId === "" ? null : categoryId, frequency, start_date: start, next_due_date: start }));
      setName(""); setAmount(""); setCategoryId("");
      if (start <= todayISO()) check(await supabase.rpc("process_recurring_transactions", { p_today: todayISO() }));
      await refresh("recurring", "transactions");
      toast.success("Recurring item added");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const update = async (r: Recurring, patch: Partial<Pick<Recurring, "active" | "reminder">>) => {
    try {
      check(await supabase.from("recurring_transactions").update(patch).eq("id", r.id));
      await refresh("recurring");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const remove = async (id: string) => {
    try {
      check(await supabase.from("recurring_transactions").delete().eq("id", id));
      await refresh("recurring");
      toast.success("Recurring item deleted");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const list = q.data ?? [];
  const monthlyOut = list.filter((r) => r.active && r.type === "expense").reduce((s, r) => s + (r.frequency === "weekly" ? (r.amount_paise * 52) / 12 : r.frequency === "yearly" ? r.amount_paise / 12 : r.amount_paise), 0);

  return (
    <>
      <PageHeader title="Recurring" subtitle={`Subscriptions, rent and salary — added automatically when due. About ${fmt(Math.round(monthlyOut))}/month going out.`} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="pw-card h-fit p-4 sm:p-6">
          {q.isLoading ? <LoadingBlock /> : list.length === 0 ? (
            <EmptyState title="Nothing recurring yet" message="Add your phone bill, a subscription or monthly allowance." />
          ) : (
            <ul className="divide-y" data-testid="recurring-list">
              {list.map((r) => (
                <li key={r.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3" data-testid={`recurring-row-${r.id}`}>
                  <CategoryIcon name={nameOf(r.category_id)} type={r.type} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.name} <Amount type={r.type} paise={r.amount_paise} className="ml-1 text-base" /></p>
                    <p className="truncate text-sm text-muted-foreground">{FREQUENCIES.find((f) => f.value === r.frequency)?.label} · next {formatDate(r.next_due_date)} · {nameOf(r.category_id)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={r.active} onCheckedChange={(v) => void update(r, { active: v })} aria-label="Active" data-testid={`recurring-active-${r.id}`} />
                    <Button size="icon" variant="ghost" className="text-destructive" aria-label="Delete" onClick={() => void remove(r.id)} data-testid={`recurring-delete-${r.id}`}><Trash2 /></Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <form onSubmit={(e) => void create(e)} className="pw-card grid h-fit gap-3 p-6" data-testid="recurring-form">
          <h2 className="text-2xl font-semibold">New recurring item</h2>
          <div className="grid grid-cols-2 gap-2 rounded-full bg-muted p-1">
            {(["expense", "income"] as const).map((t) => (
              <button key={t} type="button" onClick={() => { setType(t); setCategoryId(""); }} className={`h-10 rounded-full text-sm font-semibold capitalize transition-colors ${type === t ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`} data-testid={`recurring-type-${t}`}>{t}</button>
            ))}
          </div>
          <div className="grid gap-1.5"><Label htmlFor="r-name">Name</Label><Input id="r-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="h-11 rounded-full" data-testid="recurring-name-input" /></div>
          <div className="grid gap-1.5"><Label htmlFor="r-amt">Amount (₹)</Label><Input id="r-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-11 rounded-full" data-testid="recurring-amount-input" /></div>
          <div className="grid gap-1.5">
            <Label>Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger className="h-11 w-full rounded-full" data-testid="recurring-category-select"><SelectValue placeholder="Choose category" /></SelectTrigger>
              <SelectContent>{categories.filter((c) => c.type === type).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Frequency</Label>
              <Select value={frequency} onValueChange={(v) => setFrequency(toFrequency(v) ?? "monthly")}>
                <SelectTrigger className="h-11 w-full rounded-full" data-testid="recurring-frequency-select"><SelectValue /></SelectTrigger>
                <SelectContent>{FREQUENCIES.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5"><Label htmlFor="r-start">Starts</Label><Input id="r-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-11 rounded-full" data-testid="recurring-start-input" /></div>
          </div>
          <Button type="submit" className="h-11 rounded-full" data-testid="recurring-create-btn"><Plus /> Add recurring</Button>
        </form>
      </div>
    </>
  );
}
