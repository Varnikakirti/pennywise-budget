import { useQuery } from "@tanstack/react-query";
import { Link, Outlet } from "@tanstack/react-router";
import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import logo from "@/assets/logo.png.asset.json";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import {
  budgetsQuery,
  categoriesQuery,
  goalsQuery,
  notificationsQuery,
  profileQuery,
  recurringQuery,
  transactionsQuery,
  useRefresh,
  type Profile,
} from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { buildNotifications } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { AppProvider } from "./app-context";
import { LoadingBlock } from "./empty-state";
import { NAV_ITEMS, type NavItem } from "./nav";
import { Onboarding } from "./onboarding";
import { ThemeToggle } from "./theme-toggle";
import { WellnessCard } from "./wellness-card";

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/overview" className="flex flex-col items-center text-center" aria-label="Pennywise home">
      <img src={logo.url} alt="" width={64} height={64} className={cn("object-contain", compact ? "size-11" : "size-11 lg:size-16")} />
      <span className={cn("font-serif text-3xl font-bold leading-none text-primary", compact ? "sr-only" : "sr-only lg:not-sr-only lg:mt-1")}>
        Pennywise
      </span>
      <span className={cn("text-sm text-primary", compact ? "sr-only" : "sr-only lg:not-sr-only lg:mt-1.5")}>Make every rupee count.</span>
    </Link>
  );
}

function SidebarLink({ item }: { item: NavItem }) {
  return (
    <Link
      to={item.to}
      title={item.label}
      className="group flex h-12 items-center justify-center gap-4 rounded-2xl px-0 text-[1.02rem] text-foreground transition-colors hover:bg-secondary lg:justify-start lg:px-5"
      activeProps={{
        className: "bg-primary text-primary-foreground shadow-md hover:bg-primary font-semibold",
        "aria-current": "page",
      }}
    >
      <item.icon className="size-5 shrink-0" aria-hidden />
      <span className="sr-only lg:not-sr-only lg:truncate">{item.label}</span>
    </Link>
  );
}

function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-20 shrink-0 flex-col gap-4 overflow-y-auto border-r bg-sidebar px-3 py-6 md:flex lg:w-60 lg:px-4">
      <Brand />
      <nav aria-label="Main" className="mt-2 grid gap-1">
        {NAV_ITEMS.map((item) => (
          <SidebarLink key={item.to} item={item} />
        ))}
      </nav>
      <WellnessCard className="mt-auto hidden lg:block" />
      <div className="mt-auto flex justify-center border-t pt-4 lg:mt-0">
        <ThemeToggle className="flex-col lg:flex-row" />
      </div>
    </aside>
  );
}

const MOBILE_PRIMARY = NAV_ITEMS.filter((item) => ["/overview", "/transactions", "/add", "/reports"].includes(item.to));

function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      {MOBILE_PRIMARY.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground"
          activeProps={{ className: "text-primary font-semibold", "aria-current": "page" }}
        >
          <span className={cn("flex size-9 items-center justify-center rounded-full", item.to === "/add" && "bg-primary text-primary-foreground shadow-md")}>
            <item.icon className="size-5" aria-hidden />
          </span>
          {item.short}
        </Link>
      ))}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground">
          <span className="flex size-9 items-center justify-center rounded-full">
            <MoreHorizontal className="size-5" aria-hidden />
          </span>
          More
        </SheetTrigger>
        <SheetContent side="bottom" className="rounded-t-3xl">
          <SheetHeader>
            <SheetTitle className="font-serif text-xl">All of Pennywise</SheetTitle>
          </SheetHeader>
          <div className="grid grid-cols-2 gap-2 px-4 pb-4">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-2xl border bg-card px-3 py-3 text-sm"
                activeProps={{ className: "bg-primary text-primary-foreground border-primary" }}
              >
                <item.icon className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{item.label}</span>
              </Link>
            ))}
          </div>
          <div className="flex justify-center pb-6">
            <ThemeToggle />
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}

/** Adds any scheduled transactions that have come due, and stores alerts the user's data supports. */
function useBackgroundSync(profile: Profile) {
  const refresh = useRefresh();
  const processed = useRef(false);
  const sent = useRef(new Set<string>());
  const txns = useQuery(transactionsQuery);
  const budgets = useQuery(budgetsQuery);
  const categories = useQuery(categoriesQuery);
  const goals = useQuery(goalsQuery);
  const recurring = useQuery(recurringQuery);
  const notifications = useQuery(notificationsQuery);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;
    void supabase.rpc("process_recurring_transactions", { p_today: todayISO() }).then(({ data, error }) => {
      if (error || data === null || data <= 0) return;
      toast.success(`${data} scheduled transaction${data === 1 ? "" : "s"} added automatically`);
      void refresh("transactions", "recurring");
    });
  }, [refresh]);

  useEffect(() => {
    if (!txns.data || !budgets.data || !categories.data || !goals.data || !recurring.data || !notifications.data) return;
    const known = new Set(notifications.data.map((n) => n.dedupe_key));
    const drafts = buildNotifications({
      txns: txns.data,
      budgets: budgets.data,
      categories: categories.data,
      goals: goals.data,
      recurring: recurring.data,
      profile,
      today: todayISO(),
    }).filter((d) => !known.has(d.dedupe_key) && !sent.current.has(d.dedupe_key));
    if (drafts.length === 0) return;
    for (const d of drafts) sent.current.add(d.dedupe_key);
    void supabase
      .from("notifications")
      .upsert(drafts, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true })
      .then(({ error }) => {
        if (error) return;
        for (const d of drafts.filter((x) => x.kind === "budget")) {
          const over = d.title.includes("exceeded");
          (over ? toast.error : toast.warning)(d.title, { description: d.message, duration: 8000 });
        }
        void refresh("notifications");
      });
  }, [txns.data, budgets.data, categories.data, goals.data, recurring.data, notifications.data, profile, refresh]);
}

function ShellLayout({ profile }: { profile: Profile }) {
  useBackgroundSync(profile);
  return (
    <div className="flex min-h-screen w-full bg-background">
      <Sidebar />
      <div className="min-w-0 flex-1 pw-backdrop">
        <main className="mx-auto w-full max-w-[1320px] px-4 pb-28 pt-6 sm:px-6 md:pb-10 lg:px-10 lg:pt-10">
          <Outlet />
        </main>
      </div>
      <MobileNav />
    </div>
  );
}

export function AppShell({ userId, email }: { userId: string; email: string }) {
  const profile = useQuery(profileQuery(userId));

  if (profile.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <LoadingBlock label="Opening your Pennywise…" />
      </div>
    );
  }
  if (profile.error || !profile.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <h1 className="text-2xl font-bold">We couldn't load your profile</h1>
        <p className="text-muted-foreground">Please check your connection and try again.</p>
        <button type="button" onClick={() => void profile.refetch()} className="rounded-full bg-primary px-6 py-2.5 text-primary-foreground">
          Try again
        </button>
      </div>
    );
  }

  return (
    <AppProvider userId={userId} email={email} profile={profile.data}>
      {profile.data.onboarded ? <ShellLayout profile={profile.data} /> : <Onboarding />}
    </AppProvider>
  );
}
