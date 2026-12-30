"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Menu, Settings, X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { NavPlanChip } from "@/components/billing/NavPlanChip";
import { clearBillingMe } from "@/components/billing/useBillingMe";
import { ThemeToggle } from "./ThemeToggle";
import {
  APP_ACCOUNT_LINKS,
  APP_NAV_LINKS,
  type AppNavLink,
  isMarketingPath,
  MARKETING_NAV_LINKS,
} from "@/lib/marketing/routes";
import { PAGE_MAX_WIDTH_CLASS } from "@/lib/layout";

function linkActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function tournamentsActive(pathname: string, link: AppNavLink): boolean {
  if (!link.children) return false;
  return link.children.some((c) => linkActive(pathname, c.href));
}

type NavMode = "auto" | "compact" | "desktop";

function intrinsicClusterWidth(el: HTMLElement): number {
  const nav = el.querySelector("nav");
  if (nav instanceof HTMLElement) {
    const styles = getComputedStyle(el);
    const padding =
      (Number.parseFloat(styles.paddingLeft) || 0) +
      (Number.parseFloat(styles.paddingRight) || 0);
    return nav.scrollWidth + padding;
  }
  return Math.max(el.scrollWidth, el.offsetWidth);
}

function readDesktopNavNeededWidth(
  logo: HTMLElement | null,
  links: HTMLElement | null,
  actions: HTMLElement | null,
  centered = false
): number {
  if (!logo || !links || !actions) return Number.POSITIVE_INFINITY;
  const gap = 12;
  const linksWidth = intrinsicClusterWidth(links);
  const actionsWidth = intrinsicClusterWidth(actions);
  if (centered) {
    return Math.max(logo.offsetWidth, actionsWidth) * 2 + linksWidth + gap * 2;
  }
  return logo.offsetWidth + linksWidth + actionsWidth + gap * 2;
}

