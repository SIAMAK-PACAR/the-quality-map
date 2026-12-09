"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useCompare } from "@/lib/compare";
import { useI18n } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

function Logo() {
  return <Link href="/" className="flex items-center gap-2.5" aria-label="The Quality Map">
    <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-ink">
      <span className="h-3 w-3 rounded-full border-2 border-accent bg-ink" />
    </span>
    <span className="font-serif text-[1.15rem] font-semibold tracking-tight">The Quality Map</span>
  </Link>;
}

export function Header() {
  const { t, locale, setLocale } = useI18n();
  const { user, signOut } = useAuth();
  const { ids } = useCompare();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/best", label: t("nav.best") },
    { href: "/", label: t("nav.explore") },
    { href: "/compare", label: `${t("nav.compare")}${ids.length ? ` (${ids.length})` : ""}` },
    { href: "/advisor", label: t("nav.advisor") },
    { href: "/methodology", label: t("nav.methodology") },
    ...(user && (user.role === "admin" || user.role === "assessor") ? [{ href: "/admin", label: t("nav.admin") }] : []),
  ];
  const isActive = (href: string) => path === href || (href !== "/" && path.startsWith(`${href}/`));
  const linkCls = (href: string) => cn("rounded-md px-3 py-2 text-sm font-medium",
    isActive(href) ? "text-ink" : "text-ink-soft hover:text-ink");
  return <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
    <div className="container flex h-16 items-center justify-between gap-4">
      <Logo />
      <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
        {links.map((l) => <Link key={l.href} href={l.href} className={linkCls(l.href)} aria-current={isActive(l.href) ? "page" : undefined}>{l.label}</Link>)}
      </nav>
      <div className="hidden items-center gap-2 md:flex">
        <button onClick={() => setLocale(locale === "sv" ? "en" : "sv")} className="pressable rounded-md px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-paper-2"
          aria-label="Language">{locale === "sv" ? "EN" : "SV"}</button>
        {user ? <button onClick={signOut} className="pressable rounded-md px-3 py-2 text-sm text-ink-soft hover:bg-paper-2">{t("nav.logout")}</button>
          : <Link href="/login" className="pressable rounded-md bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-ink-2">{t("nav.login")}</Link>}
      </div>
      <button className="grid h-11 w-11 place-items-center md:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">
        {open ? <X /> : <Menu />}</button>
    </div>
    {open && <div className="border-t border-line bg-paper md:hidden">
      <nav className="container flex flex-col py-2" aria-label="Mobile">
        {links.map((l) => <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="py-3 text-base">{l.label}</Link>)}
        <div className="flex items-center gap-4 border-t border-line py-3">
          <button onClick={() => setLocale(locale === "sv" ? "en" : "sv")} className="text-sm font-semibold">{locale === "sv" ? "English" : "Svenska"}</button>
          {user ? <button onClick={() => { signOut(); setOpen(false); }} className="text-sm">{t("nav.logout")}</button>
            : <Link href="/login" onClick={() => setOpen(false)} className="text-sm font-semibold">{t("nav.login")}</Link>}
        </div>
      </nav>
    </div>}
  </header>;
}

export function Footer() {
  const { t } = useI18n();
  return <footer className="mt-16 border-t border-line">
    <div className="container flex flex-col gap-2 py-8 text-sm text-ink-muted md:flex-row md:items-center md:justify-between">
      <p><span className="font-serif font-semibold text-ink">The Quality Map</span> — {t("brand.tagline")}</p>
      <p>{t("footer.principles")} · {t("footer.data")}</p>
    </div>
  </footer>;
}
