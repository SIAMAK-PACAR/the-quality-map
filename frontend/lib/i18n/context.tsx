"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { DICTS, LOCALE_COOKIE, type Locale, type MsgKey } from "./dict";

type Ctx = { locale: Locale; setLocale: (l: Locale) => void; t: (k: MsgKey, vars?: Record<string, string | number>) => string;
  pick: (o: Record<string, string> | null | undefined) => string };
const I18nCtx = createContext<Ctx | null>(null);

export function I18nProvider({ initial, children }: { initial: Locale; children: ReactNode }) {
  const [locale, setLoc] = useState<Locale>(initial);
  const setLocale = useCallback((l: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
    setLoc(l);
  }, []);
  const value = useMemo<Ctx>(() => ({
    locale, setLocale,
    t: (k, vars) => {
      let s: string = DICTS[locale][k] ?? k;
      if (vars) for (const [n, v] of Object.entries(vars)) s = s.replace(`{${n}}`, String(v));
      return s;
    },
    pick: (o) => (o ? o[locale] ?? o.sv ?? o.en ?? Object.values(o)[0] ?? "" : ""),
  }), [locale, setLocale]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(I18nCtx);
  if (!c) throw new Error("useI18n outside provider");
  return c;
}
