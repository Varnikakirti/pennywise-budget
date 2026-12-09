import { Camera, PartyPopper } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import logo from "@/assets/logo.png.asset.json";
import piggy from "@/assets/piggy.png.asset.json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { uploadAvatar } from "@/lib/avatar";
import { check, errorMessage, useRefresh } from "@/lib/data";
import { parseAmountToPaise } from "@/lib/money";
import { CURRENCIES } from "@/lib/rates";
import { useApp } from "./app-context";
import { UserAvatar } from "./user-avatar";

export function Onboarding() {
  const { profile, userId, email } = useApp();
  const refresh = useRefresh();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.full_name);
  const [currency, setCurrency] = useState(profile.preferred_currency);
  const [income, setIncome] = useState("");
  const [budget, setBudget] = useState("");
  const [avatarPath, setAvatarPath] = useState(profile.avatar_url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [welcome, setWelcome] = useState(false);

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const path = await uploadAvatar(userId, file, avatarPath);
      check(await supabase.from("profiles").update({ avatar_url: path }).eq("id", userId).select("id").single());
      setAvatarPath(path);
      toast.success("Profile picture added");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === "" || trimmed.length > 100) {
      setError("Please tell us your name (up to 100 characters).");
      return;
    }
    const incomePaise = income.trim() === "" ? null : parseAmountToPaise(income);
    const budgetPaise = budget.trim() === "" ? null : parseAmountToPaise(budget);
    if ((income.trim() !== "" && incomePaise === null) || (budget.trim() !== "" && budgetPaise === null)) {
      setError("Income and budget must be amounts greater than zero — or leave them empty to skip.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      check(
        await supabase
          .from("profiles")
          .update({
            full_name: trimmed,
            preferred_currency: currency,
            monthly_income_paise: incomePaise,
            monthly_budget_paise: budgetPaise,
          })
          .eq("id", userId)
          .select("id")
          .single(),
      );
      setWelcome(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setBusy(true);
    try {
      check(await supabase.from("profiles").update({ onboarded: true }).eq("id", userId).select("id").single());
      await refresh("profile");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (welcome) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background pw-backdrop p-4">
        <div className="pw-card w-full max-w-lg p-8 text-center sm:p-10">
          <img src={piggy.url} alt="" width={160} height={160} className="mx-auto size-40 object-contain" />
          <h1 className="mt-4 text-3xl font-bold">
            Welcome to Pennywise, {name.trim().split(/\s+/)[0] ?? "friend"}! <PartyPopper className="inline size-7 text-orange" aria-hidden />
          </h1>
          <p className="mt-3 text-muted-foreground">
            Your account is ready. Add your first income or expense and Penny will start turning your numbers into clear,
            friendly insights. Let's make every rupee count.
          </p>
          <Button onClick={finish} disabled={busy} className="mt-6 h-12 rounded-full px-8 text-base">
            Go to my dashboard
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background pw-backdrop p-4">
      <form onSubmit={submit} noValidate className="pw-card grid w-full max-w-xl gap-5 p-6 sm:p-10">
        <div className="flex items-center gap-3">
          <img src={logo.url} alt="" width={48} height={48} className="size-12 object-contain" />
          <div>
            <h1 className="text-2xl font-bold text-primary">Let's set up Pennywise</h1>
            <p className="text-sm text-muted-foreground">A few quick questions — only your name is required.</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <UserAvatar path={avatarPath} name={name} email={email} className="size-16 text-xl" />
          <div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={onFile} aria-label="Upload profile picture" />
            <Button type="button" variant="outline" className="rounded-full" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Camera /> {avatarPath ? "Change picture" : "Add a picture"}
            </Button>
            <p className="mt-1 text-xs text-muted-foreground">Optional · PNG, JPG or WebP up to 3 MB</p>
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="ob-name">Full name</Label>
          <Input id="ob-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sarah Khan" className="h-12 rounded-xl bg-card" autoComplete="name" />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="ob-currency">Preferred currency</Label>
          <Select value={currency} onValueChange={setCurrency}>
            <SelectTrigger id="ob-currency" className="h-12 rounded-xl bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Amounts are always saved in rupees; other currencies are for display only.</p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="ob-income">Monthly income in ₹ (optional)</Label>
            <Input id="ob-income" inputMode="decimal" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="Skip for now" className="h-12 rounded-xl bg-card" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ob-budget">Monthly spending budget in ₹ (optional)</Label>
            <Input id="ob-budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Skip for now" className="h-12 rounded-xl bg-card" />
          </div>
        </div>

        {error !== null && (
          <p role="alert" className="rounded-xl bg-peach-soft px-4 py-3 text-sm text-foreground">
            {error}
          </p>
        )}

        <Button type="submit" disabled={busy} className="h-12 rounded-full text-base">
          {busy ? "Saving…" : "Continue"}
        </Button>
      </form>
    </main>
  );
}
