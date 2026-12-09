"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LocateFixed, Search } from "lucide-react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BestListsGrid } from "@/components/best/BestLists";
import { PlaceCard } from "@/components/PlaceCard";
import { Button, Input, Notice, Select, Skeleton } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { NEAR_ME_RADIUS_M } from "@/lib/config";
import { useI18n } from "@/lib/i18n/context";
import type { Category, PlaceSummary, Tier } from "@/lib/types";

const QualityMap = dynamic(() => import("@/components/map/QualityMap"), {
  ssr: false, loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

export default function Home() {
  const { t, pick } = useI18n();
  const [cats, setCats] = useState<Category[]>([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [minTier, setMinTier] = useState<Tier | "">("");
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [places, setPlaces] = useState<PlaceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState({ q: "", category: "", minTier: "" as Tier | "" });

  useEffect(() => { api.categories().then(setCats).catch(() => setCats([])); }, []);

  useEffect(() => {
    const ctl = new AbortController();
    setPlaces(null); setError(null);
    api.searchPlaces({ q: submitted.q || undefined, category: submitted.category || undefined,
      min_tier: submitted.minTier || undefined, limit: 500,
      ...(me ? { lat: me.lat, lng: me.lng, radius_m: NEAR_ME_RADIUS_M } : {}) }, ctl.signal)
      .then(setPlaces)
      .catch((e) => { if (!(e instanceof DOMException)) setError(e instanceof ApiError ? t("search.error") : t("common.error")); });
    return () => ctl.abort();
  }, [submitted, me, t]);

  const catName = useMemo(() => Object.fromEntries(cats.map((c) => [c.slug, pick(c.name_i18n)])), [cats, pick]);
  const nearMe = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) => setMe({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError(t("search.geoDenied")), { timeout: 10000 });
  }, [t]);
  const filtersEmpty = !submitted.q && !submitted.category && !submitted.minTier && !me;

  return <div>
    <section className="container pb-10 pt-12 md:pt-16" aria-labelledby="best-heading">
      <p className="eyebrow">Helsingborg · Skåne</p>
      <h1 className="mt-3 max-w-3xl font-serif text-4xl font-semibold leading-[1.08] tracking-tight md:text-6xl">{t("home.title")}</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-soft">{t("home.lead")}</p>
      <div className="mt-12 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-line pt-8">
        <div className="max-w-2xl">
          <h2 id="best-heading" className="font-serif text-3xl font-semibold tracking-tight md:text-4xl">{t("best.title")}</h2>
          <p className="mt-2 text-ink-soft">{t("best.lead")}</p>
        </div>
        <Link href="/methodology" className="inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4 hover:text-accent">
          {t("best.howTitle")}<ArrowRight aria-hidden className="h-3.5 w-3.5" /></Link>
      </div>
      <BestListsGrid className="mt-6" />
    </section>

    <section className="container pb-8 pt-6" aria-labelledby="explore-heading">
      <div className="border-t border-line pt-8">
        <h2 id="explore-heading" className="font-serif text-2xl font-semibold tracking-tight md:text-3xl">{t("best.exploreAll")}</h2>
        <p className="mt-1.5 max-w-2xl text-ink-soft">{t("best.exploreLead")}</p>
      </div>
      <form className="mt-6 grid gap-3 rounded-lg border border-line bg-surface p-3 shadow-card md:grid-cols-[1fr_220px_180px_auto_auto]"
        onSubmit={(e) => { e.preventDefault(); setSubmitted({ q, category, minTier }); }} role="search">
        <label className="sr-only" htmlFor="q">{t("search.placeholder")}</label>
        <Input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search.placeholder")} maxLength={200} />
        <label className="sr-only" htmlFor="cat">{t("search.allCategories")}</label>
        <Select id="cat" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">{t("search.allCategories")}</option>
          {cats.map((c) => <option key={c.slug} value={c.slug}>{pick(c.name_i18n)}</option>)}
        </Select>
        <label className="sr-only" htmlFor="tier">{t("search.minTier")}</label>
        <Select id="tier" value={minTier} onChange={(e) => setMinTier(e.target.value as Tier | "")}>
          <option value="">{t("search.anyTier")}</option>
          {(["elite", "premium", "approved"] as Tier[]).map((x) => <option key={x} value={x}>{t(`tier.${x}`)}</option>)}
        </Select>
        <Button type="button" variant="secondary" onClick={nearMe}><LocateFixed className="h-4 w-4" aria-hidden />{t("search.nearMe")}</Button>
        <Button type="submit"><Search className="h-4 w-4" aria-hidden />{t("search.button")}</Button>
      </form>
    </section>

    <section className="container grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="order-2 lg:order-1">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-sm text-ink-soft" aria-live="polite">{places ? t("search.results", { n: places.length }) : t("search.loading")}</p>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {!places && !error && <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>}
        {places && places.length === 0 && <Notice>{filtersEmpty ? t("search.emptyDb") : t("search.empty")}</Notice>}
        <ul className="space-y-3">
          {places?.map((p) => <li key={p.id} className="animate-fade-up"><PlaceCard p={p} active={active === p.id} onHover={setActive} categoryName={catName[p.category_slug]} /></li>)}
        </ul>
      </div>
      <div className="order-1 h-[46vh] overflow-hidden rounded-lg border border-line lg:sticky lg:top-24 lg:order-2 lg:h-[calc(100dvh-8rem)]">
        <QualityMap places={places ?? []} activeId={active} onSelect={(id) => { window.location.href = `/place/${id}`; }} me={me} className="h-full w-full" />
      </div>
    </section>
  </div>;
}
