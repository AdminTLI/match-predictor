"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ElementType,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const SCROLL_STEP_RATIO = 0.8;

export function HorizontalScrollRail({
  children,
  scrollerClassName,
  as: ScrollerTag = "div",
  resetKey,
  ariaLabel,
  leftAriaLabel = "Scroll left",
  rightAriaLabel = "Scroll right",
  role,
  showArrows = true,
  dataOverflow,
}: {
  children: ReactNode;
  scrollerClassName?: string;
  as?: "div" | "ul";
  resetKey?: string | number;
  ariaLabel?: string;
  leftAriaLabel?: string;
  rightAriaLabel?: string;
  role?: string;
  showArrows?: boolean;
  dataOverflow?: boolean;
}) {
  const scrollerRef = useRef<HTMLElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const maxLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const left = scroller.scrollLeft;
    setCanScrollLeft(left > 2);
    setCanScrollRight(left < maxLeft - 2);
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    const prefersCenterSnap =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 639px)").matches;

    const syncInitialScroll = () => {
      if (prefersCenterSnap) {
        // Mobile: center the first fixture card in the viewport.
        const firstCenterTarget = scroller.querySelector<HTMLElement>(
          '[data-hscroll-snap="center"]'
        );
        if (firstCenterTarget) {
          const scrollerRect = scroller.getBoundingClientRect();
          const targetRect = firstCenterTarget.getBoundingClientRect();
          const delta =
            targetRect.left +
            targetRect.width / 2 -
            (scrollerRect.left + scrollerRect.width / 2);
          if (Math.abs(delta) >= 1) {
            scroller.scrollLeft += delta;
          }
        }
      } else {
        // Desktop: always start flush left (date spine + first cards).
        scroller.scrollLeft = 0;
      }
      updateScrollState();
    };

    syncInitialScroll();
    // Layout / image decode can shift scroll after first paint; re-assert start.
    const raf = window.requestAnimationFrame(() => {
      syncInitialScroll();
      window.requestAnimationFrame(syncInitialScroll);
    });
    const t1 = window.setTimeout(syncInitialScroll, 50);
    const t2 = window.setTimeout(syncInitialScroll, 200);

    scroller.addEventListener("scroll", updateScrollState, { passive: true });
    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateScrollState())
        : null;
    resizeObserver?.observe(scroller);
    window.addEventListener("resize", updateScrollState);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      scroller.removeEventListener("scroll", updateScrollState);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [resetKey, updateScrollState]);

  function scrollByPage(direction: -1 | 1) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const delta =
      Math.max(220, scroller.clientWidth * SCROLL_STEP_RATIO) * direction;
    if (typeof scroller.scrollBy === "function") {
      scroller.scrollBy({ left: delta, behavior: "smooth" });
    } else {
      scroller.scrollLeft += delta;
    }
  }

  const Tag = ScrollerTag as ElementType;

  return (
    <div className="home-hscroll-shell relative min-w-0">
      <div
        className={`home-hscroll-fade home-hscroll-fade--left transition-opacity ${
          canScrollLeft ? "opacity-100" : "opacity-0"
        }`}
        aria-hidden
      />
      <div
        className={`home-hscroll-fade home-hscroll-fade--right transition-opacity ${
          canScrollRight ? "opacity-100" : "opacity-0"
        }`}
        aria-hidden
      />

      {showArrows && canScrollLeft ? (
        <button
          type="button"
          aria-label={leftAriaLabel}
          onClick={() => scrollByPage(-1)}
          className="home-hscroll-arrow absolute left-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-glass-border bg-background/90 text-foreground backdrop-blur-sm transition hover:bg-surface"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      {showArrows && canScrollRight ? (
        <button
          type="button"
          aria-label={rightAriaLabel}
          onClick={() => scrollByPage(1)}
          className="home-hscroll-arrow absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-glass-border bg-background/90 text-foreground backdrop-blur-sm transition hover:bg-surface"
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      ) : null}

      <Tag
        ref={scrollerRef}
        className={scrollerClassName}
        role={role}
        aria-label={ariaLabel}
        data-overflow={dataOverflow ? "true" : undefined}
      >
        {children}
      </Tag>
    </div>
  );
}
