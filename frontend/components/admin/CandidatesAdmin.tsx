"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck, ExternalLink, History, Plus, QrCode, Trash2 } from "lucide-react";
import { useLists } from "@/components/best/BestLists";
import { InspectionForm } from "@/components/admin/InspectionForm";
import { QrPanel } from "@/components/admin/QrPanel";
import { ScoreBadge, TierBadge } from "@/components/quality";
import { Button, Card, Input, Label, Notice, Select, Skeleton, Textarea } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { AdminPlaceSummary, CandidateOut, CandidateSignal, Inspection } from "@/lib/types";
import { LIST_KEYS } from "@/lib/types";
import { cn } from "@/lib/utils";

const isHttp = (u: string) => /^https?:\/\//i.test(u);

export function CandidatesAdmin() {
  const { t, pick, locale } = useI18n();
  const { lists } = useLists();
  const options = lists?.map((l) => ({ key: l.key, title: pick(l.title_i18n) || l.key }))
    ?? LIST_KEYS.map((k) => ({ key: k, title: k }));
  const [listKey, setListKey] = useState<string>(LIST_KEYS[0]);
  const [rows, setRows] = useState<CandidateOut[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [inspecting, setInspecting] = useState<CandidateOut | null>(null);
  const [panel, setPanel] = useState<{ id: string; kind: "qr" | "history" } | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const dt = (s: string | null) => (s ? new Date(s).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB") : "—");
  const listTitle = options.find((o) => o.key === listKey)?.title ?? listKey;

  useEffect(() => {
    const ctl = new AbortController();
    setRows(null); setError(null);
    api.admin.candidates(listKey, ctl.signal).then(setRows)
      .catch((e) => { if (!(e instanceof DOMException)) setError(e instanceof ApiError && e.detail ? e.detail : t("common.error")); });
    return () => ctl.abort();
  }, [listKey, nonce, t]);

  if (inspecting) return <InspectionForm place={inspecting.place} listKey={listKey} listTitle={listTitle}
    onBack={(changed) => { setInspecting(null); if (changed) reload(); }} />;

  const toggleStatus = async (c: CandidateOut) => {
    setBusy(c.entry_id); setError(null);
    try {
      const updated = await api.admin.setCandidateStatus(c.entry_id, c.status === "candidate" ? "withdrawn" : "candidate");
      setRows((r) => r?.map((x) => (x.entry_id === c.entry_id ? updated : x)) ?? r);
    } catch (e) { setError(e instanceof ApiError && e.detail ? e.detail : t("common.error")); }
    finally { setBusy(null); }
  };

  const actions = (c: CandidateOut) => <div className="flex flex-wrap gap-2">
    <Button size="sm" onClick={() => setInspecting(c)} disabled={c.status === "withdrawn"}><ClipboardCheck className="h-4 w-4" aria-hidden />{t("cand.newInspection")}</Button>
    <Button size="sm" variant="secondary" aria-expanded={panel?.id === c.entry_id && panel.kind === "qr"}
      onClick={() => setPanel(panel?.id === c.entry_id && panel.kind === "qr" ? null : { id: c.entry_id, kind: "qr" })}><QrCode className="h-4 w-4" aria-hidden />{t("cand.qr")}</Button>
    <Button size="sm" variant="ghost" aria-expanded={panel?.id === c.entry_id && panel.kind === "history"}
      onClick={() => setPanel(panel?.id === c.entry_id && panel.kind === "history" ? null : { id: c.entry_id, kind: "history" })}><History className="h-4 w-4" aria-hidden />{t("cand.history")}</Button>
    <Button size="sm" variant={c.status === "candidate" ? "danger" : "secondary"} disabled={busy === c.entry_id} onClick={() => toggleStatus(c)}>
      {c.status === "candidate" ? t("cand.withdraw") : t("cand.restore")}</Button>
  </div>;

  const panelFor = (c: CandidateOut) => panel?.id !== c.entry_id ? null
    : panel.kind === "qr" ? <QrPanel place={c.place} onClose={() => setPanel(null)} />
    : <InspectionHistory placeId={c.place.id} listKey={listKey} />;

  const signals = (c: CandidateOut) => c.signals.length === 0 ? <span className="text-ink-muted">—</span>
    : <ul className="space-y-1">{c.signals.map((s, i) => <li key={i}>{isHttp(s.url)
      ? <a href={s.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-accent">{s.label}<ExternalLink className="h-3 w-3" aria-hidden /></a>
      : <span>{s.label}</span>}</li>)}</ul>;

  const statusPill = (c: CandidateOut) => <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold",
    c.selected ? "bg-tier-premium-soft text-tier-premium" : "bg-paper-2 text-ink-soft")}>{c.selected ? t("common.yes") : t("common.no")}</span>;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-full sm:w-72"><Label htmlFor="cand-list">{t("cand.list")}</Label>
        <Select id="cand-list" value={listKey} onChange={(e) => { setListKey(e.target.value); setPanel(null); setAdding(false); }}>
          {options.map((o) => <option key={o.key} value={o.key}>{o.title}</option>)}</Select></div>
      <Button variant="secondary" onClick={() => setAdding(!adding)} aria-expanded={adding}><Plus className="h-4 w-4" aria-hidden />{t("cand.add")}</Button>
      <Link href={`/best/${encodeURIComponent(listKey)}`} className="text-sm font-medium underline underline-offset-4 sm:ml-auto">{t("best.viewList")}</Link>
    </div>
    <p className="text-xs text-ink-muted">{t("cand.publicNote")}</p>
    {adding && <AddCandidate listKey={listKey} onDone={(ok) => { setAdding(false); if (ok) reload(); }} />}
    {error && <Notice tone="error">{error}</Notice>}
    {!rows && !error && <Skeleton className="h-64" />}
    {rows && rows.length === 0 && <Notice>{t("cand.empty")}</Notice>}

    {rows && rows.length > 0 && <>
      {/* Phone: cards (used on-site) */}
      <ul className="space-y-3 md:hidden">{rows.map((c) => <li key={c.entry_id} className={cn(c.status === "withdrawn" && "opacity-70")}>
        <Card className="p-4">
          <div className="flex items-start gap-3">
            <ScoreBadge score={c.place.pqi_score} tier={c.place.pqi_tier} size="sm" />
            <div className="min-w-0 flex-1">
              <Link href={`/place/${c.place.id}`} className="font-medium hover:underline">{c.place.name}</Link>
              <p className="truncate text-sm text-ink-muted">{c.place.street_address ?? c.place.city}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs"><TierBadge tier={c.place.pqi_tier} />
                <span>{t("cand.selected")}: {statusPill(c)}</span>
                {c.status === "withdrawn" && <span className="font-semibold text-[#8B2E2E]">{t("cand.withdrawn")}</span>}</div>
            </div>
          </div>
          <p className="mt-3 text-sm">{c.nomination_reason}</p>
          <div className="mt-2 text-sm">{signals(c)}</div>
          <p className="mt-2 text-xs text-ink-muted tabular">{t("cand.inspections")}: {c.inspections_count} · {t("cand.lastInspection")}: {dt(c.last_inspection_at)}</p>
          <div className="mt-3">{actions(c)}</div>
          {panelFor(c) && <div className="mt-3">{panelFor(c)}</div>}
        </Card></li>)}</ul>

      {/* Desktop: table */}
      <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block"><table className="w-full min-w-[980px] text-sm">
        <thead className="bg-paper-2 text-left text-ink-soft"><tr>
          <th className="p-3">{t("cand.place")}</th><th className="p-3">{t("cand.reason")}</th><th className="p-3">{t("cand.signals")}</th>
          <th className="p-3">{t("cand.inspections")}</th><th className="p-3">{t("cand.selected")}</th><th className="p-3">{t("cand.actions")}</th></tr></thead>
        <tbody>{rows.map((c) => <CandidateRows key={c.entry_id} c={c} dt={dt} signals={signals(c)} statusPill={statusPill(c)} actions={actions(c)} panel={panelFor(c)} />)}</tbody>
      </table></div>
    </>}
  </div>;
}

function CandidateRows({ c, dt, signals, statusPill, actions, panel }: { c: CandidateOut; dt: (s: string | null) => string;
  signals: React.ReactNode; statusPill: React.ReactNode; actions: React.ReactNode; panel: React.ReactNode }) {
  const { t } = useI18n();
  return <>
    <tr className={cn("border-t border-line align-top", c.status === "withdrawn" && "bg-paper/60 text-ink-soft")}>
      <td className="p-3"><div className="flex items-start gap-2">
        <ScoreBadge score={c.place.pqi_score} tier={c.place.pqi_tier} size="sm" />
        <div><Link href={`/place/${c.place.id}`} className="font-medium hover:underline">{c.place.name}</Link>
          <p className="text-ink-muted">{c.place.street_address ?? c.place.city}</p>
          <div className="mt-1 flex items-center gap-2"><TierBadge tier={c.place.pqi_tier} />
            {c.status === "withdrawn" && <span className="text-xs font-semibold text-[#8B2E2E]">{t("cand.withdrawn")}</span>}</div></div></div></td>
      <td className="max-w-xs p-3">{c.nomination_reason}<p className="mt-1 text-xs text-ink-muted">{dt(c.added_at)}</p></td>
      <td className="p-3">{signals}</td>
      <td className="p-3 tabular"><span className="font-semibold">{c.inspections_count}</span><p className="text-xs text-ink-muted">{t("cand.lastInspection")}: {dt(c.last_inspection_at)}</p></td>
      <td className="p-3">{statusPill}</td>
      <td className="p-3">{actions}</td>
    </tr>
    {panel && <tr><td colSpan={6} className="px-3 pb-3">{panel}</td></tr>}
  </>;
}

function InspectionHistory({ placeId, listKey }: { placeId: string; listKey: string }) {
  const { t, locale } = useI18n();
  const [rows, setRows] = useState<Inspection[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    api.admin.inspections(placeId, ctl.signal).then(setRows).catch((e) => { if (!(e instanceof DOMException)) setError(true); });
    return () => ctl.abort();
  }, [placeId]);
  if (error) return <Notice tone="error">{t("common.error")}</Notice>;
  if (!rows) return <Skeleton className="h-20" />;
  const mine = rows.filter((r) => r.list_key === listKey);
  if (mine.length === 0) return <Notice>{t("cand.historyEmpty")}</Notice>;
  return <Card className="divide-y divide-line">{mine.map((r) => {
    const vals = Object.values(r.answers);
    const observed = vals.filter((v) => v !== null).length;
    return <div key={r.id} className="p-4 text-sm">
      <p className="font-medium">{new Date(r.visited_at).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB")} · {t(`insp.${r.visit_type}`)}</p>
      <p className="text-ink-muted tabular">{r.assessor_email ?? "—"} · {observed}/{vals.length}</p>
      {r.notes && <p className="mt-1 whitespace-pre-line text-ink-2">{r.notes}</p>}
    </div>; })}</Card>;
}

function AddCandidate({ listKey, onDone }: { listKey: string; onDone: (ok: boolean) => void }) {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<AdminPlaceSummary[] | null>(null);
  const [placeId, setPlaceId] = useState("");
  const [reason, setReason] = useState("");
  const [signals, setSignals] = useState<CandidateSignal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async () => {
    setError(null);
    try { setResults(await api.admin.places({ q: q || undefined, limit: 50 })); }
    catch (e) { setError(e instanceof ApiError && e.detail ? e.detail : t("common.error")); }
  };
  const setSignal = (i: number, k: keyof CandidateSignal, v: string) => setSignals((s) => s.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  return <Card className="p-5"><form className="space-y-4" onSubmit={async (e) => {
    e.preventDefault(); setError(null);
    if (!placeId) { setError(t("cand.pickPlace")); return; }
    setBusy(true);
    try {
      const clean = signals.filter((s) => s.label.trim() && s.url.trim()).map((s) => ({ label: s.label.trim(), url: s.url.trim() }));
      await api.admin.addCandidate(listKey, { place_id: placeId, nomination_reason: reason.trim(), signals: clean.length ? clean : undefined });
      onDone(true);
    } catch (err) { setError(err instanceof ApiError && err.detail ? err.detail : t("common.error")); }
    finally { setBusy(false); }
  }}>
    <div><Label htmlFor="ac-q">{t("cand.place")}</Label>
      <div className="flex gap-2"><Input id="ac-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("cand.searchPlace")}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} />
        <Button type="button" variant="secondary" onClick={() => void search()}>{t("search.button")}</Button></div>
      {results && <Select className="mt-2" aria-label={t("cand.pickPlace")} value={placeId} onChange={(e) => setPlaceId(e.target.value)} required>
        <option value="">{results.length ? t("cand.pickPlace") : t("search.empty")}</option>
        {results.map((p) => <option key={p.id} value={p.id}>{p.name}{p.street_address ? ` — ${p.street_address}` : ""}</option>)}</Select>}
    </div>
    <div><Label htmlFor="ac-r">{t("cand.reason")}</Label>
      <Textarea id="ac-r" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} maxLength={2000} /></div>
    <fieldset className="space-y-2"><legend className="mb-1.5 text-sm font-medium text-ink-2">{t("cand.signals")}</legend>
      {signals.map((s, i) => <div key={i} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
        <Input aria-label={t("cand.signalLabel")} placeholder={t("cand.signalLabel")} value={s.label} onChange={(e) => setSignal(i, "label", e.target.value)} />
        <Input aria-label={t("cand.signalUrl")} placeholder="https://" type="url" value={s.url} onChange={(e) => setSignal(i, "url", e.target.value)} />
        <Button type="button" variant="ghost" aria-label={t("compare.remove")} onClick={() => setSignals((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden /></Button>
      </div>)}
      <Button type="button" size="sm" variant="secondary" onClick={() => setSignals((x) => [...x, { label: "", url: "" }])}><Plus className="h-4 w-4" aria-hidden />{t("cand.addSignal")}</Button>
    </fieldset>
    {error && <Notice tone="error">{error}</Notice>}
    <div className="flex gap-2"><Button type="submit" disabled={busy}>{t("cand.addSubmit")}</Button>
      <Button type="button" variant="ghost" onClick={() => onDone(false)}>{t("common.cancel")}</Button></div>
  </form></Card>;
}