function readChromeContentWidth(chrome: HTMLElement): number {
  const styles = getComputedStyle(chrome);
  const padding =
    (Number.parseFloat(styles.paddingLeft) || 0) +
    (Number.parseFloat(styles.paddingRight) || 0);
  return Math.max(0, chrome.clientWidth - padding);
}

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openMenuLabel, setOpenMenuLabel] = useState<string | null>(null);
  const [openMobileGroup, setOpenMobileGroup] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [navMode, setNavMode] = useState<NavMode>("auto");
  const menuTitleId = useId();
  const chromeRef = useRef<HTMLDivElement>(null);
  const logoMeasureRef = useRef<HTMLAnchorElement>(null);
  const linksMeasureRef = useRef<HTMLDivElement>(null);
  const actionsMeasureRef = useRef<HTMLDivElement>(null);
  const marketing = isMarketingPath(pathname);
  const minimalAuthChrome =
    pathname === "/login" || pathname === "/signup" || pathname === "/beta" || pathname.startsWith("/beta/");

  useEffect(() => {
    setMenuOpen(false);
    setOpenMenuLabel(null);
    setOpenMobileGroup(null);
    setSettingsOpen(false);
  }, [pathname]);

  const measureNavFit = useCallback(() => {
    const chrome = chromeRef.current;
    if (!chrome) return;
    const needed = readDesktopNavNeededWidth(
      logoMeasureRef.current,
      linksMeasureRef.current,
      actionsMeasureRef.current,
      true
    );
    const available = readChromeContentWidth(chrome);
    const nextMode: NavMode = needed + 2 <= available ? "desktop" : "compact";
    setNavMode((current) => (current === nextMode ? current : nextMode));
  }, []);

  useLayoutEffect(() => {
    if (minimalAuthChrome) return;
    measureNavFit();
    const chrome = chromeRef.current;
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => measureNavFit()) : null;
    if (chrome) observer?.observe(chrome);
    if (linksMeasureRef.current) observer?.observe(linksMeasureRef.current);
    if (actionsMeasureRef.current) observer?.observe(actionsMeasureRef.current);
    window.addEventListener("resize", measureNavFit);
    void document.fonts?.ready.then(() => measureNavFit());
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measureNavFit);
    };
  }, [measureNavFit, minimalAuthChrome, marketing, isAdmin, pathname]);

  useEffect(() => {
    if (navMode === "desktop") {
      setMenuOpen(false);
      setOpenMenuLabel(null);
      setOpenMobileGroup(null);
    }
  }, [navMode]);

  useEffect(() => {
    if (!settingsOpen) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-settings-menu]")) return;
      setSettingsOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSettingsOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (marketing || minimalAuthChrome) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    async function loadRole() {
      try {
        const res = await fetch("/api/auth/me", { credentials: "same-origin" });
        if (!res.ok) {
          if (!cancelled) setIsAdmin(false);
          return;
        }
        const body = (await res.json()) as { role?: string };
        if (!cancelled) setIsAdmin(body.role === "admin");
      } catch {
        if (!cancelled) setIsAdmin(false);
      }
    }
    void loadRole();
    return () => {
      cancelled = true;
    };
  }, [marketing, minimalAuthChrome]);

  // Marketing pages are static/ISR - safe to warm. App routes are mostly
  // force-dynamic with heavy Supabase work; eager prefetch storms serverless
  // and can starve the click path. Prefetch those only on hover/focus.
  useEffect(() => {
    if (!marketing) return;
    const hrefs = new Set<string>(["/beta", "/login", "/about", "/sources"]);
    for (const link of MARKETING_NAV_LINKS) {
      if (link.children) {
        for (const child of link.children) hrefs.add(child.href);
      } else if (link.href) {
        hrefs.add(link.href);
      }
    }
    for (const href of hrefs) {
      router.prefetch(href);
    }
  }, [marketing, router]);

  function prefetchAppRoute(href: string) {
    if (marketing) return;
    router.prefetch(href);
  }

  useEffect(() => {
    if (!menuOpen) return;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setOpenMobileGroup(null);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      clearBillingMe();
      router.push("/");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
      setMenuOpen(false);
      setSettingsOpen(false);
    }
  }

  const accountLinks = APP_ACCOUNT_LINKS.filter(
    (link) => !link.adminOnly || isAdmin
  );
  const accountActive = accountLinks.some((link) =>
    linkActive(pathname, link.href)
  );

  function renderSettingsMenu() {
    return (
      <div className="relative" data-settings-menu>
        <button
          type="button"
          onClick={() => {
            setOpenMenuLabel(null);
            setSettingsOpen((open) => !open);
          }}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
            settingsOpen || accountActive
              ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
              : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          }`}
          aria-label="Settings"
          aria-expanded={settingsOpen}
          aria-haspopup="menu"
        >
          <Settings className="h-4 w-4" aria-hidden />
        </button>
        {settingsOpen ? (
          <div
            role="menu"
            aria-label="Settings"
            className="glass-surface site-nav-menu absolute right-0 top-full z-50 mt-2 rounded-2xl p-1.5 shadow-xl"
          >
            {accountLinks.map((link) => {
              const active = linkActive(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  role="menuitem"
                  prefetch={false}
                  onMouseEnter={() => prefetchAppRoute(link.href)}
                  onFocus={() => prefetchAppRoute(link.href)}
                  className={`block whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-white"
                      : "text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-900"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <div className="my-1.5 border-t border-slate-200 dark:border-slate-700" />
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="block w-full whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60 dark:text-slate-100 dark:hover:bg-slate-900"
            >
              {isLoggingOut ? "Signing out…" : "Log out"}
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  const navInactive =
    "text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white";
  const navActive =
    "bg-slate-950 text-white dark:bg-white dark:text-slate-950";

  function renderNavItem(link: AppNavLink, mobile = false) {
    if (link.children) {
      const active = tournamentsActive(pathname, link);
      if (mobile) {
        const groupId = `nav-group-${link.label.toLowerCase().replace(/\s+/g, "-")}`;
        const expanded = openMobileGroup === link.label;
        return (
          <div key={link.label} className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() =>
                setOpenMobileGroup((current) => (current === link.label ? null : link.label))
              }
              className={`flex min-h-12 w-full items-center justify-between rounded-2xl px-4 text-base font-semibold transition ${
                active || expanded
                  ? "bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-white"
                  : "text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
              }`}
              aria-expanded={expanded}
              aria-controls={groupId}
            >
              {link.label}
              <ChevronDown
                className={`h-4 w-4 shrink-0 opacity-80 transition ${expanded ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
            {expanded ? (
              <div id={groupId} className="flex flex-col gap-1">
                {link.children.map((child) => {
                  const childActive = linkActive(pathname, child.href);
                  return (
                    <Link
                      key={child.href}
                      href={child.href}
                      prefetch={marketing ? undefined : false}
                      onMouseEnter={() => prefetchAppRoute(child.href)}
                      onFocus={() => prefetchAppRoute(child.href)}
                      className={`flex min-h-12 items-center rounded-2xl px-4 pl-6 text-base font-semibold transition ${
                        childActive
                          ? "bg-slate-950 text-white dark:bg-slate-100 dark:text-slate-950"
                          : "text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {child.label}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      }

      const menuOpenForLink = openMenuLabel === link.label;
      return (
        <div key={link.label} className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenuLabel((current) => (current === link.label ? null : link.label))
            }
            onBlur={() => {
              // delay so click on link registers
              window.setTimeout(() => setOpenMenuLabel(null), 150);
            }}
            className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-semibold transition-all duration-300 xl:px-4 xl:text-[15px] ${
              active ? navActive : navInactive
            }`}
            aria-expanded={menuOpenForLink}
            aria-haspopup="menu"
          >
            {link.label}
            <ChevronDown className="h-4 w-4 opacity-80" aria-hidden />
          </button>
          {menuOpenForLink ? (
            <div
              role="menu"
              className={`glass-surface site-nav-menu absolute top-full z-50 mt-2 rounded-2xl p-1.5 shadow-xl ${
                link.label === "Company" || link.label === "Coverage" || link.label === "Tournaments"
                  ? "right-0"
                  : "left-0"
              }`}
            >
              {link.children.map((child) => {
                const childActive = linkActive(pathname, child.href);
                return (
                  <Link
                    key={child.href}
                    href={child.href}
                    role="menuitem"
                    prefetch={marketing ? undefined : false}
                    onMouseEnter={() => prefetchAppRoute(child.href)}
                    onFocus={() => prefetchAppRoute(child.href)}
                    className={`block whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                      childActive
                        ? "bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-white"
                        : "text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-900"
                    }`}
                  >
                    {child.label}
                  </Link>
                );
              })}
            </div>
          ) : null}
        </div>
      );
    }

    const active = linkActive(pathname, link.href);
    if (mobile) {
      return (
        <Link
          key={link.href}
          href={link.href}
          prefetch={marketing ? undefined : false}
          onMouseEnter={() => prefetchAppRoute(link.href)}
          onFocus={() => prefetchAppRoute(link.href)}
          className={`flex min-h-12 items-center rounded-2xl px-4 text-base font-semibold transition ${
            active
              ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
              : "text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          {link.label}
        </Link>
      );
    }

    return (
      <Link
        key={link.href}
        href={link.href}
        prefetch={marketing ? undefined : false}
        onMouseEnter={() => prefetchAppRoute(link.href)}
        onFocus={() => prefetchAppRoute(link.href)}
        className={`flex items-center justify-center whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-semibold transition-all duration-300 xl:px-4 xl:text-[15px] ${
          active ? navActive : navInactive
        }`}
      >
        {link.label}
      </Link>
    );
  }

  function renderLinks(links: readonly AppNavLink[], logoHref: string) {
    const withAdmin: readonly AppNavLink[] =
      !marketing && isAdmin
        ? [...links, { href: "/admin", label: "Admin" }]
        : links;

    const desktopNavLinks = (
      <nav className="flex w-auto shrink-0 items-stretch justify-center gap-1 xl:gap-1.5">
        {withAdmin.map((link) => renderNavItem(link))}
      </nav>
    );

    return (
      <header
        className="site-nav pointer-events-none sticky top-0 z-50 px-3 pt-3 sm:px-4 sm:pt-4"
        data-nav-mode={navMode}
      >
        <div
          ref={chromeRef}
          className={`glass-chrome glass-chrome-float pointer-events-auto relative mx-auto ${PAGE_MAX_WIDTH_CLASS} min-w-0 px-3 py-2.5 sm:px-4 sm:py-3`}
        >
          <div
            className={`site-nav-compact items-center gap-2 ${
              marketing
                ? "grid-cols-[1fr_auto_1fr]"
                : "grid-cols-[auto_minmax(0,1fr)_auto]"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                const currentGroup = withAdmin.find(
                  (link) => link.children && tournamentsActive(pathname, link)
                );
                setOpenMobileGroup(currentGroup?.label ?? null);
                setMenuOpen(true);
              }}
              className="flex h-11 w-11 items-center justify-center justify-self-start rounded-full text-slate-700 transition hover:bg-black/5 hover:text-slate-950 dark:text-slate-100 dark:hover:bg-white/10 dark:hover:text-white"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-drawer"
            >
              <Menu className="h-5 w-5" aria-hidden />
            </button>
            <Link
              href={logoHref}
              prefetch={marketing ? undefined : false}
              onMouseEnter={() => prefetchAppRoute(logoHref)}
              onFocus={() => prefetchAppRoute(logoHref)}
              className="justify-self-center transition-opacity hover:opacity-90"
            >
              <BrandLogo size="md" markOnly />
            </Link>
            {marketing ? (
              <div className="flex items-center justify-self-end gap-1 sm:gap-1.5">
                <Link
                  href="/login"
                  className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-2.5 text-sm font-semibold transition sm:px-3 ${navInactive}`}
                >
                  Sign in
                </Link>
                <Link
                  href="/beta"
                  className="hidden min-h-11 shrink-0 items-center whitespace-nowrap rounded-full bg-slate-950 px-2.5 text-sm font-bold text-white dark:bg-white dark:text-slate-950 sm:inline-flex sm:px-3"
                >
                  Join Beta
                </Link>
              </div>
            ) : (
              <div className="flex items-center justify-self-end gap-1">
                <ThemeToggle />
                {renderSettingsMenu()}
              </div>
            )}
          </div>

          {marketing ? (
            <div
              className="site-nav-desktop grid-cols-[1fr_auto_1fr] items-center gap-3"
              aria-hidden={navMode === "compact" ? true : undefined}
            >
              <Link
                ref={logoMeasureRef}
                href={logoHref}
                prefetch={undefined}
                className="shrink-0 justify-self-start transition-opacity hover:opacity-90"
              >
                <BrandLogo size="md" markOnly />
              </Link>
              <div
                ref={linksMeasureRef}
                className="flex min-w-0 items-center justify-self-center overflow-visible rounded-full p-1.5"
              >
                {desktopNavLinks}
              </div>
              <div
                ref={actionsMeasureRef}
                className="flex shrink-0 items-center justify-self-end gap-2"
              >
                <ThemeToggle />
                <Link
                  href="/login"
                  className={`whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition xl:px-4 ${navInactive}`}
                >
                  Sign in
                </Link>
                <Link
                  href="/beta"
                  className="shrink-0 whitespace-nowrap rounded-full bg-slate-950 px-3 py-2 text-sm font-bold text-white dark:bg-white dark:text-slate-950 xl:px-4"
                >
                  Join Beta
                </Link>
              </div>
            </div>
          ) : (
            <div
              className="site-nav-desktop-app grid-cols-[1fr_auto_1fr] items-center gap-3"
              aria-hidden={navMode === "compact" ? true : undefined}
            >
              <Link
                ref={logoMeasureRef}
                href={logoHref}
                prefetch={false}
                onMouseEnter={() => prefetchAppRoute(logoHref)}
                onFocus={() => prefetchAppRoute(logoHref)}
                className="shrink-0 justify-self-start transition-opacity hover:opacity-90"
              >
                <BrandLogo size="md" markOnly />
              </Link>
              <div
                ref={linksMeasureRef}
                className="flex min-w-0 items-center justify-self-center overflow-visible rounded-full p-1.5"
              >
                {desktopNavLinks}
              </div>
              <div
                ref={actionsMeasureRef}
                className="flex shrink-0 items-center justify-self-end gap-2"
              >
                <ThemeToggle />
                <NavPlanChip />
                {renderSettingsMenu()}
              </div>
            </div>
          )}
        </div>

        {menuOpen ? (
          <div className="site-nav-drawer-root pointer-events-auto" id="mobile-nav-drawer">
            <button
              type="button"
              className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-md"
              aria-label="Close menu"
              onClick={() => {
                setMenuOpen(false);
                setOpenMobileGroup(null);
              }}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={menuTitleId}
              className="glass-surface fixed inset-x-3 top-3 z-[70] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[1.75rem] p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <p
                  id={menuTitleId}
                  className="text-sm font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300"
                >
                  Menu
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setOpenMobileGroup(null);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>

              {marketing ? (
                <Link
                  href="/beta"
                  className="mt-3 flex min-h-12 items-center justify-center rounded-full bg-slate-950 px-4 text-sm font-bold text-white dark:bg-white dark:text-slate-950 sm:hidden"
                >
                  Join Beta
                </Link>
              ) : null}

              <nav className="mt-3 flex flex-col gap-1" aria-label="Primary">
                {withAdmin.map((link) => renderNavItem(link, true))}
              </nav>

              {marketing ? (
                <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-700">
                  <p className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Appearance
                  </p>
                  <ThemeToggle />
                </div>
              ) : (
                <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
                  <div className="flex flex-col gap-1">
                    <p className="px-4 pb-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                      Settings
                    </p>
                    {accountLinks.map((link) => {
                      const active = linkActive(pathname, link.href);
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          prefetch={false}
                          onMouseEnter={() => prefetchAppRoute(link.href)}
                          onFocus={() => prefetchAppRoute(link.href)}
                          className={`flex min-h-12 items-center rounded-2xl px-4 text-base font-semibold transition ${
                            active
                              ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
                              : "text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          {link.label}
                        </Link>
                      );
                    })}
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className="mt-2 flex min-h-11 w-full items-center justify-center rounded-full px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {isLoggingOut ? "Signing out…" : "Log out"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </header>
    );
  }

  if (minimalAuthChrome) {
    return (
      <header className="pointer-events-none sticky top-0 z-50 px-3 pt-3 sm:px-4 sm:pt-4">
        <div className={`glass-chrome glass-chrome-float pointer-events-auto mx-auto flex ${PAGE_MAX_WIDTH_CLASS} min-w-0 items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3`}>
          <Link href="/" className="shrink-0">
            <BrandLogo size="md" markOnly />
          </Link>
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            {pathname === "/login" ? (
              <Link
                href="/beta"
                className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 sm:px-4"
              >
                Join Beta
              </Link>
            ) : (
              <Link
                href="/login"
                className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 sm:px-4"
              >
                Sign in
              </Link>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>
    );
  }

  if (marketing) {
    return renderLinks(MARKETING_NAV_LINKS, "/");
  }

  return renderLinks(APP_NAV_LINKS, "/home");
}
