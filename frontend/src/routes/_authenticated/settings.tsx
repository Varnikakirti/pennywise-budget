import { createFileRoute } from "@tanstack/react-router";
import { Camera, Plus, Trash2 } from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { PageHeader } from "@/components/app/page-header";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { UserAvatar } from "@/components/app/user-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { removeAvatar, uploadAvatar } from "@/lib/avatar";
import { check, errorMessage, useCategories, useRefresh, type Profile, type TxnType } from "@/lib/data";
import { paiseToInput, parseAmountToPaise } from "@/lib/money";
import { CURRENCIES } from "@/lib/rates";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — Pennywise" }] }),
  component: Settings,
});

type NotifyKey = "notify_budget" | "notify_recurring" | "notify_goals" | "notify_reports";
const NOTIFY: { key: NotifyKey; label: string }[] = [
  { key: "notify_budget", label: "Budget alerts at 75%, 90% and 100%" },
  { key: "notify_recurring", label: "Upcoming recurring payments" },
  { key: "notify_goals", label: "Savings goal milestones" },
  { key: "notify_reports", label: "Monthly report + Sunday weekly email" },
];

function useSaveProfile() {
  const { userId } = useApp();
  const refresh = useRefresh();
  return async (patch: Partial<Profile>, message = "Settings saved") => {
    try {
      check(await supabase.from("profiles").update(patch).eq("id", userId));
      await refresh("profile");
      toast.success(message);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
}

function ProfileCard() {
  const { profile, email, userId } = useApp();
  const save = useSaveProfile();
  const [name, setName] = useState(profile.full_name);
  const [currency, setCurrency] = useState(profile.preferred_currency);
  const [income, setIncome] = useState(profile.monthly_income_paise ? paiseToInput(profile.monthly_income_paise) : "");
  const [budget, setBudget] = useState(profile.monthly_budget_paise ? paiseToInput(profile.monthly_budget_paise) : "");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const inc = income.trim() === "" ? null : parseAmountToPaise(income);
    const bud = budget.trim() === "" ? null : parseAmountToPaise(budget);
    if ((income.trim() !== "" && inc === null) || (budget.trim() !== "" && bud === null)) return void toast.error("Amounts must be greater than zero.");
    await save({ full_name: name.trim().slice(0, 100), preferred_currency: currency, monthly_income_paise: inc, monthly_budget_paise: bud });
  };
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const path = await uploadAvatar(userId, file, profile.avatar_url);
      await save({ avatar_url: path }, "Profile photo updated");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const clearPhoto = async () => {
    if (!profile.avatar_url) return;
    try {
      await removeAvatar(profile.avatar_url);
      await save({ avatar_url: null }, "Profile photo removed");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="pw-card grid h-fit content-start gap-4 p-6" data-testid="settings-profile-form">
      <h2 className="text-2xl font-semibold">Profile</h2>
      <div className="flex items-center gap-4">
        <UserAvatar path={profile.avatar_url} name={profile.full_name} email={email} className="size-16" />
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium hover:bg-secondary" data-testid="settings-avatar-upload">
          <Camera className="size-4" /> Change photo
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => void onFile(e)} />
        </label>
        {profile.avatar_url && <Button type="button" variant="ghost" onClick={() => void clearPhoto()} data-testid="settings-avatar-remove">Remove</Button>}
      </div>
      <p className="text-sm text-muted-foreground" data-testid="settings-email">Signed in as {email}</p>
      <div className="grid gap-1.5"><Label htmlFor="s-name">Full name</Label><Input id="s-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className="h-11 rounded-full" data-testid="settings-name-input" /></div>
      <div className="grid gap-1.5">
        <Label>Display currency</Label>
        <Select value={currency} onValueChange={setCurrency}>
          <SelectTrigger className="h-11 w-full rounded-full" data-testid="settings-currency-select"><SelectValue /></SelectTrigger>
          <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c.code} value={c.code}>{c.code} — {c.name}</SelectItem>)}</SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">Amounts are stored in INR and converted for display only. Click Save profile to apply.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5"><Label htmlFor="s-inc">Monthly income (₹)</Label><Input id="s-inc" inputMode="decimal" value={income} onChange={(e) => setIncome(e.target.value)} className="h-11 rounded-full" data-testid="settings-income-input" /></div>
        <div className="grid gap-1.5"><Label htmlFor="s-bud">Default monthly budget (₹)</Label><Input id="s-bud" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} className="h-11 rounded-full" data-testid="settings-budget-input" /></div>
      </div>
      <Button type="submit" className="h-11 w-fit rounded-full px-6" data-testid="settings-profile-save">Save profile</Button>
    </form>
  );
}

