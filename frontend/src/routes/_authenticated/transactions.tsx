import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { CategoryIcon } from "@/components/app/category-icon";
import { EmptyState, LoadingBlock } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Amount, DeleteTransactionDialog, TransactionDialog } from "@/components/app/txn-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv, toCsv } from "@/lib/csv";
import { paymentLabel, useCategories, useTransactions, type Txn } from "@/lib/data";
import { formatDate, monthLabel } from "@/lib/dates";
import { filterMonth, summarize } from "@/lib/finance";
import { paiseToInput } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/transactions")({
  head: () => ({ meta: [{ title: "Transactions — Pennywise" }] }),
  component: Transactions,
});

const ALL = "all";

function Transactions() {
  const { ym, fmt } = useApp();
  const { txns, isLoading } = useTransactions();
  const { categories, nameOf } = useCategories();
  const [query, setQuery] = useState("");
  const [type, setType] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [scope, setScope] = useState("month");
  const [editing, setEditing] = useState<Txn | null>(null);
  const [deleting, setDeleting] = useState<Txn | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = scope === "month" ? filterMonth(txns, ym) : txns;
    return base.filter(
      (t) =>
        (type === ALL || t.type === type) &&
        (category === ALL || t.category_id === category) &&
        (q === "" || `${t.description ?? ""} ${t.note ?? ""} ${nameOf(t.category_id)}`.toLowerCase().includes(q)),
    );
  }, [txns, ym, scope, type, category, query, nameOf]);
  const totals = summarize(rows);

  const exportCsv = () => {
    const csv = toCsv(
      ["Date", "Type", "Category", "Description", "Amount (INR)", "Payment method", "Note"],
      rows.map((t) => [t.occurred_on, t.type, nameOf(t.category_id), t.description, paiseToInput(t.amount_paise), paymentLabel(t.payment_method), t.note]),
    );
    downloadCsv(`pennywise-transactions-${scope === "month" ? `${ym.year}-${ym.month}` : "all"}.csv`, csv);
  };

  return (
    <>
      <PageHeader
        title="Transactions"
        subtitle="Search, filter, edit and export everything you've recorded."
        showMonth={scope === "month"}
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={rows.length === 0} className="h-11 rounded-full" data-testid="txn-export-csv-btn">
              <Download /> Export CSV
            </Button>
            <Button asChild className="h-11 rounded-full px-5" data-testid="txn-add-btn">
              <Link to="/add"><Plus /> Add</Link>
            </Button>
          </>
        }
      />
      <section className="pw-card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search description, note or category" className="h-11 rounded-full pl-9" data-testid="txn-search-input" />
        </label>
        <Select value={scope} onValueChange={setScope}>
          <SelectTrigger className="h-11 w-full rounded-full" data-testid="txn-scope-select"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="month">{monthLabel(ym)}</SelectItem>
            <SelectItem value="all">All time</SelectItem>
          </SelectContent>
        </Select>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="h-11 w-full rounded-full" data-testid="txn-type-filter"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            <SelectItem value="income">Income</SelectItem>
            <SelectItem value="expense">Expense</SelectItem>
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-11 w-full rounded-full" data-testid="txn-category-filter"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name} ({c.type})</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </section>

      <div className="mb-5 grid grid-cols-3 gap-3" data-testid="txn-totals">
        <div className="pw-card p-4"><p className="text-sm text-muted-foreground">Income</p><p className="font-serif text-xl font-bold text-income" data-testid="txn-total-income">{fmt(totals.incomePaise)}</p></div>
        <div className="pw-card p-4"><p className="text-sm text-muted-foreground">Expenses</p><p className="font-serif text-xl font-bold text-expense" data-testid="txn-total-expense">{fmt(totals.expensePaise)}</p></div>
        <div className="pw-card p-4"><p className="text-sm text-muted-foreground">Balance</p><p className="font-serif text-xl font-bold" data-testid="txn-total-balance">{fmt(totals.netPaise)}</p></div>
      </div>

      <section className="pw-card p-2 sm:p-4">
        {isLoading ? (
          <LoadingBlock />
        ) : rows.length === 0 ? (
          <EmptyState title="No transactions found" message="Try a different filter, or add a new transaction." />
        ) : (
          <ul className="divide-y" data-testid="txn-list">
            {rows.map((t) => (
              <li key={t.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-2 py-3" data-testid={`txn-row-${t.id}`}>
                <CategoryIcon name={nameOf(t.category_id)} type={t.type} />
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.description ?? nameOf(t.category_id)}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {formatDate(t.occurred_on)} • {nameOf(t.category_id)} • {paymentLabel(t.payment_method)}
                  </p>
                </div>
                <Amount type={t.type} paise={t.amount_paise} className="text-lg" />
                <div className="flex">
                  <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing(t)} data-testid={`txn-edit-${t.id}`}><Pencil /></Button>
                  <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => setDeleting(t)} className="text-destructive" data-testid={`txn-delete-${t.id}`}><Trash2 /></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <TransactionDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} {...(editing ? { txn: editing } : {})} />
      <DeleteTransactionDialog txn={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}
