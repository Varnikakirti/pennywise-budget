import type { ReactNode } from "react";
import piggy from "@/assets/piggy.png.asset.json";

export function EmptyState({
  title,
  message,
  action,
  compact = false,
}: {
  title: string;
  message: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? "py-6" : "py-12"}`}>
      <img
        src={piggy.url}
        alt=""
        width={compact ? 72 : 112}
        height={compact ? 72 : 112}
        loading="lazy"
        className={`${compact ? "size-18" : "size-28"} object-contain opacity-90`}
      />
      <h3 className="mt-3 text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{message}</p>
      {action !== undefined && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground" role="status">
      <span className="size-2 rounded-full bg-primary pw-dot" />
      <span className="size-2 rounded-full bg-primary pw-dot [animation-delay:150ms]" />
      <span className="size-2 rounded-full bg-primary pw-dot [animation-delay:300ms]" />
      <span className="ml-2 text-sm">{label}</span>
    </div>
  );
}
