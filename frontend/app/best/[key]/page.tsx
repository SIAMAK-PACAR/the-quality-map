"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, ClipboardList } from "lucide-react";
import { HowWeChoose, plural } from "@/components/best/BestLists";
import { KindTile } from "@/components/KindIcon";
import { ConfidenceMeter, DimensionBars, ScoreBadge, StatusBadge, TierBadge } from "@/components/quality";
import { Button, Notice, Skeleton } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import { kindOf, listKind } from "@/lib/map/icons";
import type { BestEntry, BestList } from "@/lib/types";
import { cn } from "@/lib/utils";

const QualityMap = dynamic(() => import("@/components/map/QualityMap"), {
  ssr: false, loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

function fmtDate(s: string | null | undefined, locale: string) {
  return s ? new Date(s).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { year: "numeric", month: "long", day: "numeric" }) : null;
}

export default function BestListPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = use(params);
  const { t, pick, locale } = useI18n();
  const [list, setList] = useState<BestList | null>(null);
  const [err, setErr] = useState<"notfound" | "error" | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setErr(null);
    // highlights come back in the request locale, so refetch when the language changes
    api.list(key, locale, { signal: ctl.signal }).then(setList)
      .catch((e) => { if (!(e instanceof DOMException)) setErr(e instanceof ApiError && e.status === 404 ? "notfound" : "error"); });
    return () => ctl.abort();
  }, [key, locale, nonce]);

  const goTo = useCallback((id: string) => { window.location.href = `/place/${id}`; }, []);

  if (err) return <div className="container py-16">
    <Notice tone={err === "notfound" ? "info" : "error"}>{err === "notfound" ? t("best.notFound") : t("search.error")}</Notice>
    <div className="mt-4 flex gap-2">
      {err === "error" && <Button variant="secondary" onClick={() => setNonce((n) => n + 1)}>{t("common.retry")}</Button>}
      <Link href="/best" className="pressable inline-flex h-11 items-center rounded-md px-4 text-sm font-medium text-ink-soft hover:bg-paper-2 hover:text-ink">{t("best.allLists")}</Link>
    </div>
  </div>;

  if (!list) return <div className="container space-y-4 py-12" aria-busy="true">
    <Skeleton className="h-6 w-40" /><Skeleton className="h-12 w-2/3" /><Skeleton className="h-5 w-1/2" />
    <div className="grid gap-6 pt-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"><div className="space-y-4"><Skeleton className="h-64" /><Skeleton className="h-64" /></div><Skeleton className="h-80" /></div>
  </div>;

  const kind = listKind(list.key, list.category_slug);
  const title = pick(list.title_i18n) || kind.label[locale];
  const selected = [...list.selected].sort((a, b) => a.rank - b.rank);
  const updated = fmtDate(list.updated_at, locale);
  const mappable = selected.filter((p) => p.lat != null && p.lng != null);

  return <div className="container py-10">
    <nav aria-label="breadcrumb" className="text-sm text-ink-muted">
      <Link href="/best" className="hover:text-ink">{t("best.title")}</Link> / <span className="text-ink-soft">{title}</span></nav>

    <header className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start">
      <KindTile kind={kind} size="lg" />
      <div className="min-w-0">
        <p className="eyebrow">{t("best.eyebrow")}</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.08] tracking-tight md:text-5xl">{title}</h1>
        {pick(list.description_i18n) && <p className="mt-3 max-w-2xl text-lg text-ink-soft">{pick(list.description_i18n)}</p>}
        <p className="mt-3 text-sm text-ink-muted tabular">
          {plural(t, selected.length, "best.selectedOne", "best.selectedMany")} · {plural(t, list.candidate_count, "best.candidatesOne", "best.candidatesMany")}
          {updated && <> · {t("best.updated", { date: updated })}</>}</p>
      </div>
    </header>

    <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div>
        {selected.length === 0 ? <EmptyList candidates={list.candidate_count} /> :
          <ol className="space-y-5">{selected.map((e, i) =>
            <li key={e.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 6) * 50}ms` }}>
              <Entry e={e} active={active === e.id} onHover={setActive} />
            </li>)}</ol>}
      </div>
      <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
        {mappable.length > 0 && <section aria-labelledby="best-map">
          <h2 id="best-map" className="eyebrow mb-3">{t("best.mapTitle")}</h2>
          <div className="h-72 overflow-hidden rounded-lg border border-line lg:h-80">
            <QualityMap places={mappable} activeId={active} onSelect={goTo} className="h-full w-full" single={mappable.length === 1} />
          </div>
        </section>}
        <HowWeChoose compact />
      </aside>
    </div>
  </div>;
}

function Entry({ e, active, onHover }: { e: BestEntry; active: boolean; onHover: (id: string | null) => void }) {
  const { t, locale } = useI18n();
  const kind = kindOf(e);
  const assessed = fmtDate(e.assessed_at, locale);
  const headingId = `entry-${e.id}`;
  return <article aria-labelledby={headingId} onMouseEnter={() => onHover(e.id)} onMouseLeave={() => onHover(null)}
    className={cn("rounded-lg border bg-surface p-5 transition-[border-color,box-shadow] duration-150 ease-out md:p-6",
      active ? "border-ink/40 shadow-card" : "border-line")}>
    <div className="flex gap-4 md:gap-6">
      <p className={cn("w-12 shrink-0 font-serif text-4xl font-semibold leading-none tabular md:w-16 md:text-5xl", e.rank === 1 ? "text-accent" : "text-ink")}>
        <span className="sr-only">{t("best.rank", { n: e.rank })}</span><span aria-hidden>#{e.rank}</span></p>
      <div className="min-w-0 flex-1">
        <h2 id={headingId} className="font-serif text-2xl font-semibold leading-tight">
          <Link href={`/place/${e.id}`} className="hover:underline underline-offset-4" onFocus={() => onHover(e.id)}>{e.name}</Link></h2>
        <p className="eyebrow mt-1.5 flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: kind.color }} />
          {kind.label[locale]}{e.street_address ? <span className="normal-case tracking-normal"> · {e.street_address}</span> : null}</p>
        {/* PQI, tier and evidence confidence are never shown apart */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ScoreBadge score={e.pqi_score} tier={e.pqi_tier} />
          <div className="flex flex-col gap-1.5">
            <TierBadge tier={e.pqi_tier} className="self-start" />
            <ConfidenceMeter level={e.confidence} />
          </div>
          <StatusBadge status={e.identity_verified ? "independently_verified" : e.info_status} className="sm:ml-auto" />
        </div>
      </div>
    </div>

    <div className="mt-6 grid gap-6 md:grid-cols-2">
      <div><h3 className="eyebrow mb-3">{t("place.dimensions")}</h3><DimensionBars scores={e.dimension_scores} tier={e.pqi_tier} /></div>
      <div>
        <h3 className="eyebrow mb-3">{t("best.why")}</h3>
        {e.highlights.length === 0 ? <p className="text-sm text-ink-muted">{t("best.whyEmpty")}</p> :
          <ul className="space-y-2">{e.highlights.map((h, i) => <li key={i} className="flex gap-2 text-sm text-ink-2">
            <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-tier-premium" />{h}</li>)}</ul>}
      </div>
    </div>

    <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm">
      <span className="text-ink-muted">{assessed ? t("best.assessed", { date: assessed }) : "—"}</span>
      <Link href={`/place/${e.id}`} className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline">
        {t("best.profile")}<ArrowRight aria-hidden className="h-3.5 w-3.5" /></Link>
    </footer>
  </article>;
}

function EmptyList({ candidates }: { candidates: number }) {
  const { t } = useI18n();
  return <section className="rounded-lg border border-dashed border-line-strong bg-surface p-6 md:p-8" aria-labelledby="empty-title">
    <span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-paper-2 text-ink-soft"><ClipboardList className="h-5 w-5" /></span>
    <h2 id="empty-title" className="mt-4 font-serif text-2xl font-semibold">{t("best.emptyTitle")}</h2>
    <p className="mt-2 max-w-xl text-ink-soft">{t("best.emptyBody")}</p>
    <p className="mt-4 text-sm font-medium tabular">{candidates === 0 ? t("best.emptyNoCandidates")
      : plural(t, candidates, "best.emptyCandidatesOne", "best.emptyCandidatesMany")}</p>
    <Link href="/methodology" className="mt-5 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4 hover:text-accent">
      {t("best.howMore")}<ArrowRight aria-hidden className="h-3.5 w-3.5" /></Link>
  </section>;
}
