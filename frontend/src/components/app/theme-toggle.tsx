import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  return (
    <div
      role="group"
      aria-label="Theme"
      className={cn("inline-flex items-center gap-1 rounded-full border bg-card p-1 shadow-xs", className)}
    >
      <button
        type="button"
        aria-label="Light mode"
        aria-pressed={theme === "light"}
        onClick={() => setTheme("light")}
        className={cn(
          "flex h-8 w-10 items-center justify-center rounded-full transition-colors",
          theme === "light" ? "bg-orange-soft text-orange" : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Sun className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Dark mode"
        aria-pressed={theme === "dark"}
        onClick={() => setTheme("dark")}
        className={cn(
          "flex h-8 w-10 items-center justify-center rounded-full transition-colors",
          theme === "dark" ? "bg-secondary text-primary" : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Moon className="size-4" />
      </button>
    </div>
  );
}
