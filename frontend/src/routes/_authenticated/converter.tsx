import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeftRight, RefreshCw } from "lucide-react";
import { useState } from "react";
import { LoadingBlock } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { convert, CURRENCIES, useRates } from "@/lib/rates";

export const Route = createFileRoute("/_authenticated/converter")({
  head: () => ({ meta: [{ title: "Currency Converter — Pennywise" }] }),
  component: Converter,
});

function CurrencySelect({ value, onChange, testid }: { value: string; onChange: (v: string) => void; testid: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-12 w-full rounded-full" data-testid={testid}><SelectValue /></SelectTrigger>
      <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c.code} value={c.code}>{c.code} — {c.name}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function Converter() {
  const rates = useRates();
  const [amount, setAmount] = useState("1000");
  const [from, setFrom] = useState("INR");
  const [to, setTo] = useState("USD");
  const value = Number(amount.replaceAll(",", ""));
  const result = rates.data && Number.isFinite(value) ? convert(value, from, to, rates.data.rates) : null;
  const unit = rates.data ? convert(1, from, to, rates.data.rates) : null;
  const fmt = (n: number, code: string) => new Intl.NumberFormat("en-IN", { style: "currency", currency: code, maximumFractionDigits: 2 }).format(n);

  return (
    <>
      <PageHeader title="Currency Converter" subtitle="Live exchange rates for travel, study abroad or online shopping." />
      {rates.isLoading ? <LoadingBlock label="Fetching live rates…" /> : (
        <section className="pw-card mx-auto max-w-3xl p-6 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
            <div className="grid gap-1.5"><Label>From</Label><CurrencySelect value={from} onChange={setFrom} testid="converter-from-select" /></div>
            <Button variant="outline" size="icon" className="mx-auto size-12 rounded-full" aria-label="Swap currencies" onClick={() => { setFrom(to); setTo(from); }} data-testid="converter-swap-btn"><ArrowLeftRight /></Button>
            <div className="grid gap-1.5"><Label>To</Label><CurrencySelect value={to} onChange={setTo} testid="converter-to-select" /></div>
          </div>
          <div className="mt-5 grid gap-1.5">
            <Label htmlFor="conv-amt">Amount</Label>
            <Input id="conv-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-14 rounded-full text-xl" data-testid="converter-amount-input" />
          </div>
          <div className="mt-6 rounded-3xl pw-tip p-6 text-primary-foreground">
            <p className="text-sm opacity-80">Converted amount</p>
            <p className="font-serif text-4xl font-bold" data-testid="converter-result">{result === null ? "—" : fmt(result, to)}</p>
            {unit !== null && <p className="mt-1 text-sm opacity-80">1 {from} = {unit.toFixed(4)} {to}</p>}
          </div>
          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span data-testid="converter-updated">
              {rates.data ? `${rates.data.source === "live" ? "Live" : "Cached"} rates · updated ${new Date(rates.data.updatedAt).toLocaleString()}` : "Rates unavailable right now."}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void rates.refetch()} data-testid="converter-refresh-btn"><RefreshCw /> Refresh</Button>
          </div>
        </section>
      )}
    </>
  );
}
