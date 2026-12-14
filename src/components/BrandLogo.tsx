import Image from "next/image";
import { BRAND_NAME } from "@/lib/brand";

const sizeClass = {
  sm: "text-base",
  md: "text-lg",
  lg: "text-2xl",
  hero: "text-[clamp(2rem,6vw,4.25rem)] leading-none",
} as const;

const markClass = {
  sm: "h-6 w-auto",
  md: "h-8 w-auto",
  lg: "h-10 w-auto",
  hero: "h-[clamp(2.25rem,7vw,4.75rem)] w-auto",
} as const;

const markHeightPx = {
  sm: 24,
  md: 32,
  lg: 40,
  hero: 76,
} as const;

export function BrandLogo({
  size = "md",
  className = "",
  prefix = "Beyond",
  label = BRAND_NAME,
  /** When true, render only the graphic mark (no wordmark text). */
  markOnly = false,
}: {
  size?: keyof typeof sizeClass;
  className?: string;
  /** Wordmark text before the styled xG suffix. */
  prefix?: string;
  /** Accessible name for the wordmark. */
  label?: string;
  markOnly?: boolean;
}) {
  const hero = size === "hero";
  const h = markHeightPx[size];
  const w = Math.round(h * 1.117);

  if (markOnly) {
    return (
      <Image
        src="/brand/logo.png"
        alt={label}
        width={w}
        height={h}
        className={`brand-mark-img shrink-0 object-contain ${markClass[size]} ${className}`.trim()}
        priority={size === "md"}
      />
    );
  }

  return (
    <span
      className={`brand-wordmark inline font-extrabold tracking-tighter ${sizeClass[size]} ${hero ? "brand-wordmark-hero" : ""} ${className}`.trim()}
      aria-label={label}
    >
      <span className="text-slate-950 dark:text-white">{prefix}</span>
      <span className="brand-wordmark-xg">xG</span>
    </span>
  );
}
