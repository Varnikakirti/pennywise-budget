import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  Home,
  List,
  Plus,
  Settings,
  Sparkles,
  Target,
  Trophy,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to:
    | "/overview"
    | "/add"
    | "/transactions"
    | "/reports"
    | "/budgets"
    | "/goals"
    | "/penny"
    | "/recurring"
    | "/converter"
    | "/settings";
  label: string;
  short: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/overview", label: "Overview", short: "Overview", icon: Home },
  { to: "/add", label: "Add Transaction", short: "Add", icon: Plus },
  { to: "/transactions", label: "Transactions", short: "History", icon: List },
  { to: "/reports", label: "Reports", short: "Reports", icon: BarChart3 },
  { to: "/budgets", label: "Budgets", short: "Budgets", icon: Target },
  { to: "/goals", label: "Savings Goals", short: "Goals", icon: Trophy },
  { to: "/penny", label: "Penny AI", short: "Penny", icon: Sparkles },
  { to: "/recurring", label: "Recurring", short: "Recurring", icon: CalendarClock },
  { to: "/converter", label: "Currency Converter", short: "Convert", icon: ArrowLeftRight },
  { to: "/settings", label: "Settings", short: "Settings", icon: Settings },
];
