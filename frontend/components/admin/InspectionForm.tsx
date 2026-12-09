"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CircleCheck, CircleSlash } from "lucide-react";
import { ConfidenceMeter, ScoreBadge, TierBadge } from "@/components/quality";
import { Button, Card, Input, Label, Notice, Skeleton, Textarea } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { AssessmentResult, Checklist, ChecklistItem, InspectionAnswer, PlaceSummary, VisitType } from "@/lib/types";
import { cn } from "@/lib/utils";

const today = () => new Date().toISOString().slice(0, 10);
/** Explicit "not observed" is a real answer (null); `undefined` means the assessor hasn't touched the item yet. */
type Answers = Record<string, InspectionAnswer | undefined>;

const seg = "pressable grid min-h-12 place-items-center rounded-md border text-base font-semibold focus-visible:z-10";
const segOn = "border-ink bg-ink text-paper";
const segOff = "border-line-strong bg-surface text-ink hover:bg-paper-2";

/** Mobile-first on-site checklist: big touch targets, every item skippable, sticky progress + submit bar. */
export function InspectionForm({ place, listKey, listTitle, onBack }: { place: PlaceSummary; listKey: string; listTitle: string;
  onBack: (changed: boolean) => void }) {
  const { t, pick } = useI18n();
  const [checklist, setChecklist] = useState<Checklist | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [visitedAt, setVisitedAt] = useState(today());
  const [visitType, setVisitType] = useState<VisitType>("mystery");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssessmentResult | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    setLoadErr(false);
    api.checklist(listKey, ctl.signal).then(setChecklist).catch((e) => { if (!(e instanceof DOMException)) setLoadErr(true); });
    return () => ctl.abort();
  }, [listKey, nonce]);

  const items = useMemo(() => checklist?.sections.flatMap((s) => s.items) ?? [], [checklist]);
  const done = items.filter((i) => answers[i.id] !== undefined).length;
  const total = items.length;
  const set = (id: string, v: InspectionAnswer) => setAnswers((a) => ({ ...a, [id]: v }));

  const submit = async () => {
    setError(null); setBusy(true);
    const payload: Record<string, InspectionAnswer> = Object.fromEntries(items.map((i) => [i.id, answers[i.id] ?? null]));
    try {
      const r = await api.admin.createInspection(place.id, { list_key: listKey, visited_at: visitedAt, visit_type: visitType,
        answers: payload, notes: notes.trim() || undefined });
      setResult(r.assessment);
      window.scrollTo({ top: 0 });
    } catch (e) { setError(e instanceof ApiError && e.detail ? e.detail : t("common.error")); }
    finally { setBusy(false); }
  };

  const header = <div className="flex items-start gap-3">
    <button type="button" onClick={() => onBack(!!result)} aria-label={t("insp.back")}
      className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-md border border-line-strong bg-surface hover:bg-paper-2">
      <ArrowLeft className="h-5 w-5" aria-hidden /></button>
    <div className="min-w-0">
      <p className="eyebrow">{t("insp.title")} · {listTitle}</p>
      <h2 className="mt-1 font-serif text-2xl font-semibold leading-tight">{place.name}</h2>
      {checklist && <p className="mt-0.5 text-xs text-ink-muted">{pick(checklist.title_i18n)} · v{checklist.version}</p>}
    </div>
  </div>;

  if (result) return <div className="mx-auto max-w-2xl space-y-6">
    {header}
    <Card className="p-5 md:p-6" aria-live="polite">
      <h3 className="eyebrow">{t("insp.result")}</h3>
      <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center">
        <ScoreBadge score={result.score} tier={result.tier} size="lg" />
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3"><TierBadge tier={result.tier} /><ConfidenceMeter level={result.confidence} /></div>
          {result.score === null && <p className="text-sm text-ink-soft">{t("insp.noScore")}</p>}
          <p className={cn("inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold",
            result.recommendable ? "bg-tier-premium-soft text-tier-premium" : "bg-paper-2 text-ink-soft")}>
            {result.recommendable ? <CircleCheck className="h-4 w-4" aria-hidden /> : <CircleSlash className="h-4 w-4" aria-hidden />}
            {result.recommendable ? t("insp.recommendable") : t("insp.notRecommendable")}</p>
        </div>
      </div>
      {result.reasons.length > 0 && <div className="mt-6 border-t border-line pt-4">
        <h4 className="eyebrow mb-2">{t("insp.reasons")}</h4>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">{result.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
    </Card>
    <Button className="h-12 w-full" onClick={() => onBack(true)}>{t("insp.another")}</Button>
  </div>;

  return <div className="mx-auto max-w-2xl">
    {header}
    {loadErr && <div className="mt-6"><Notice tone="error">{t("insp.checklistError")}</Notice>
      <Button variant="secondary" className="mt-3 h-12" onClick={() => setNonce((n) => n + 1)}>{t("common.retry")}</Button></div>}
    {!checklist && !loadErr && <div className="mt-6 space-y-4" aria-busy="true"><Skeleton className="h-32" /><Skeleton className="h-64" /></div>}

    {checklist && <form className="mt-6 space-y-6" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Card className="grid gap-5 p-5 sm:grid-cols-2">
        <div><Label htmlFor="iv-date">{t("insp.visitDate")}</Label>
          <Input id="iv-date" type="date" className="h-12 text-base" value={visitedAt} max={today()} required onChange={(e) => setVisitedAt(e.target.value)} /></div>
        <fieldset><legend className="mb-1.5 text-sm font-medium text-ink-2">{t("insp.visitType")}</legend>
          <div role="radiogroup" className="grid grid-cols-2 gap-2">
            {(["mystery", "announced"] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={visitType === v}
              onClick={() => setVisitType(v)} className={cn(seg, "text-sm", visitType === v ? segOn : segOff)}>{t(`insp.${v}`)}</button>)}
          </div></fieldset>
      </Card>

      {checklist.sections.map((s, si) => <fieldset key={si} className="rounded-lg border border-line bg-surface p-5">
        <legend className="sr-only">{pick(s.title_i18n)}</legend>
        <h3 aria-hidden className="font-serif text-xl font-semibold">{pick(s.title_i18n)}</h3>
        <ol className="mt-4 divide-y divide-line">
          {s.items.map((it) => <li key={it.id} className="py-4 first:pt-0 last:pb-0">
            <ItemInput item={it} value={answers[it.id]} onChange={(v) => set(it.id, v)} />
          </li>)}
        </ol>
      </fieldset>)}

      <Card className="p-5">
        <Label htmlFor="iv-notes">{t("insp.notes")}</Label>
        <Textarea id="iv-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} className="text-base" />
        <p className="mt-1 text-xs text-ink-muted">{t("insp.notesHint")}</p>
      </Card>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="sticky bottom-0 z-20 -mx-5 border-t border-line bg-paper/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:mx-0 md:rounded-t-lg md:border-x">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="tabular font-medium" aria-live="polite">{t("insp.progress", { done, total })}</span>
          {total - done > 0 && <span className="hidden text-xs text-ink-muted sm:inline">{t("insp.unanswered", { n: total - done })}</span>}
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-paper-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={t("insp.progress", { done, total })}>
          <div className="h-1.5 rounded-full bg-ink transition-[width] duration-200 ease-out" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
        {total - done > 0 && <p className="mt-2 text-xs text-ink-muted sm:hidden">{t("insp.unanswered", { n: total - done })}</p>}
        <Button type="submit" className="mt-3 h-12 w-full text-base" disabled={busy || total === 0}>{busy ? t("insp.saving") : t("insp.submit")}</Button>
      </div>
    </form>}
  </div>;
}

