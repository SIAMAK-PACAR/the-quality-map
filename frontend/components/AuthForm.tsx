"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Input, Label, Notice } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n/context";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  return <div className="container max-w-md py-16">
    <h1 className="font-serif text-3xl font-semibold">{mode === "login" ? t("auth.login") : t("auth.register")}</h1>
    <form className="mt-8 space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      try {
        const r = mode === "login" ? await api.login({ email, password }) : await api.register({ email, password, display_name: name });
        signIn(r);
        router.push(r.user.role === "admin" || r.user.role === "assessor" ? (next ? safeNext : "/admin") : safeNext);
      } catch (err) { setError(err instanceof ApiError && err.detail ? err.detail : t("common.error")); }
      finally { setBusy(false); }
    }}>
      {mode === "register" && <div><Label htmlFor="n">{t("auth.name")}</Label><Input id="n" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" /></div>}
      <div><Label htmlFor="e">{t("auth.email")}</Label><Input id="e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></div>
      <div><Label htmlFor="p">{t("auth.password")}</Label><Input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
        minLength={mode === "register" ? 10 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        {mode === "register" && <p className="mt-1 text-xs text-ink-muted">{t("auth.passwordHint")}</p>}</div>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" className="w-full" disabled={busy}>{mode === "login" ? t("auth.login") : t("auth.register")}</Button>
    </form>
    <p className="mt-6 text-sm text-ink-soft">{mode === "login" ? t("auth.noAccount") : t("auth.haveAccount")}{" "}
      <Link className="font-medium text-ink underline" href={`/${mode === "login" ? "register" : "login"}${next ? `?next=${encodeURIComponent(safeNext)}` : ""}`}>
        {mode === "login" ? t("auth.register") : t("auth.login")}</Link></p>
  </div>;
}
