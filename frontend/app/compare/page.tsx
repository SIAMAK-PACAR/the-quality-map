"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ConfidenceMeter, ScoreBadge, StatusBadge, TierBadge } from "@/components/quality";
import { Button, Notice, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useCompare } from "@/lib/compare";
import { useI18n } from "@/lib/i18n/context";
import type { PlaceDetail } from "@/lib/types";
import { DIMENSIONS } from "@/lib/types";

export default function ComparePage() {
  const { t } = useI18n();
  const c = useCompare();
  const [rows, setRows] = useState<PlaceDetail[] | null>(null);
  const [error, setError] = useState(false);
  const key = c.ids.join(",");
  useEffect(() => {
    if (c.ids.length < 2) { setRows([]); return; }
    setRows(null); setError(false);
    api.comparePlaces(c.ids).then(setRows).catch(() => setError(true));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="container py-12">
    <div className="flex items-end justify-between gap-4">
      <h1 className="font-serif text-4xl font-semibold">{t("compare.title")}</h1>
      {c.ids.length > 0 && <Button variant="ghost" onClick={c.clear}>{t("compare.clear")}</Button>}
    </div>
    {c.ids.length < 2 && <Notice className="mt-6">{t("compare.empty")} <Link href="/" className="underline">{t("nav.explore")}</Link></Notice>}
    {error && <Notice tone="error" className="mt-6">{t("common.error")}</Notice>}
    {c.ids.length >= 2 && !rows && !error && <Skeleton className="mt-6 h-96" />}
    {rows && rows.length >= 2 && <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead><tr><th className="w-48 p-4" />{rows.map((p) => <th key={p.id} scope="col" className="p-4 text-left align-top">
          <div className="flex items-start justify-between gap-2"><Link href={`/place/${p.id}`} className="font-serif text-lg font-semibold hover:underline">{p.name}</Link>
            <button onClick={() => c.remove(p.id)} aria-label={`${t("compare.remove")} ${p.name}`} className="rounded p-1 text-ink-muted hover:bg-paper-2"><X className="h-4 w-4" /></button></div>
          <p className="font-normal text-ink-muted">{p.street_address}</p></th>)}</tr></thead>
        <tbody className="[&_td]:border-t [&_td]:border-line [&_td]:p-4 [&_th]:border-t [&_th]:border-line [&_th]:p-4 [&_th]:text-left [&_th]:font-medium [&_th]:text-ink-soft">
          <tr><th scope="row">PQI</th>{rows.map((p) => <td key={p.id}><div className="flex items-center gap-3"><ScoreBadge score={p.pqi_score} tier={p.pqi_tier} size="sm" /><TierBadge tier={p.pqi_tier} /></div></td>)}</tr>
          <tr><th scope="row">{t("conf.label")}</th>{rows.map((p) => <td key={p.id}><ConfidenceMeter level={p.confidence} compact /></td>)}</tr>
          {DIMENSIONS.map((d) => <tr key={d}><th scope="row">{t(`dim.${d}`)}</th>{rows.map((p) => {
            const v = p.quality?.pqi?.dimension_scores[d]; return <td key={p.id} className="tabular">{v == null ? <span className="text-ink-muted">—</span> : Math.round(v)}</td>; })}</tr>)}
          <tr><th scope="row">{t("place.identityVerified")}</th>{rows.map((p) => <td key={p.id}><StatusBadge status={p.identity_verified ? "independently_verified" : "unverified"} /></td>)}</tr>
          <tr><th scope="row">{t("place.services")}</th>{rows.map((p) => <td key={p.id}>{p.services.filter((s) => s.is_confirmed).length} / {p.services.length} {t("place.confirmed").toLowerCase()}</td>)}</tr>
        </tbody>
      </table></div>}
  </div>;
}
