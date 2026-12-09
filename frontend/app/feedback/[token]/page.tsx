"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { ArrowRight, CircleCheck, MapPin, ShieldCheck } from "lucide-react";
import { KindTile } from "@/components/KindIcon";
import { ReviewForm } from "@/components/ReviewForm";
import { Button, Notice, Skeleton } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n/context";
import { kindOf } from "@/lib/map/icons";
import type { PlaceSummary } from "@/lib/types";

export default function FeedbackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { t, locale } = useI18n();
  const { user, ready } = useAuth();
  const [place, setPlace] = useState<PlaceSummary | null>(null);
  const [err, setErr] = useState<"notfound" | "error" | null>(null);
  const [done, setDone] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setErr(null);
    api.feedbackTarget(token, ctl.signal).then((r) => setPlace(r.place))
      .catch((e) => { if (!(e instanceof DOMException)) setErr(e instanceof ApiError && e.status === 404 ? "notfound" : "error"); });
    return () => ctl.abort();
  }, [token, nonce]);

  const self = `/feedback/${encodeURIComponent(token)}`;

  if (err) return <div className="container max-w-lg py-10">
    <Notice tone={err === "notfound" ? "info" : "error"}>{err === "notfound" ? t("feedback.notFound") : t("search.error")}</Notice>
    {err === "error" && <Button variant="secondary" className="mt-4 h-12 w-full" onClick={() => setNonce((n) => n + 1)}>{t("common.retry")}</Button>}
  </div>;

  if (!place) return <div className="container max-w-lg space-y-4 py-10" aria-busy="true">
    <Skeleton className="h-24 rounded-lg" /><Skeleton className="h-8 w-3/4" /><Skeleton className="h-64 rounded-lg" /></div>;

  const kind = kindOf(place);

  return <div className="container max-w-lg py-8 md:py-12">
    <div className="flex items-center gap-4 rounded-lg border border-line bg-surface p-4 shadow-card">
      <KindTile kind={kind} />
      <div className="min-w-0">
        <p className="truncate font-serif text-lg font-semibold leading-tight">{place.name}</p>
        <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-ink-soft"><MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" />
          {[place.street_address, place.city].filter(Boolean).join(", ") || kind.label[locale]}</p>
      </div>
    </div>

    {done ? <section className="mt-8 animate-fade-up text-center" aria-live="polite">
      <CircleCheck aria-hidden className="mx-auto h-12 w-12 text-tier-premium" strokeWidth={1.75} />
      <h1 className="mt-4 font-serif text-3xl font-semibold">{t("feedback.thanksTitle")}</h1>
      <p className="mt-3 text-ink-soft">{t("feedback.thanksBody")}</p>
      <Link href={`/place/${place.id}`} className="pressable mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-5 font-medium hover:bg-paper-2">
        {t("feedback.viewPlace")}<ArrowRight aria-hidden className="h-4 w-4" /></Link>
    </section> : <>
      <p className="eyebrow mt-8">{t("feedback.eyebrow")}</p>
      <h1 className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-tight">{t("feedback.title", { name: place.name })}</h1>
      <p className="mt-3 text-ink-soft">{t("feedback.lead")}</p>

      {!ready ? <Skeleton className="mt-6 h-40 rounded-lg" />
        : !user ? <section className="mt-6 rounded-lg border border-line bg-surface p-5" aria-labelledby="fb-login">
          <h2 id="fb-login" className="font-serif text-xl font-semibold">{t("feedback.loginTitle")}</h2>
          <p className="mt-2 text-sm text-ink-soft">{t("feedback.loginBody")}</p>
          <div className="mt-5 grid gap-3">
            <Link href={`/login?next=${encodeURIComponent(self)}`} className="pressable inline-flex h-12 items-center justify-center rounded-md bg-ink px-5 font-medium text-paper hover:bg-ink-2">{t("auth.login")}</Link>
            <Link href={`/register?next=${encodeURIComponent(self)}`} className="pressable inline-flex h-12 items-center justify-center rounded-md border border-line-strong bg-surface px-5 font-medium hover:bg-paper-2">{t("auth.register")}</Link>
          </div>
        </section>
        : <ReviewForm large defaultDate="today" loggedIn loginHref={`/login?next=${encodeURIComponent(self)}`}
            submit={(b) => api.submitFeedback(token, b)} onDone={() => { setDone(true); window.scrollTo({ top: 0 }); }}
            className="border-0 pt-0" />}

      <p className="mt-8 flex items-start gap-2 text-sm text-ink-muted"><ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />{t("feedback.independent")}</p>
    </>}
  </div>;
}
