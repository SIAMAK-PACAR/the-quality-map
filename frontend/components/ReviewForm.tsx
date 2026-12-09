"use client";
import Link from "next/link";
import { useState } from "react";
import { Star } from "lucide-react";
import { Button, Input, Label, Notice, Textarea } from "@/components/ui/primitives";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { ReviewIn } from "@/lib/types";
import { cn } from "@/lib/utils";

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Review form shared by place profiles (POST /places/{id}/reviews) and the in-store QR flow (POST /feedback/{token}).
 * `submit` performs the request; `large` gives bigger touch targets for the mobile QR page.
 */
export function ReviewForm({ submit, loggedIn, loginHref, large, defaultDate, onDone, className }: {
  submit: (body: ReviewIn) => Promise<unknown>; loggedIn: boolean; loginHref: string; large?: boolean;
  defaultDate?: "today"; onDone?: () => void; className?: string;
}) {
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [date, setDate] = useState(defaultDate === "today" ? today() : "");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  if (!loggedIn) return <p className={cn("mt-6 text-sm", className)}><Link className="font-medium underline" href={loginHref}>{t("review.loginFirst")}</Link></p>;
  if (state === "done") return <Notice tone="success" className={cn("mt-6", className)}>{t("review.thanks")}</Notice>;
  return <form className={cn("mt-6 space-y-4 border-t border-line pt-6", className)} onSubmit={async (e) => {
    e.preventDefault(); setError(null);
    if (rating < 1 || body.trim().length < 20) { setError(t("review.bodyHint")); return; }
    setState("busy");
    try {
      await submit({ rating, body: body.trim(), experience_date: date || undefined });
      if (onDone) onDone(); else setState("done");
    } catch (err) { setError(err instanceof ApiError && err.detail ? err.detail : t("common.error")); setState("idle"); }
  }}>
    {!large && <h3 className="font-medium">{t("review.write")}</h3>}
    <fieldset><legend className="mb-1.5 text-sm font-medium">{t("review.rating")}</legend>
      <div className="flex gap-1">{[1, 2, 3, 4, 5].map((i) => <button type="button" key={i} onClick={() => setRating(i)} aria-label={`${i}/5`} aria-pressed={rating === i}
        className={cn("pressable grid place-items-center rounded-md hover:bg-paper-2", large ? "h-14 w-14" : "h-10 w-10")}>
        <Star className={cn(large ? "h-8 w-8" : "h-6 w-6", i <= rating ? "fill-accent text-accent" : "text-line-strong")} aria-hidden /></button>)}</div></fieldset>
    <div><Label htmlFor="rb">{t("review.body")}</Label><Textarea id="rb" value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} required
      className={large ? "min-h-36 text-base" : undefined} />
      <p className="mt-1 text-xs text-ink-muted">{t("review.bodyHint")}</p></div>
    <div className="max-w-xs"><Label htmlFor="rd">{t("review.date")}</Label><Input id="rd" type="date" value={date} onChange={(e) => setDate(e.target.value)} max={today()} /></div>
    {error && <Notice tone="error">{error}</Notice>}
    <Button type="submit" disabled={state === "busy"} className={large ? "h-12 w-full text-base" : undefined}>{t("review.submit")}</Button>
  </form>;
}
