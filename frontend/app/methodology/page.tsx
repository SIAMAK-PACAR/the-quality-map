"use client";
import { useEffect, useState } from "react";
import { TierBadge } from "@/components/quality";
import { Notice, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { MsgKey } from "@/lib/i18n/dict";
import type { Methodology, Tier } from "@/lib/types";

export default function MethodologyPage() {
  const { t } = useI18n();
  const [m, setM] = useState<Methodology | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { api.methodology().then(setM).catch(() => setErr(true)); }, []);
  return <div className="container max-w-3xl py-12">
    <h1 className="font-serif text-4xl font-semibold">{t("method.title")}</h1>
    <p className="mt-3 text-lg text-ink-soft">{t("method.lead")}</p>
    {err && <Notice tone="error" className="mt-6">{t("common.error")}</Notice>}
    {!m && !err && <Skeleton className="mt-8 h-64" />}
    {m && <>
      <h2 className="mt-10 font-serif text-2xl font-semibold">{t("method.weights")}</h2>
      <ul className="mt-4 space-y-3">{Object.entries(m.weights).map(([d, w]) => <li key={d}>
        <div className="flex justify-between"><span>{t(`dim.${d}` as MsgKey)}</span><span className="tabular font-semibold">{Math.round(w * 100)}%</span></div>
        <div className="mt-1 h-2 rounded-full bg-paper-2"><div className="h-2 rounded-full bg-ink" style={{ width: `${w * 100 / 0.3}%`, maxWidth: "100%" }} /></div></li>)}</ul>
      <h2 className="mt-10 font-serif text-2xl font-semibold">{t("method.tiers")}</h2>
      <ul className="mt-4 divide-y divide-line rounded-lg border border-line bg-surface">{Object.entries(m.tiers).map(([tier, range]) =>
        <li key={tier} className="flex items-center justify-between p-4"><TierBadge tier={tier as Tier} /><span className="tabular text-ink-soft">{range}</span></li>)}</ul>
      <p className="mt-3 text-sm text-ink-muted">v{m.version} · min. {m.min_evidence_items} · {Math.round(m.min_weight_coverage * 100)}%</p>
    </>}
    <h2 className="mt-10 font-serif text-2xl font-semibold">{t("method.rules")}</h2>
    <ul className="mt-4 list-disc space-y-2 pl-5 text-ink-2">{(["method.rule1", "method.rule2", "method.rule3", "method.rule4", "method.rule5"] as MsgKey[]).map((k) => <li key={k}>{t(k)}</li>)}</ul>
  </div>;
}
