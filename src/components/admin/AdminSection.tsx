import type { ReactNode } from "react";
import { InfoTip } from "@/components/ui/InfoTip";

export function AdminSection({
  title,
  tipLabel,
  tip,
  children,
  className = "",
}: {
  title: string;
  tipLabel?: string;
  tip?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mt-12 first:mt-0${className ? ` ${className}` : ""}`}>
      <div className="mb-4 flex items-center gap-1.5">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {tip ? (
          <InfoTip label={tipLabel ?? title} size="sm">
            {tip}
          </InfoTip>
        ) : null}
      </div>
      {children}
    </section>
  );
}
