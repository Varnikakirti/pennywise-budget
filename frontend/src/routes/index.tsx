import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BarChart3, PiggyBank, ShieldCheck, Sparkles, Target } from "lucide-react";
import { useEffect } from "react";
import logo from "@/assets/logo.png.asset.json";
import piggy from "@/assets/piggy.png.asset.json";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Pennywise — Make every rupee count" },
      {
        name: "description",
        content: "A warm, friendly personal finance tracker for students and young adults. Track spending, set budgets, reach savings goals and ask Penny AI.",
      },
      { property: "og:title", content: "Pennywise — Make every rupee count" },
      { property: "og:description", content: "Track spending, set budgets, reach savings goals and ask Penny AI about your money." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: BarChart3, title: "See where it goes", text: "Clear charts for income, expenses and every spending category, month by month." },
  { icon: Target, title: "Budgets that warn you", text: "Set monthly and category limits and get a nudge at 75%, 90% and 100%." },
  { icon: PiggyBank, title: "Goals you can reach", text: "Save for a laptop, a trip or an emergency fund and watch the progress bar fill." },
  { icon: Sparkles, title: "Ask Penny AI", text: "Get specific, number-backed answers about your own spending in plain language." },
  { icon: ShieldCheck, title: "Private by design", text: "Your records are locked to your account. Nobody else can read them." },
];

function Landing() {
  const navigate = useNavigate();

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/overview", replace: true });
    });
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background pw-backdrop">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <span className="flex items-center gap-2">
          <img src={logo.url} alt="" width={44} height={44} className="size-11 object-contain" />
          <span className="font-serif text-2xl font-bold text-primary">Pennywise</span>
        </span>
        <Link to="/auth" className="rounded-full border bg-card px-5 py-2.5 text-sm font-semibold text-primary shadow-xs hover:bg-secondary">
          Log in
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <section className="grid items-center gap-10 py-10 md:grid-cols-2 md:py-16">
          <div>
            <p className="inline-block rounded-full bg-mint px-4 py-1.5 text-sm font-semibold text-secondary-foreground">Personal finance for students</p>
            <h1 className="mt-5 text-5xl font-bold leading-[1.05] sm:text-6xl">Make every rupee count.</h1>
            <p className="mt-5 max-w-lg text-lg text-muted-foreground">
              Pennywise helps you record income and expenses, plan budgets, grow savings and understand your habits — with a
              friendly AI assistant that knows your numbers.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/auth" search={{ mode: "signup" }} className="rounded-full bg-primary px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-md hover:bg-primary/90">
                Create your free account
              </Link>
              <Link to="/auth" className="rounded-full border bg-card px-7 py-3.5 text-base font-semibold text-foreground hover:bg-secondary">
                I already have one
              </Link>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-[2rem] pw-tip p-8 text-primary-foreground shadow-xl">
            <p className="font-serif text-2xl font-semibold">Smart Savings Tip 💡</p>
            <p className="mt-3 max-w-[16rem] text-lg leading-relaxed opacity-95">
              Save a little from every allowance and Penny will show you how quickly it adds up.
            </p>
            <img src={piggy.url} alt="A smiling piggy bank beside stacks of coins" width={320} height={320} fetchPriority="high" className="ml-auto mt-2 w-56 object-contain sm:w-72" />
          </div>
        </section>

        <section aria-label="Features" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="pw-card p-6">
              <span className="flex size-12 items-center justify-center rounded-full bg-mint text-primary">
                <f.icon className="size-6" aria-hidden />
              </span>
              <h2 className="mt-4 text-xl font-semibold">{f.title}</h2>
              <p className="mt-2 text-muted-foreground">{f.text}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
