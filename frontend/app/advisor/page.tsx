"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { PlaceCard } from "@/components/PlaceCard";
import { Button, Notice, Skeleton, Textarea } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { AdvisorAnswer } from "@/lib/types";

type Turn = { q: string; a?: AdvisorAnswer; error?: "unavailable" | "error" };

export default function AdvisorPage() {
  const { t, locale } = useI18n();
  const [q, setQ] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const question = q.trim();
    if (question.length < 3 || busy) return;
    setBusy(true); setQ("");
    setTurns((x) => [...x, { q: question }]);
    try {
      const a = await api.askAdvisor({ question, locale });
      setTurns((x) => x.map((tn, i) => (i === x.length - 1 ? { ...tn, a } : tn)));
    } catch (err) {
      const kind = err instanceof ApiError && err.status === 503 ? "unavailable" : "error";
      setTurns((x) => x.map((tn, i) => (i === x.length - 1 ? { ...tn, error: kind } : tn)));
    } finally { setBusy(false); }
  }
  return <div className="container max-w-3xl py-12">
    <p className="eyebrow flex items-center gap-2"><Sparkles className="h-3.5 w-3.5" aria-hidden />Beta</p>
    <h1 className="mt-2 font-serif text-4xl font-semibold">{t("advisor.title")}</h1>
    <p className="mt-3 text-ink-soft">{t("advisor.lead")}</p>
    <div className="mt-8 space-y-6" aria-live="polite">
      {turns.map((tn, i) => <div key={i} className="space-y-3">
        <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-ink px-4 py-3 text-paper">{tn.q}</p>
        {!tn.a && !tn.error && <div className="space-y-2"><p className="text-sm text-ink-muted">{t("advisor.thinking")}</p><Skeleton className="h-20" /></div>}
        {tn.error && <Notice tone={tn.error === "unavailable" ? "info" : "error"}>{tn.error === "unavailable" ? t("advisor.unavailable") : t("common.error")}</Notice>}
        {tn.a && <div className="space-y-3"><div className="rounded-lg border border-line bg-surface p-4 whitespace-pre-line">{tn.a.answer}</div>
          {tn.a.places.map((p) => <PlaceCard key={p.id} p={p} />)}</div>}
      </div>)}
    </div>
    <form onSubmit={ask} className="mt-8 space-y-3">
      <label className="sr-only" htmlFor="aq">{t("advisor.placeholder")}</label>
      <Textarea id="aq" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("advisor.placeholder")} maxLength={1000}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement).requestSubmit(); } }} />
      <Button type="submit" disabled={busy || q.trim().length < 3}>{t("advisor.ask")}</Button>
    </form>
  </div>;
}