function ItemInput({ item, value, onChange }: { item: ChecklistItem; value: InspectionAnswer | undefined; onChange: (v: InspectionAnswer) => void }) {
  const { t, pick } = useI18n();
  const labelId = `it-${item.id}`;
  const skipped = value === null;
  return <div>
    <p id={labelId} className="text-[0.95rem] font-medium leading-snug">{pick(item.text_i18n)}</p>
    <div role="radiogroup" aria-labelledby={labelId} className="mt-3 space-y-2">
      {item.kind === "scale" ? <>
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n}/5`}
            onClick={() => onChange(n)} className={cn(seg, "tabular", value === n ? segOn : segOff)}>{n}</button>)}
        </div>
        <div className="flex justify-between px-0.5 text-[11px] text-ink-muted" aria-hidden><span>{t("insp.scaleLow")}</span><span>{t("insp.scaleHigh")}</span></div>
      </> : <div className="grid grid-cols-2 gap-2">
        {([true, false] as const).map((b) => <button key={String(b)} type="button" role="radio" aria-checked={value === b}
          onClick={() => onChange(b)} className={cn(seg, value === b ? segOn : segOff)}>{b ? t("common.yes") : t("common.no")}</button>)}
      </div>}
      <button type="button" role="radio" aria-checked={skipped} onClick={() => onChange(null)}
        className={cn("pressable min-h-11 w-full rounded-md border border-dashed px-3 text-sm font-medium",
          skipped ? "border-ink bg-paper-2 text-ink" : "border-line-strong text-ink-soft hover:bg-paper-2")}>{t("insp.skip")}</button>
    </div>
  </div>;
}
