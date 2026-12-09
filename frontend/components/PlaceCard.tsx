"use client";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { ConfidenceMeter, ScoreBadge, StatusBadge, TierBadge } from "@/components/quality";
import { useI18n } from "@/lib/i18n/context";
import type { PlaceSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { kindOf } from "@/lib/map/icons";

export function PlaceCard({ p, active, onHover, categoryName }: { p: PlaceSummary; active?: boolean;
  onHover?: (id: string | null) => void; categoryName?: string }) {
  const { t, locale } = useI18n();
  const kind = kindOf(p);
  return <Link href={`/place/${p.id}`} onMouseEnter={() => onHover?.(p.id)} onMouseLeave={() => onHover?.(null)}
    onFocus={() => onHover?.(p.id)}
    className={cn("pressable flex gap-4 rounded-lg border bg-surface p-4 hover:border-line-strong hover:shadow-card",
      active ? "border-ink/40 shadow-card" : "border-line")}>
    <ScoreBadge score={p.pqi_score} tier={p.pqi_tier} />
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="truncate font-serif text-lg font-semibold leading-tight">{p.name}</h3>
      </div>
      <p className="eyebrow mt-1 flex items-center gap-1.5">
        <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: kind.color }} />
        {kind.label[locale]}{categoryName && kind.key === "other" ? ` · ${categoryName}` : ""}</p>
      <p className="mt-1 flex items-center gap-1 truncate text-sm text-ink-soft"><MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" />
        {[p.street_address, p.city].filter(Boolean).join(", ")}
        {p.distance_m != null && <span className="tabular"> · {(p.distance_m / 1000).toFixed(1)} km</span>}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <TierBadge tier={p.pqi_tier} />
        <ConfidenceMeter level={p.confidence} compact />
        <StatusBadge status={p.identity_verified ? "independently_verified" : p.info_status} />
      </div>
      {p.pqi_score === null && <p className="sr-only">{t("note.insufficient_evidence")}</p>}
    </div>
  </Link>;
}
