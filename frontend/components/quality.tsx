"use client";
import { BadgeCheck, CircleDashed, ShieldQuestion } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import type { ConfidenceLevel, InfoStatus, Tier } from "@/lib/types";
import { DIMENSIONS } from "@/lib/types";
import { cn } from "@/lib/utils";

export const TIER_STYLE: Record<Tier, { fg: string; bg: string; hex: string }> = {
  elite: { fg: "text-tier-elite", bg: "bg-tier-elite-soft", hex: "#8A6A12" },
  premium: { fg: "text-tier-premium", bg: "bg-tier-premium-soft", hex: "#0B6E4F" },
  approved: { fg: "text-tier-approved", bg: "bg-tier-approved-soft", hex: "#1E4FB8" },
  not_eligible: { fg: "text-tier-neutral", bg: "bg-tier-neutral-soft", hex: "#4A5568" },
  insufficient_evidence: { fg: "text-tier-none", bg: "bg-tier-none-soft", hex: "#8A8F98" },
};

export function TierBadge({ tier, className }: { tier: Tier; className?: string }) {
  const { t } = useI18n();
  const s = TIER_STYLE[tier];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", s.fg, s.bg, className)}>
    {t(`tier.${tier}`)}</span>;
}

const CONF_BARS: Record<ConfidenceLevel, number> = { high: 4, medium: 3, low: 2, insufficient: 1 };
export function ConfidenceMeter({ level, compact }: { level: ConfidenceLevel; compact?: boolean }) {
  const { t } = useI18n();
  const n = CONF_BARS[level];
  return <span className="inline-flex items-center gap-2 text-xs text-ink-soft" title={`${t("conf.label")}: ${t(`conf.${level}`)}`}>
    <span aria-hidden className="flex items-end gap-0.5">
      {[1, 2, 3, 4].map((i) => <span key={i} className={cn("w-1 rounded-sm", i <= n ? "bg-ink" : "bg-line-strong")}
        style={{ height: 4 + i * 3 }} />)}
    </span>
    <span>{compact ? t(`conf.${level}`) : `${t("conf.label")}: ${t(`conf.${level}`)}`}</span>
  </span>;
}

export function ScoreBadge({ score, tier, size = "md" }: { score: number | null; tier: Tier; size?: "sm" | "md" | "lg" }) {
  const { t } = useI18n();
  const s = TIER_STYLE[tier];
  const dim = size === "lg" ? "h-28 w-28 text-4xl" : size === "md" ? "h-14 w-14 text-lg" : "h-10 w-10 text-sm";
  if (score === null)
    return <div className={cn("grid shrink-0 place-items-center rounded-full border-2 border-dashed border-line-strong text-center text-ink-muted", dim)}
      title={t("tier.insufficient_evidence")}><span className={size === "lg" ? "px-3 text-sm leading-tight" : "text-[10px] leading-tight"}>{size === "lg" ? t("pqi.noScore") : "—"}</span></div>;
  return <div className={cn("grid shrink-0 place-items-center rounded-full font-serif font-semibold tabular", dim, s.bg, s.fg)}
    style={{ boxShadow: `inset 0 0 0 2px ${s.hex}` }} aria-label={`PQI ${score}`}>{Math.round(score)}</div>;
}

const VERIFIED: InfoStatus[] = ["independently_verified", "officially_documented"];
export function StatusBadge({ status, className }: { status: InfoStatus; className?: string }) {
  const { t } = useI18n();
  const ok = VERIFIED.includes(status);
  const Icon = ok ? BadgeCheck : status === "unverified" || status === "outdated" ? ShieldQuestion : CircleDashed;
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
    ok ? "border-[#BFE3D2] bg-tier-premium-soft text-tier-premium" : "border-line bg-paper text-ink-soft", className)}>
    <Icon aria-hidden className="h-3 w-3" />{t(`status.${status}`)}</span>;
}

/** Five PQI dimension bars in the tier colour. A null dimension reads "no evidence yet" — never zero. */
export function DimensionBars({ scores, tier, className }: { scores: Record<string, number | null | undefined>; tier: Tier; className?: string }) {
  const { t } = useI18n();
  return <ul className={cn("space-y-2.5", className)}>{DIMENSIONS.map((d) => { const v = scores[d]; return <li key={d}>
    <div className="flex justify-between gap-3 text-sm"><span>{t(`dim.${d}`)}</span>
      <span className="tabular text-ink-soft">{v == null ? t("dim.noEvidence") : Math.round(v)}</span></div>
    <div className="mt-1 h-1.5 rounded-full bg-paper-2" role="presentation">
      {v != null && <div className="h-1.5 rounded-full" style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: TIER_STYLE[tier].hex }} />}</div>
  </li>; })}</ul>;
}
