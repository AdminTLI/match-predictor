import type { ReactNode } from "react";
import { InfoTip } from "@/components/ui/InfoTip";

export type AdminKpi = {
  label: string;
  value: string;
  tip?: ReactNode;
};

export function AdminKpiRow({ items }: { items: AdminKpi[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <div className="flex items-center gap-1">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {item.label}
            </p>
            {item.tip ? (
              <InfoTip label={item.label} size="sm">
                {item.tip}
              </InfoTip>
            ) : null}
          </div>
          <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}
