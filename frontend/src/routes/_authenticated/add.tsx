import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useMemo } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { TransactionForm } from "@/components/app/transaction-form";
import { TxnRow } from "@/components/app/txn-parts";
import { useTransactions } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/add")({
  head: () => ({ meta: [{ title: "Add Transaction — Pennywise" }] }),
  component: AddTransaction,
});

function AddTransaction() {
  const { txns } = useTransactions();
  const latest = useMemo(() => txns.toSorted((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5), [txns]);
  return (
    <>
      <PageHeader title="Add Transaction" subtitle="Record income or an expense. Your dashboard updates straight away." />
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className="pw-card p-6 sm:p-8" aria-label="New transaction">
          <TransactionForm />
        </section>
        <section className="pw-card h-fit p-6" aria-labelledby="latest-title">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="latest-title" className="text-xl font-semibold">
              Just added
            </h2>
            <Link to="/transactions" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              View All <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          {latest.length === 0 ? (
            <EmptyState compact title="Nothing here yet" message="Transactions you add will appear here." />
          ) : (
            <ul className="divide-y">
              {latest.map((t) => (
                <li key={t.id}>
                  <TxnRow txn={t} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
