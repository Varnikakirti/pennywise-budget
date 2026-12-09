import type { ReactNode } from "react";
import { MonthSelect } from "./month-select";
import { NotificationBell } from "./notification-bell";
import { UserMenu } from "./user-menu";

export function PageHeader({
  title,
  subtitle,
  showMonth = false,
  actions,
}: {
  title: ReactNode;
  subtitle?: string;
  showMonth?: boolean;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold leading-tight text-foreground sm:text-4xl lg:text-[2.75rem]">{title}</h1>
        {subtitle !== undefined && <p className="mt-2 text-base text-muted-foreground sm:text-lg">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-3">
        <NotificationBell />
        <UserMenu />
      </div>
      {(showMonth || actions !== undefined) && (
        <div className="col-span-2 flex flex-wrap items-center justify-end gap-3">
          {actions}
          {showMonth && <MonthSelect />}
        </div>
      )}
    </header>
  );
}
