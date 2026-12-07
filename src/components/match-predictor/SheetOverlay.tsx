"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

let bodyLockCount = 0;
let previousBodyPaddingRight = "";

function lockBodyScroll() {
  bodyLockCount += 1;
  if (bodyLockCount !== 1 || typeof document === "undefined") return;

  const scrollbarGap = window.innerWidth - document.documentElement.clientWidth;
  previousBodyPaddingRight = document.body.style.paddingRight;
  document.body.style.overflow = "hidden";
  if (scrollbarGap > 0) {
    document.body.style.paddingRight = `${scrollbarGap}px`;
  }
}

function unlockBodyScroll() {
  bodyLockCount = Math.max(0, bodyLockCount - 1);
  if (bodyLockCount !== 0 || typeof document === "undefined") return;
  document.body.style.overflow = "";
  document.body.style.paddingRight = previousBodyPaddingRight;
  previousBodyPaddingRight = "";
}

/** Force-clear after HMR / interrupted unmounts leave a stuck lock. */
export function resetBodyScrollLock() {
  bodyLockCount = 0;
  if (typeof document !== "undefined") {
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
  }
  previousBodyPaddingRight = "";
}

export function SheetOverlay({
  open,
  onClose,
  title,
  hideHeader = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Hide title + X. Exit via backdrop tap, swipe-down, or Escape. */
  hideHeader?: boolean;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    lockBodyScroll();
    // Prefer the close control when present; otherwise focus the panel itself.
    window.requestAnimationFrame(() => {
      if (hideHeader) {
        panelRef.current?.focus();
      } else {
        closeRef.current?.focus();
      }
    });
    return () => {
      document.removeEventListener("keydown", onKey);
      unlockBodyScroll();
    };
  }, [open, onClose, hideHeader]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4"
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm dark:bg-black/65"
        aria-label="Close dialog"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={hideHeader ? title : undefined}
        aria-labelledby={hideHeader ? undefined : titleId}
        tabIndex={hideHeader ? -1 : undefined}
        className="liquid-glass-panel relative z-10 flex max-h-[min(92dvh,44rem)] w-full !max-w-3xl flex-col overflow-hidden rounded-t-[1.75rem] outline-none sm:rounded-[1.75rem]"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          touchStartY.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          const start = touchStartY.current;
          touchStartY.current = null;
          if (start == null) return;
          const end = e.changedTouches[0]?.clientY;
          if (end == null) return;
          // Swipe down from the top of the sheet to dismiss on phones.
          if (end - start > 72 && (bodyRef.current?.scrollTop ?? 0) <= 0) {
            onClose();
          }
        }}
      >
        {hideHeader ? (
          <div className="shrink-0 px-4 pt-2 sm:hidden" aria-hidden>
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
          </div>
        ) : (
          <div className="shrink-0 bg-inherit px-4 pb-3 pt-2 sm:px-6 sm:pt-4">
            <div
              className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600 sm:hidden"
              aria-hidden
            />
            <div className="flex items-start justify-between gap-3">
              <h2
                id={titleId}
                className="min-w-0 flex-1 pt-1.5 text-base font-bold leading-snug text-slate-900 dark:text-white sm:text-lg"
              >
                {title}
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
        <div
          ref={bodyRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6"
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

function SheetSelect({
  label,
  value,
  onChange,
  options,
  disabled,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="field-control w-full rounded-xl px-3 py-2.5 text-sm outline-none ring-indigo-500/30 focus:ring-2 disabled:opacity-60 dark:ring-cyan-500/30"
      >
        {placeholder && !value && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export { SheetSelect };
