"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { ExternalLink, Globe, Navigation, Phone, Plus, Check, Star } from "lucide-react";
import { ConfidenceMeter, ScoreBadge, StatusBadge, TierBadge, TIER_STYLE } from "@/components/quality";
import { Button, Card, Input, Label, Notice, Skeleton, Textarea } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCompare } from "@/lib/compare";
import { useI18n } from "@/lib/i18n/context";
import type { MsgKey } from "@/lib/i18n/dict";
import type { Category, PassportItem, PlaceDetail, Review, ScoreHistoryEntry } from "@/lib/types";
import { DIMENSIONS } from "@/lib/types";
import { cn } from "@/lib/utils";

const QualityMap = dynamic(() => import("@/components/map/QualityMap"), { ssr: false });

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return <section className={cn("rounded-lg border border-line bg-surface p-5 md:p-6", className)}>
    <h2 className="font-serif text-xl font-semibold">{title}</h2><div className="mt-4">{children}</div></section>;
}

function fmtDate(s: string | null | undefined, locale: string) {
  return s ? new Date(s).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—";
}

export default function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, pick, locale } = useI18n();
  const { user } = useAuth();
  const compare = useCompare();
  const [place, setPlace] = useState<PlaceDetail | null>(null);
  const [passport, setPassport] = useState<PassportItem[]>([]);
  const [history, setHistory] = useState<ScoreHistoryEntry[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [err, setErr] = useState<"notfound" | "error" | null>(null);

  const load = useCallback(() => {
    setErr(null);
    api.place(id).then(setPlace).catch((e) => setErr(e instanceof ApiError && e.status === 404 ? "notfound" : "error"));
    api.passport(id).then(setPassport).catch(() => setPassport([]));
    api.qualityHistory(id).then(setHistory).catch(() => setHistory([]));
    api.reviews(id).then(setReviews).catch(() => setReviews([]));
    api.categories().then(setCats).catch(() => setCats([]));
  }, [id]);
  useEffect(load, [load]);

  if (err) return <div className="container py-16"><Notice tone={err === "notfound" ? "info" : "error"}>
    {err === "notfound" ? t("place.notFound") : t("common.error")}</Notice>
    {err === "error" && <Button className="mt-4" variant="secondary" onClick={load}>{t("common.retry")}</Button>}</div>;
  if (!place) return <div className="container space-y-4 py-12"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-56" /><Skeleton className="h-72" /></div>;

  const q = place.quality;
  const cat = cats.find((c) => c.slug === place.category_slug);
  const tier = q?.pqi?.tier ?? "insufficient_evidence";
  const hasGeo = place.lat != null && place.lng != null;

  return <div className="container py-10">
    <nav aria-label="breadcrumb" className="text-sm text-ink-muted"><Link href="/" className="hover:text-ink">{t("nav.explore")}</Link> / {cat ? pick(cat.name_i18n) : ""}</nav>

    <header className="mt-4 flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
      <div>
        <h1 className="font-serif text-4xl font-semibold tracking-tight md:text-5xl">{place.name}</h1>
        <p className="mt-2 text-ink-soft">{[place.street_address, place.postal_code, place.city].filter(Boolean).join(", ")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusBadge status={place.identity_verified ? "independently_verified" : "unverified"} />
          <span className="text-xs text-ink-muted">{place.identity_verified ? t("place.identityVerified") : t("place.identityNotVerified")}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {place.phone && <a href={`tel:${place.phone.replace(/\s/g, "")}`} className="pressable inline-flex h-11 items-center gap-2 rounded-md border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-paper-2"><Phone className="h-4 w-4" aria-hidden />{t("place.call")}</a>}
        {place.website && <a href={place.website} target="_blank" rel="noreferrer noopener" className="pressable inline-flex h-11 items-center gap-2 rounded-md border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-paper-2"><Globe className="h-4 w-4" aria-hidden />{t("place.website")}</a>}
        {hasGeo && <a href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`} target="_blank" rel="noreferrer noopener" className="pressable inline-flex h-11 items-center gap-2 rounded-md bg-ink px-4 text-sm font-medium text-paper hover:bg-ink-2"><Navigation className="h-4 w-4" aria-hidden />{t("place.navigate")}</a>}
        <Button variant="secondary" onClick={() => compare.toggle(place.id)} aria-pressed={compare.has(place.id)}>
          {compare.has(place.id) ? <><Check className="h-4 w-4" aria-hidden />{t("place.inCompare")}</> : <><Plus className="h-4 w-4" aria-hidden />{t("place.addCompare")}</>}</Button>
      </div>
    </header>

    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <Section title={t("place.quality")}>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <ScoreBadge score={q?.pqi?.score ?? null} tier={tier} size="lg" />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3"><TierBadge tier={tier} />
                <ConfidenceMeter level={q?.confidence?.level ?? "insufficient"} /></div>
              <p className="max-w-md text-sm text-ink-soft">{t(`note.${q?.note ?? "not_assessed"}` as MsgKey)}</p>
              {q?.pqi && <p className="text-xs text-ink-muted">PQI v{q.pqi.methodology_version} · {fmtDate(q.pqi.calculated_at, locale)} · <Link className="underline" href="/methodology">{t("nav.methodology")}</Link></p>}
            </div>
          </div>
          {q?.pqi && <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div><h3 className="eyebrow mb-3">{t("place.dimensions")}</h3>
              <ul className="space-y-3">{DIMENSIONS.map((d) => { const v = q.pqi!.dimension_scores[d]; return <li key={d}>
                <div className="flex justify-between text-sm"><span>{t(`dim.${d}`)}</span><span className="tabular text-ink-soft">{v == null ? t("dim.noEvidence") : Math.round(v)}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-paper-2"><div className="h-1.5 rounded-full" style={{ width: `${v ?? 0}%`, background: TIER_STYLE[tier].hex }} /></div>
              </li>; })}</ul></div>
            {q.confidence && <div><h3 className="eyebrow mb-3">{t("place.confidenceFactors")}</h3>
              <ul className="space-y-3">{Object.entries(q.confidence.factors).map(([k, v]) => <li key={k}>
                <div className="flex justify-between text-sm"><span>{t(`factor.${k}` as MsgKey)}</span><span className="tabular text-ink-soft">{Math.round(v * 100)}%</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-paper-2"><div className="h-1.5 rounded-full bg-ink" style={{ width: `${v * 100}%` }} /></div>
              </li>)}</ul></div>}
          </div>}
        </Section>

        <Section title={t("place.passport")}>
          {passport.length === 0 ? <p className="text-sm text-ink-muted">{t("place.passportEmpty")}</p> :
            <ol className="relative space-y-5 border-l border-line pl-5">{passport.map((it, i) => <li key={i} className="relative">
              <span aria-hidden className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-ink" />
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{pick(it.title_i18n)}</span><StatusBadge status={it.status} /></div>
              <p className="mt-1 text-sm text-ink-soft">{t("place.source")}: {it.source_label} · {t("place.method")}: {it.verification_method} · {fmtDate(it.recorded_at, locale)}</p>
            </li>)}</ol>}
        </Section>

        <Section title={t("place.services")}>
          {place.services.length === 0 ? <p className="text-sm text-ink-muted">{t("place.servicesEmpty")}</p> :
            <ul className="divide-y divide-line">{place.services.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>{pick(s.name_i18n)}</span>
              <span className="flex flex-wrap items-center gap-2 text-sm">
                {s.prices.map((p, i) => <span key={i} className="tabular">{p.amount_min ?? ""}{p.amount_max && p.amount_max !== p.amount_min ? `–${p.amount_max}` : ""} {p.currency}{p.unit ? `/${p.unit}` : ""}</span>)}
                <StatusBadge status={s.is_confirmed ? "independently_verified" : s.info_status} /></span></li>)}</ul>}
        </Section>

        <Section title={t("place.reviews")}>
          {reviews.length === 0 ? <p className="text-sm text-ink-muted">{t("place.reviewsEmpty")}</p> :
            <ul className="space-y-5">{reviews.map((r) => <li key={r.id} className="border-b border-line pb-5 last:border-0">
              <div className="flex flex-wrap items-center gap-2 text-sm"><span className="flex" aria-label={`${r.rating}/5`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} aria-hidden className={cn("h-4 w-4", i <= r.rating ? "fill-ink text-ink" : "text-line-strong")} />)}</span>
                <span className="font-medium">{r.author_name ?? "—"}</span><span className="text-ink-muted">{fmtDate(r.created_at, locale)}</span>
                {r.is_verified_experience && <StatusBadge status="independently_verified" />}</div>
              <p className="mt-2 whitespace-pre-line">{r.body}</p>
              {r.business_response && <div className="mt-3 rounded-md bg-paper-2 p-3 text-sm"><p className="eyebrow mb-1">{t("place.businessResponse")}</p>{r.business_response}</div>}
            </li>)}</ul>}
          <ReviewForm placeId={place.id} loggedIn={!!user} />
        </Section>
      </div>

      <aside className="space-y-6">
        {hasGeo && <div className="h-64 overflow-hidden rounded-lg border border-line"><QualityMap places={[place]} single className="h-full w-full" /></div>}
        <Section title={t("place.contact")}>
          <dl className="space-y-3 text-sm">
            <Row k={t("place.source")} v={place.source ? <a className="inline-flex items-center gap-1 underline" href={place.source.url ?? "#"} target="_blank" rel="noreferrer noopener">{place.source.name}<ExternalLink className="h-3 w-3" aria-hidden /></a> : "—"} />
            <Row k={t("place.collected")} v={fmtDate(place.collected_at, locale)} />
            <Row k={t("place.lastVerified")} v={fmtDate(place.last_verified_at, locale)} />
            <Row k="Status" v={<StatusBadge status={place.info_status} />} />
            {place.phone && <Row k={t("place.call")} v={place.phone} />}
          </dl>
        </Section>
        <Section title={t("place.verifications")}>
          {place.verifications.length === 0 ? <p className="text-sm text-ink-muted">{t("place.verificationsEmpty")}</p> :
            <ul className="space-y-3 text-sm">{place.verifications.map((v, i) => <li key={i} className="flex items-start justify-between gap-3">
              <div><p className="font-medium">{v.subject}</p><p className="text-ink-muted">{v.method}</p></div>
              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", v.status === "verified" ? "bg-tier-premium-soft text-tier-premium" : "bg-paper-2 text-ink-soft")}>{v.status}</span></li>)}</ul>}
        </Section>
        <Section title={t("place.history")}>
          {history.length === 0 ? <p className="text-sm text-ink-muted">{t("place.historyEmpty")}</p> :
            <ul className="space-y-3 text-sm">{history.map((h, i) => <li key={i} className="flex items-center justify-between gap-3">
              <span className="text-ink-muted">{fmtDate(h.changed_at, locale)}</span>
              <span className="tabular">{h.previous_score ?? "—"} → <strong>{h.new_score ?? "—"}</strong></span><TierBadge tier={h.new_tier} /></li>)}</ul>}
        </Section>
        <ClaimBox placeId={place.id} loggedIn={!!user} />
      </aside>
    </div>
  </div>;
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-4"><dt className="text-ink-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
}

function ReviewForm({ placeId, loggedIn }: { placeId: string; loggedIn: boolean }) {
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  if (!loggedIn) return <p className="mt-6 text-sm"><Link className="font-medium underline" href={`/login?next=/place/${placeId}`}>{t("review.loginFirst")}</Link></p>;
  if (state === "done") return <Notice tone="success" className="mt-6">{t("review.thanks")}</Notice>;
  return <form className="mt-6 space-y-4 border-t border-line pt-6" onSubmit={async (e) => {
    e.preventDefault(); setError(null);
    if (rating < 1 || body.trim().length < 20) { setError(t("review.bodyHint")); return; }
    setState("busy");
    try { await api.submitReview(placeId, { rating, body: body.trim(), experience_date: date || undefined }); setState("done"); }
    catch (err) { setError(err instanceof ApiError && err.detail ? err.detail : t("common.error")); setState("idle"); }
  }}>
    <h3 className="font-medium">{t("review.write")}</h3>
    <fieldset><legend className="mb-1.5 text-sm font-medium">{t("review.rating")}</legend>
      <div className="flex gap-1">{[1, 2, 3, 4, 5].map((i) => <button type="button" key={i} onClick={() => setRating(i)} aria-label={`${i}/5`} aria-pressed={rating === i}
        className="pressable grid h-10 w-10 place-items-center rounded-md hover:bg-paper-2"><Star className={cn("h-6 w-6", i <= rating ? "fill-accent text-accent" : "text-line-strong")} aria-hidden /></button>)}</div></fieldset>
    <div><Label htmlFor="rb">{t("review.body")}</Label><Textarea id="rb" value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} required />
      <p className="mt-1 text-xs text-ink-muted">{t("review.bodyHint")}</p></div>
    <div className="max-w-xs"><Label htmlFor="rd">{t("review.date")}</Label><Input id="rd" type="date" value={date} onChange={(e) => setDate(e.target.value)} max={new Date().toISOString().slice(0, 10)} /></div>
    {error && <Notice tone="error">{error}</Notice>}
    <Button type="submit" disabled={state === "busy"}>{t("review.submit")}</Button>
  </form>;
}

function ClaimBox({ placeId, loggedIn }: { placeId: string; loggedIn: boolean }) {
  const { t } = useI18n();
  const [role, setRole] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return <Card className="p-5">
    <h2 className="font-serif text-lg font-semibold">{t("claim.title")}</h2>
    {!loggedIn ? <p className="mt-2 text-sm"><Link className="underline" href={`/login?next=/place/${placeId}`}>{t("nav.login")}</Link></p>
      : done ? <Notice tone="success" className="mt-3">{t("claim.done")}</Notice>
      : <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); setError(null);
          try { await api.claimPlace(placeId, { role_title: role }); setDone(true); }
          catch (err) { setError(err instanceof ApiError && err.detail ? err.detail : t("common.error")); } }}>
          <label className="sr-only" htmlFor="cr">{t("claim.role")}</label>
          <Input id="cr" placeholder={t("claim.role")} value={role} onChange={(e) => setRole(e.target.value)} minLength={2} required />
          <Button type="submit" variant="secondary">{t("claim.submit")}</Button></form>}
    {error && <Notice tone="error" className="mt-3">{error}</Notice>}
  </Card>;
}
