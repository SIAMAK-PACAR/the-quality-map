import { createElement } from "react";
import type { PlaceKind } from "@/lib/map/icons";

const camel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** Renders a lucide (vanilla) IconNode from lib/map/icons.ts as React SVG, so list/kind icons match the map pins. */
export function KindIcon({ kind, size = 16, className, strokeWidth = 2 }: { kind: PlaceKind; size?: number;
  className?: string; strokeWidth?: number }) {
  return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
    {kind.icon.map(([tag, attrs], i) => createElement(tag, {
      key: i, ...Object.fromEntries(Object.entries(attrs ?? {}).map(([k, v]) => [camel(k), v])) }))}
  </svg>;
}

/** Kind icon on its kind colour — the same visual language as the map pins. */
export function KindTile({ kind, size = "md", className }: { kind: PlaceKind; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = size === "lg" ? "h-14 w-14 rounded-lg" : size === "md" ? "h-11 w-11 rounded-md" : "h-8 w-8 rounded-md";
  const icon = size === "lg" ? 26 : size === "md" ? 20 : 15;
  return <span aria-hidden className={`grid shrink-0 place-items-center text-white ${box} ${className ?? ""}`} style={{ background: kind.color }}>
    <KindIcon kind={kind} size={icon} strokeWidth={2.25} />
  </span>;
}
