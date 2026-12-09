import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import logo from "@/assets/logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

type Mode = "signin" | "signup" | "forgot";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode?: "signup" } => (s["mode"] === "signup" ? { mode: "signup" } : {}),
  head: () => ({
    meta: [
      { title: "Log in or sign up — Pennywise" },
      { name: "description", content: "Log in to Pennywise or create a free account to start tracking your money." },
      { property: "og:title", content: "Log in or sign up — Pennywise" },
      { property: "og:description", content: "Log in to Pennywise or create a free account to start tracking your money." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function useGoogleEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const url = (import.meta.env["VITE_SUPABASE_URL"] as string).replace(/\/(rest|auth)\/v1\/?$|\/+$/, "");
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string } })
      .then((r) => r.json() as Promise<{ external?: { google?: boolean } }>)
      .then((d) => setEnabled(d.external?.google === true))
      .catch(() => setEnabled(false));
  }, []);
  return enabled;
}

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={18} height={18} aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

const TITLES: Record<Mode, { title: string; subtitle: string }> = {
  signin: { title: "Welcome back", subtitle: "Log in to see how your money is doing." },
  signup: { title: "Create your account", subtitle: "Start making every rupee count." },
  forgot: { title: "Reset your password", subtitle: "We'll email you a link to choose a new one." },
};

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(search.mode === "signup" ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const googleEnabled = useGoogleEnabled();

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/overview", replace: true });
    });
  }, [navigate]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setSent(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      setError("Please enter a valid email address.");
      return;
    }
    if (mode !== "forgot" && password.length < 8) {
      setError("Your password needs at least 8 characters.");
      return;
    }
    if (mode === "signup" && name.trim() === "") {
      setError("Please tell us your name.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error: err } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (err) throw err;
        await navigate({ to: "/overview", replace: true });
      } else if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim().slice(0, 100) } },
        });
        if (err) throw err;
        if (data.session) await navigate({ to: "/overview", replace: true });
        else {
          const { error: loginErr } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
          if (!loginErr) await navigate({ to: "/overview", replace: true });
          else setSent(`We sent a confirmation link to ${cleanEmail}. Open it to activate your account, then come back here and log in.`);
        }
      } else {
        const { error: err } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (err) throw err;
        setSent(`If an account exists for ${cleanEmail}, a password reset link is on its way.`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong.";
      setError(
        message.includes("Invalid login credentials")
          ? "That email and password don't match. Please try again."
          : message.includes("Email not confirmed")
            ? "Please confirm your email first — check your inbox for the link."
            : message,
      );
    } finally {
      setBusy(false);
    }
  };

  const oauth = async (provider: "google") => {
    setError(null);
    setBusy(true);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/overview` },
    });
    if (oauthError) {
      setError("We couldn't complete that sign-in. Please try again.");
      setBusy(false);
    }
  };

  const copy = TITLES[mode];

  return (
    <main className="flex min-h-screen items-center justify-center bg-background pw-backdrop px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex flex-col items-center text-center">
          <img src={logo.url} alt="" width={72} height={72} className="size-18 object-contain" />
          <span className="mt-1 font-serif text-3xl font-bold text-primary">Pennywise</span>
          <span className="text-sm text-primary">Make every rupee count.</span>
        </Link>

        <div className="pw-card p-6 sm:p-8">
          <h1 className="text-2xl font-bold">{copy.title}</h1>
          <p className="mt-1 text-muted-foreground">{copy.subtitle}</p>

          {sent !== null ? (
            <div className="mt-6 rounded-2xl bg-mint p-5 text-center" role="status">
              <MailCheck className="mx-auto size-8 text-primary" aria-hidden />
              <p className="mt-2 text-sm">{sent}</p>
              <Button variant="link" className="mt-2" onClick={() => switchMode("signin")}>
                Back to log in
              </Button>
            </div>
          ) : (
            <>
              <form onSubmit={submit} noValidate className="mt-6 grid gap-4">
                {mode === "signup" && (
                  <div className="grid gap-2">
                    <Label htmlFor="auth-name">Full name</Label>
                    <Input id="auth-name" value={name} maxLength={100} autoComplete="name" onChange={(e) => setName(e.target.value)} className="h-12 rounded-xl bg-card" />
                  </div>
                )}
                <div className="grid gap-2">
                  <Label htmlFor="auth-email">Email</Label>
                  <Input id="auth-email" type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} className="h-12 rounded-xl bg-card" />
                </div>
                {mode !== "forgot" && (
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="auth-password">Password</Label>
                      {mode === "signin" && (
                        <button type="button" onClick={() => switchMode("forgot")} className="text-sm font-medium text-primary hover:underline">
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <Input
                      id="auth-password"
                      type="password"
                      value={password}
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12 rounded-xl bg-card"
                    />
                  </div>
                )}
                {error !== null && (
                  <p role="alert" className="rounded-xl bg-peach-soft px-4 py-3 text-sm">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={busy} className="h-12 rounded-full text-base">
                  {busy ? "Please wait…" : mode === "signin" ? "Log in" : mode === "signup" ? "Create account" : "Send reset link"}
                </Button>
              </form>

              {mode !== "forgot" && googleEnabled && (
                <>
                  <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
                  </div>
                  <div className="grid gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void oauth("google")}
                      className="h-11 gap-2.5 rounded-full px-3 text-sm font-medium"
                      style={{ background: "#FFFFFF", borderColor: "#747775", color: "#1F1F1F" }}
                    >
                      <GoogleLogo />
                      Continue with Google
                    </Button>
                  </div>
                </>
              )}

              <p className="mt-6 text-center text-sm text-muted-foreground">
                {mode === "signin" ? (
                  <>
                    New to Pennywise?{" "}
                    <button type="button" onClick={() => switchMode("signup")} className="font-semibold text-primary hover:underline">
                      Create an account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button type="button" onClick={() => switchMode("signin")} className="font-semibold text-primary hover:underline">
                      Log in
                    </button>
                  </>
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
