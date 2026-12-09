import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  check,
  errorMessage,
  PAYMENT_METHODS,
  toPaymentMethod,
  useCategories,
  useRefresh,
  type Txn,
  type TxnType,
} from "@/lib/data";
import { isValidISODate, todayISO } from "@/lib/dates";
import { formatINR, paiseToInput, parseAmountToPaise } from "@/lib/money";
import { cn } from "@/lib/utils";

interface Errors {
  amount?: string;
  category?: string;
  date?: string;
  description?: string;
  note?: string;
}

const NO_METHOD = "none";

export function TransactionForm({
  initial,
  defaultType = "expense",
  onDone,
}: {
  initial?: Txn;
  defaultType?: TxnType;
  onDone?: () => void;
}) {
  const { categories } = useCategories();
  const refresh = useRefresh();
  const [type, setType] = useState<TxnType>(initial?.type ?? defaultType);
  const [amount, setAmount] = useState(initial ? paiseToInput(initial.amount_paise) : "");
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const [date, setDate] = useState(() => initial?.occurred_on ?? todayISO());
  const [method, setMethod] = useState<string>(initial?.payment_method ?? NO_METHOD);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newCategory, setNewCategory] = useState("");

  const options = categories.filter((c) => c.type === type);

  const changeType = (next: TxnType) => {
    setType(next);
    if (!categories.some((c) => c.id === categoryId && c.type === next)) setCategoryId("");
  };

  const addCategory = async () => {
    const name = newCategory.trim();
    if (name === "" || name.length > 40) {
      toast.error("Category names need 1 to 40 characters.");
      return;
    }
    try {
      const created = check(await supabase.from("categories").insert({ name, type }).select("*").single());
      await refresh("categories");
      setCategoryId(created.id);
      setNewCategory("");
      setAdding(false);
      toast.success(`Category "${name}" added`);
    } catch (error) {
      const message = errorMessage(error);
      toast.error(message.includes("duplicate") ? "You already have a category with that name." : message);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next: Errors = {};
    const paise = parseAmountToPaise(amount);
    if (paise === null) next.amount = "Enter an amount greater than zero, with at most 2 decimals.";
    if (categoryId === "") next.category = "Choose a category.";
    if (!isValidISODate(date)) next.date = "Choose a valid date.";
    if (description.length > 200) next.description = "Keep the description under 200 characters.";
    if (note.length > 1000) next.note = "Keep notes under 1000 characters.";
    setErrors(next);
    if (paise === null || Object.keys(next).length > 0) return;

    const payload = {
      type,
      amount_paise: paise,
      category_id: categoryId,
      occurred_on: date,
      payment_method: toPaymentMethod(method),
      description: description.trim() === "" ? null : description.trim(),
      note: note.trim() === "" ? null : note.trim(),
    };
    setSaving(true);
    try {
      if (initial) {
        check(await supabase.from("transactions").update(payload).eq("id", initial.id).select("id").single());
        toast.success("Transaction updated");
      } else {
        check(await supabase.from("transactions").insert(payload).select("id").single());
        toast.success(`${type === "income" ? "Income" : "Expense"} of ${formatINR(paise)} added`);
        setAmount("");
        setDescription("");
        setNote("");
      }
      await refresh("transactions");
      onDone?.();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <div role="radiogroup" aria-label="Transaction type" className="grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1.5">
        {(["expense", "income"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => changeType(t)}
            className={cn(
              "rounded-xl py-2.5 text-sm font-semibold capitalize transition-colors",
              type === t
                ? t === "income"
                  ? "bg-income text-primary-foreground shadow-sm"
                  : "bg-expense text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="txn-amount">Amount (₹)</Label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-serif text-lg text-muted-foreground">₹</span>
            <Input
              id="txn-amount"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={errors.amount !== undefined}
              className="h-12 rounded-xl bg-card pl-9 font-serif text-lg"
            />
          </div>
          {errors.amount !== undefined && <p className="text-sm text-destructive">{errors.amount}</p>}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="txn-date">Date</Label>
          <Input
            id="txn-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={errors.date !== undefined}
            className="h-12 rounded-xl bg-card"
          />
          {errors.date !== undefined && <p className="text-sm text-destructive">{errors.date}</p>}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="txn-category">Category</Label>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger id="txn-category" className="h-12 rounded-xl bg-card" aria-invalid={errors.category !== undefined}>
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {options.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.category !== undefined && <p className="text-sm text-destructive">{errors.category}</p>}
          {adding ? (
            <div className="flex gap-2">
              <Input
                aria-label="New category name"
                placeholder="New category name"
                value={newCategory}
                maxLength={40}
                onChange={(e) => setNewCategory(e.target.value)}
                className="h-10 rounded-xl bg-card"
              />
              <Button type="button" variant="secondary" onClick={addCategory}>
                Add
              </Button>
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <button type="button" onClick={() => setAdding(true)} className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline">
              <Plus className="size-4" /> New {type} category
            </button>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="txn-method">Payment method (optional)</Label>
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger id="txn-method" className="h-12 rounded-xl bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_METHOD}>Not specified</SelectItem>
              {PAYMENT_METHODS.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="txn-description">Description (optional)</Label>
        <Input
          id="txn-description"
          placeholder={type === "income" ? "e.g. December allowance" : "e.g. Lunch with friends"}
          value={description}
          maxLength={200}
          onChange={(e) => setDescription(e.target.value)}
          className="h-12 rounded-xl bg-card"
        />
        {errors.description !== undefined && <p className="text-sm text-destructive">{errors.description}</p>}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="txn-note">Personal notes (optional)</Label>
        <Textarea
          id="txn-note"
          rows={3}
          placeholder="Anything you want to remember about this"
          value={note}
          maxLength={1000}
          onChange={(e) => setNote(e.target.value)}
          className="rounded-xl bg-card"
        />
        {errors.note !== undefined && <p className="text-sm text-destructive">{errors.note}</p>}
      </div>

      <Button type="submit" disabled={saving} className="h-12 rounded-full text-base">
        {saving ? "Saving…" : initial ? "Save changes" : `Add ${type}`}
      </Button>
    </form>
  );
}
