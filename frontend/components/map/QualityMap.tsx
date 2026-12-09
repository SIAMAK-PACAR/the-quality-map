"use client";
import * as maplibregl from "maplibre-gl";
import type { Map as MlMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import { TIER_STYLE } from "@/components/quality";
import { DEFAULT_CENTER, DEFAULT_ZOOM } from "@/lib/config";
import { OSM_STYLE } from "@/lib/map/provider";
import type { PlaceSummary } from "@/lib/types";

type Props = { places: PlaceSummary[]; activeId?: string | null; onSelect?: (id: string) => void;
  me?: { lat: number; lng: number } | null; className?: string; single?: boolean };

export default function QualityMap({ places, activeId, onSelect, me, className, single }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Map<string, { m: Marker; el: HTMLDivElement }>>(new Map());
  const meMarker = useRef<Marker | null>(null);

  useEffect(() => {
    if (!box.current || map.current) return;
    const first = single && places[0]?.lat != null ? { lat: places[0].lat!, lng: places[0].lng! } : DEFAULT_CENTER;
    const m = new maplibregl.Map({ container: box.current, style: OSM_STYLE, center: [first.lng, first.lat],
      zoom: single ? 15 : DEFAULT_ZOOM, attributionControl: { compact: true }, cooperativeGestures: single });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    const mk = markers.current;
    return () => { m.remove(); map.current = null; mk.clear(); };
  }, [single]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const keep = new Set<string>();
    for (const p of places) {
      if (p.lat == null || p.lng == null) continue;
      keep.add(p.id);
      if (markers.current.has(p.id)) continue;
      const el = document.createElement("div");
      el.className = "qm-marker";
      el.dataset.tier = p.pqi_tier;
      el.style.background = TIER_STYLE[p.pqi_tier].hex;
      el.textContent = p.pqi_score != null ? String(Math.round(p.pqi_score)) : "";
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", p.name);
      el.tabIndex = 0;
      el.addEventListener("click", () => onSelect?.(p.id));
      el.addEventListener("keydown", (e) => { if (e.key === "Enter") onSelect?.(p.id); });
      markers.current.set(p.id, { m: new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m), el });
    }
    for (const [id, { m: mk }] of markers.current) if (!keep.has(id)) { mk.remove(); markers.current.delete(id); }
    const pts = places.filter((p) => p.lat != null && p.lng != null);
    if (!single && pts.length > 1) {
      const b = new maplibregl.LngLatBounds();
      pts.forEach((p) => b.extend([p.lng!, p.lat!]));
      m.fitBounds(b, { padding: 60, maxZoom: 15, duration: 500 });
    }
  }, [places, onSelect, single]);

  useEffect(() => {
    for (const [id, { el }] of markers.current) el.dataset.active = String(id === activeId);
    const p = places.find((x) => x.id === activeId);
    if (p?.lat != null && map.current) map.current.easeTo({ center: [p.lng!, p.lat], duration: 400 });
  }, [activeId, places]);

  useEffect(() => {
    if (!map.current) return;
    meMarker.current?.remove();
    if (me) {
      const el = document.createElement("div");
      el.className = "qm-marker-me";
      meMarker.current = new maplibregl.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(map.current);
      map.current.easeTo({ center: [me.lng, me.lat], zoom: 13.5 });
    }
  }, [me]);

  return <div ref={box} className={className} />;
}
