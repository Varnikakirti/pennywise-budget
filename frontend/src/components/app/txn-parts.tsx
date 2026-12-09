import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage, useCategories, useRefresh, type Txn, type TxnType } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useApp } from "./app-context";
import { CategoryIcon } from "./category-icon";
import { TransactionForm } from "./transaction-form";

export function Amount({ type, paise, className }: { type: TxnType; paise: number; className?: string }) {
  const { fmt } = useApp();
  return (
    <span className={cn("whitespace-nowrap font-serif font-semibold", type === "income" ? "text-income" : "text-expense", className)}>
      {type === "income" ? "+ " : "- "}
      {fmt(paise)}
    </span>
  );
}

export function TxnRow({ txn }: { txn: Txn }) {
  const { nameOf } = useCategories();
  const category = nameOf(txn.category_id);
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 py-3">
      <CategoryIcon name={category} type={txn.type} />
      <div className="min-w-0">
        <p className="truncate font-medium">{txn.description ?? category}</p>
        <p className="truncate text-sm text-muted-foreground">
          {formatDate(txn.occurred_on)} • {category}
        </p>
      </div>
      <Amount type={txn.type} paise={txn.amount_paise} className="text-lg" />
    </div>
  );
}

export function TransactionDialog({
  open,
  onOpenChange,
  txn,
  defaultType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  txn?: Txn;
  defaultType?: TxnType;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-3xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">{txn ? "Edit transaction" : "Quick add"}</DialogTitle>
          <DialogDescription>{txn ? "Change any detail and save." : "Record income or an expense in a few seconds."}</DialogDescription>
        </DialogHeader>
        {open &&
          (txn ? (
            <TransactionForm key={txn.id} initial={txn} onDone={() => onOpenChange(false)} />
          ) : (
            <TransactionForm {...(defaultType ? { defaultType } : {})} onDone={() => onOpenChange(false)} />
          ))}
      </DialogContent>
    </Dialog>
  );
}

export function DeleteTransactionDialog({ txn, onClose }: { txn: Txn | null; onClose: () => void }) {
  const refresh = useRefresh();
  const { fmt } = useApp();
  const remove = async () => {
    if (!txn) return;
    const { error } = await supabase.from("transactions").delete().eq("id", txn.id);
    if (error) toast.error(errorMessage(error));
    else toast.success("Transaction deleted");
    await refresh("transactions");
    onClose();
  };
  return (
    <AlertDialog open={txn !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <AlertDialogContent className="rounded-3xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-xl">Delete this transaction?</AlertDialogTitle>
          <AlertDialogDescription>
            {txn ? `${txn.type === "income" ? "Income" : "Expense"} of ${fmt(txn.amount_paise)} on ${formatDate(txn.occurred_on)} will be removed permanently and your totals will update.` : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full">Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