function CategoriesCard() {
  const { categories } = useCategories();
  const refresh = useRefresh();
  const [name, setName] = useState("");
  const [type, setType] = useState<TxnType>("expense");

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() === "") return;
    try {
      check(await supabase.from("categories").insert({ name: name.trim().slice(0, 40), type }));
      setName("");
      await refresh("categories");
      toast.success("Category added");
    } catch (err) {
      toast.error(errorMessage(err).includes("duplicate") ? "That category already exists." : errorMessage(err));
    }
  };
  const remove = async (id: string) => {
    try {
      check(await supabase.from("categories").delete().eq("id", id));
      await refresh("categories", "transactions", "budgets");
      toast.success("Category deleted — its transactions are now uncategorised");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <section className="pw-card p-6" data-testid="settings-categories">
      <h2 className="text-2xl font-semibold">Categories</h2>
      <form onSubmit={(e) => void add(e)} className="mt-4 flex flex-wrap gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="New category" className="h-10 min-w-0 flex-1 rounded-full" data-testid="settings-category-name" />
        <Select value={type} onValueChange={(v) => setType(v === "income" ? "income" : "expense")}>
          <SelectTrigger className="h-10 w-32 rounded-full" data-testid="settings-category-type"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="expense">Expense</SelectItem><SelectItem value="income">Income</SelectItem></SelectContent>
        </Select>
        <Button type="submit" className="h-10 rounded-full" data-testid="settings-category-add"><Plus /> Add</Button>
      </form>
      {(["expense", "income"] as const).map((t) => (
        <div key={t} className="mt-5">
          <p className="mb-2 text-sm font-semibold capitalize text-muted-foreground">{t}</p>
          <div className="flex flex-wrap gap-2">
            {categories.filter((c) => c.type === t).map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1 rounded-full bg-secondary py-1 pl-3 pr-1 text-sm text-secondary-foreground">
                {c.name}
                <button type="button" aria-label={`Delete ${c.name}`} onClick={() => void remove(c.id)} className="rounded-full p-1 hover:bg-destructive/10 hover:text-destructive" data-testid={`settings-category-delete-${c.id}`}><Trash2 className="size-3.5" /></button>
              </span>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function Settings() {
  const { profile } = useApp();
  const save = useSaveProfile();
  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your profile, preferences and categories." />
      <div className="grid gap-5 xl:grid-cols-2">
        <ProfileCard />
        <div className="grid h-fit gap-5">
          <section className="pw-card grid gap-4 p-6" data-testid="settings-notifications">
            <h2 className="text-2xl font-semibold">Notifications</h2>
            {NOTIFY.map((n) => (
              <label key={n.key} className="flex items-center justify-between gap-4">
                <span>{n.label}</span>
                <Switch checked={profile[n.key]} onCheckedChange={(v) => void save({ [n.key]: v })} data-testid={`settings-${n.key}`} />
              </label>
            ))}
          </section>
          <section className="pw-card flex items-center justify-between p-6">
            <h2 className="text-2xl font-semibold">Appearance</h2>
            <ThemeToggle />
          </section>
          <CategoriesCard />
        </div>
      </div>
    </>
  );
}
