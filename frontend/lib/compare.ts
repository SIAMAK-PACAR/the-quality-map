"use client";
import { useCallback, useEffect, useState } from "react";
import { COMPARE_MAX } from "./config";

const KEY = "qm.compare";
const read = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.slice(0, COMPARE_MAX) : []; }
  catch { return []; }
};

export function useCompare() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    setIds(read());
    const on = () => setIds(read());
    window.addEventListener("qm-compare", on);
    window.addEventListener("storage", on);
    return () => { window.removeEventListener("qm-compare", on); window.removeEventListener("storage", on); };
  }, []);
  const save = useCallback((next: string[]) => {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
    setIds(next);
    window.dispatchEvent(new Event("qm-compare"));
  }, []);
  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => save(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-COMPARE_MAX)),
    remove: (id: string) => save(ids.filter((x) => x !== id)),
    clear: () => save([]),
  };
}
