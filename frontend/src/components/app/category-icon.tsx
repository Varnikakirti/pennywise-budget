import { createElement } from "react";
import {
  Award,
  Briefcase,
  Car,
  Clapperboard,
  Coins,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Plane,
  ReceiptText,
  Repeat,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const RULES: [RegExp, LucideIcon][] = [
  [/food|dining|grocer|restaurant/i, Utensils],
  [/shop/i, ShoppingBag],
  [/transport|fuel|cab|commut/i, Car],
  [/educat|school|book|tuition/i, GraduationCap],
  [/entertain|movie|game/i, Clapperboard],
  [/health|medic|doctor/i, HeartPulse],
  [/bill|utilit|electric/i, ReceiptText],
  [/rent|home|house/i, Home],
  [/travel|trip|flight/i, Plane],
  [/subscri/i, Repeat],
  [/personal|care|beauty/i, Sparkles],
  [/salary|job|wage/i, Briefcase],
  [/allowance|pocket/i, Wallet],
  [/freelanc/i, Laptop],
  [/scholar/i, Award],
  [/gift/i, Gift],
  [/invest|dividend|interest/i, TrendingUp],
];

function iconFor(name: string, type: "income" | "expense"): LucideIcon {
  for (const [pattern, icon] of RULES) {
    if (pattern.test(name)) return icon;
  }
  return type === "income" ? Coins : Tag;
}

export function CategoryIcon({
  name,
  type,
  className,
}: {
  name: string;
  type: "income" | "expense";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full",
        type === "income" ? "bg-mint text-primary" : "bg-peach-soft text-expense",
        className,
      )}
    >
      {createElement(iconFor(name, type), { className: "size-5", "aria-hidden": true })}
    </span>
  );
}
