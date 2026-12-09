import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import logo from "@/assets/logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — Pennywise" },
      { name: "description", content: "Set a new password for your Pennywise account." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Choose a new password — Pennywise" },
      { property: "og:description", content: "Set a new password for your Pennywise account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

type Status = "checking" | "ready" | "invalid";

function ResetPassword() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fromLink = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (session && fromLink)) setStatus("ready");
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      setStatus((current) => (current === "ready" ? current : s.session ? "ready" : "invalid"));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 8) {
      setError("Your new password needs at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setError(null);
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    toast.success("Password updated");
    await navigate({ to: "/overview", replace: true });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background pw-backdrop px-4 py-10">
      <div className="pw-card w-full max-w-md p-6 sm:p-8">
        <img src={logo.url} alt="" width={56} height={56} className="size-14 object-contain" />
        <h1 className="mt-3 text-2xl font-bold">Choose a new password</h1>
        {status === "checking" && <p className="mt-3 text-muted-foreground">Checking your reset link…</p>}
        {status === "invalid" && (
          <div className="mt-3">
            <p className="text-muted-foreground">This reset link is invalid or has expired. Request a new one from the log in page.</p>
            <Link to="/auth" className="mt-4 inline-block font-semibold text-primary hover:underline">
              Back to log in
            </Link>
          </div>
        )}
        {status === "ready" && (
          <form onSubmit={submit} noValidate className="mt-5 grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="rp-new">New password</Label>
              <Input id="rp-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 rounded-xl bg-card" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rp-confirm">Confirm new password</Label>
              <Input id="rp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-12 rounded-xl bg-card" />
            </div>
            {error !== null && (
              <p role="alert" className="rounded-xl bg-peach-soft px-4 py-3 text-sm">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="h-12 rounded-full text-base">
              {busy ? "Saving…" : "Save new password"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
