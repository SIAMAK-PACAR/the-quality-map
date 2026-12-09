"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { KindTile } from "@/components/KindIcon";
import { Button, Notice, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { MsgKey } from "@/lib/i18n/dict";
import { listKind } from "@/lib/map/icons";
import type { ListSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

type T = (k: MsgKey, vars?: Record<string, string | number>) => string;
/** "1 utvald" / "3 utvalda" — the dictionary has no plural rules, so pick the key by count. */
export const plural = (t: T, n: number, one: MsgKey, many: MsgKey) => (n === 1 ? t(one) : t(many, { n }));

export function useLists() {
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    setError(false); setLists(null);
    api.lists({ signal: ctl.signal }).then(setLists).catch((e) => { if (!(e instanceof DOMException)) setError(true); });
    return () => ctl.abort();
  }, [nonce]);
  return { lists, error, retry: () => setNonce((n) => n + 1) };
}

export function ListCard({ l, index = 0 }: { l: ListSummary; index?: number }) {
  const { t, pick, locale } = useI18n();
  const kind = listKind(l.key, l.category_slug);
  const empty = l.selected_count === 0;
  return <Link href={`/best/${encodeURIComponent(l.key)}`}
    style={{ animationDelay: `${Math.min(index, 8) * 50}ms` }}
    className="pressable group flex h-full animate-fade-up flex-col rounded-lg border border-line bg-surface p-5 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-float">
    <div className="flex items-start justify-between gap-3">
      <KindTile kind={kind} />
      {empty && <span className="rounded-full bg-paper-2 px-2.5 py-0.5 text-[11px] font-semibold text-ink-soft">{t("best.assessing")}</span>}
    </div>
    <h3 className="mt-4 font-serif text-xl font-semibold leading-tight">{pick(l.title_i18n) || kind.label[locale]}</h3>
    {pick(l.description_i18n) && <p className="mt-1.5 line-clamp-2 text-sm text-ink-soft">{pick(l.description_i18n)}</p>}
    <div className="mt-auto flex items-end justify-between gap-3 pt-5">
      <p className="text-sm tabular">
        <span className={cn("font-semibold", empty ? "text-ink-muted" : "text-ink")}>{plural(t, l.selected_count, "best.selectedOne", "best.selectedMany")}</span>
        <span className="text-ink-muted"> · {plural(t, l.candidate_count, "best.candidatesOne", "best.candidatesMany")}</span>
      </p>
      <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-ink" />
    </div>
  </Link>;
}

/** Grid of every best-of list with loading / error / empty states. */
export function BestListsGrid({ className }: { className?: string }) {
  const { t } = useI18n();
  const { lists, error, retry } = useLists();
  if (error) return <div className={className}><Notice tone="error">{t("search.error")}</Notice>
    <Button variant="secondary" className="mt-3" onClick={retry}>{t("common.retry")}</Button></div>;
  if (!lists) return <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", className)} aria-busy="true">
    {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-48 rounded-lg" />)}</div>;
  if (lists.length === 0) return <Notice className={className}>{t("best.listsEmpty")}</Notice>;
  return <ul className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", className)}>
    {lists.map((l, i) => <li key={l.key}><ListCard l={l} index={i} /></li>)}
  </ul>;
}

/** The selection rules, stated plainly. Shown wherever a list is shown. */
export function HowWeChoose({ className, compact }: { className?: string; compact?: boolean }) {
  const { t } = useI18n();
  const steps: MsgKey[] = ["best.how1", "best.how2", "best.how3", "best.how4"];
  return <section aria-labelledby="how-we-choose" className={cn("rounded-lg border border-line bg-surface p-5 md:p-6", className)}>
    <h2 id="how-we-choose" className="font-serif text-xl font-semibold">{t("best.howTitle")}</h2>
    <ol className={cn("mt-4 grid gap-4", !compact && "md:grid-cols-4")}>
      {steps.map((k, i) => <li key={k} className="flex gap-3">
        <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line-strong font-serif text-sm font-semibold tabular">{i + 1}</span>
        <p className="text-sm text-ink-2">{t(k)}</p>
      </li>)}
    </ol>
    <p className="mt-5 flex items-start gap-2 rounded-md bg-paper-2 px-3 py-2.5 text-sm font-medium text-ink">
      <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-tier-premium" />{t("best.howNoPay")}</p>
    <Link href="/methodology" className="mt-3 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4 hover:text-accent">
      {t("best.howMore")}<ArrowRight aria-hidden className="h-3.5 w-3.5" /></Link>
  </section>;
}
