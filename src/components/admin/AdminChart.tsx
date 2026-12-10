"use client";

import type { ReactNode } from "react";
import { ResponsiveContainer } from "recharts";

export function AdminChart({
  children,
  height = 280,
}: {
  children: ReactNode;
  height?: number;
}) {
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children as React.ReactElement}
      </ResponsiveContainer>
    </div>
  );
}
