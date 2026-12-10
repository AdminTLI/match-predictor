import type { ReactNode } from "react";

export function AdminTable({
  headers,
  children,
  empty,
}: {
  headers: string[];
  children: ReactNode;
  empty?: boolean;
}) {
  if (empty) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">No rows yet.</p>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-glass-border/70">
            {headers.map((h) => (
              <th
                key={h}
                className="whitespace-nowrap py-2 pr-4 font-semibold text-slate-500 dark:text-slate-400"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function AdminTd({
  children,
  mono = false,
  className = "",
}: {
  children: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <td
      className={`whitespace-nowrap py-2.5 pr-4 text-foreground${
        mono ? " tabular-nums" : ""
      }${className ? ` ${className}` : ""}`}
    >
      {children}
    </td>
  );
}
