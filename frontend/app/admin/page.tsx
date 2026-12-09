"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CandidatesAdmin } from "@/components/admin/CandidatesAdmin";
import { ScoreBadge, StatusBadge, TierBadge } from "@/components/quality";
import { Button, Card, Input, Label, Notice, Select, Skeleton, Textarea } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n/context";
import type { AdminAppeal, AdminClaim, AdminPlaceSummary, AdminReview, AdminVerification, AssessmentResult,
  AuditEntry, Category, InfoStatus, PlaceInput, VerificationType } from "@/lib/types";
import { INFO_STATUSES, VERIFICATION_TYPES } from "@/lib/types";
import { cn } from "@/lib/utils";

const TABS = ["overview", "lists", "places", "verifications", "reviews", "claims", "appeals", "audit"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { overview: "Översikt", lists: "Kandidater & inspektioner", places: "Platser", verifications: "Verifieringar",
  reviews: "Omdömen", claims: "Anspråk", appeals: "Överklaganden", audit: "Granskningslogg" };
const errText = (e: unknown) => (e instanceof ApiError && e.detail ? e.detail : "Något gick fel.");
const dt = (s?: string | null) => (s ? new Date(s).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" }) : "—");

export default function AdminPage() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("overview");
  useEffect(() => { if (ready && (!user || (user.role !== "admin" && user.role !== "assessor"))) router.replace("/login?next=/admin"); }, [ready, user, router]);
  if (!ready || !user) return <div className="container py-12"><Skeleton className="h-64" /></div>;
  return <div className="container py-10">
    <h1 className="font-serif text-3xl font-semibold">Admin</h1>
    <p className="mt-1 text-sm text-ink-muted">{user.email} · {user.role}</p>
    <div role="tablist" className="mt-6 flex gap-1 overflow-x-auto border-b border-line">
      {TABS.map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
        className={cn("whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium", tab === x ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink")}>{x === "lists" ? t("cand.tab") : LABEL[x]}</button>)}
    </div>
    <div className="mt-6">
      {tab === "overview" && <Overview />}{tab === "lists" && <CandidatesAdmin />}{tab === "places" && <Places />}{tab === "verifications" && <Verifications />}
      {tab === "reviews" && <Reviews />}{tab === "claims" && <Claims />}{tab === "appeals" && <Appeals />}{tab === "audit" && <Audit />}
    </div>
  </div>;
}

function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => { setError(null); fn().then(setData).catch((e) => setError(errText(e))); }, [fn]);
  useEffect(reload, [reload]);
  return { data, error, reload };
}

function Overview() {
  const { data, error } = useLoad(useCallback(() => api.admin.stats(), []));
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Skeleton className="h-32" />;
  const items: [string, number][] = [["Platser", data.places], ["Publicerade", data.published], ["Bedömda", data.assessed],
    ["Väntande verifieringar", data.pending_verifications], ["Omdömen att granska", data.pending_reviews],
    ["Väntande anspråk", data.pending_claims], ["Öppna överklaganden", data.open_appeals]];
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{items.map(([k, v]) =>
    <Card key={k} className="p-5"><p className="eyebrow">{k}</p><p className="mt-2 font-serif text-3xl font-semibold tabular">{v}</p></Card>)}</div>;
}

function Places() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const { data, error, reload } = useLoad(useCallback(() => api.admin.places({ q: query || undefined, limit: 300 }), [query]));
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [result, setResult] = useState<Record<string, AssessmentResult | string>>({});
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(q); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sök…" aria-label="Sök" /><Button variant="secondary">Sök</Button></form>
      <Button onClick={() => setEditing("new")}>+ Ny plats</Button>
    </div>
    {editing === "new" && <PlaceForm onDone={() => { setEditing(null); reload(); }} />}
    {error && <Notice tone="error">{error}</Notice>}
    {!data ? <Skeleton className="h-64" /> : data.length === 0 ? <Notice>Inga platser ännu. Lägg bara till riktiga företag med källa.</Notice> :
      <div className="overflow-x-auto rounded-lg border border-line bg-surface"><table className="w-full min-w-[820px] text-sm">
        <thead className="bg-paper-2 text-left text-ink-soft"><tr><th className="p-3">Plats</th><th className="p-3">PQI</th><th className="p-3">Status</th><th className="p-3">Publicerad</th><th className="p-3">Åtgärder</th></tr></thead>
        <tbody>{data.map((p) => <PlaceRow key={p.id} p={p} result={result[p.id]} editing={editing === p.id}
          onEdit={() => setEditing(editing === p.id ? null : p.id)} onChanged={reload}
          onAssessed={(r) => setResult((x) => ({ ...x, [p.id]: r }))} />)}</tbody></table></div>}
  </div>;
}

function PlaceRow({ p, result, editing, onEdit, onChanged, onAssessed }: { p: AdminPlaceSummary; result?: AssessmentResult | string;
  editing: boolean; onEdit: () => void; onChanged: () => void; onAssessed: (r: AssessmentResult | string) => void }) {
  const [busy, setBusy] = useState(false);
  const [verify, setVerify] = useState(false);
  return <>
    <tr className="border-t border-line align-top">
      <td className="p-3"><Link href={`/place/${p.id}`} className="font-medium hover:underline">{p.name}</Link><p className="text-ink-muted">{p.street_address} · {p.category_slug}</p></td>
      <td className="p-3"><div className="flex items-center gap-2"><ScoreBadge score={p.pqi_score} tier={p.pqi_tier} size="sm" /><TierBadge tier={p.pqi_tier} /></div></td>
      <td className="p-3"><StatusBadge status={p.info_status} /></td>
      <td className="p-3"><label className="inline-flex items-center gap-2"><input type="checkbox" checked={p.is_published} disabled={busy}
        onChange={async (e) => { setBusy(true); try { await api.admin.updatePlace(p.id, { is_published: e.target.checked }); onChanged(); } finally { setBusy(false); } }} />
        {p.is_published ? "Ja" : "Nej"}</label></td>
      <td className="p-3"><div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={busy} onClick={async () => { setBusy(true);
          try { onAssessed(await api.admin.runAssessment(p.id)); onChanged(); } catch (e) { onAssessed(errText(e)); } finally { setBusy(false); } }}>Kör bedömning</Button>
        <Button size="sm" variant="secondary" onClick={() => setVerify(!verify)}>+ Verifiering</Button>
        <Button size="sm" variant="ghost" onClick={onEdit}>{editing ? "Stäng" : "Redigera"}</Button></div></td>
    </tr>
    {result && <tr><td colSpan={5} className="px-3 pb-3">{typeof result === "string" ? <Notice tone="error">{result}</Notice> :
      <Notice>Resultat: {result.score ?? "ingen poäng"} · {result.tier} · bevisstyrka {result.confidence} · {result.recommendable ? "kan rekommenderas" : "rekommenderas inte"}
        {result.reasons.length > 0 && <ul className="mt-2 list-disc pl-5">{result.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>}</Notice>}</td></tr>}
    {verify && <tr><td colSpan={5} className="px-3 pb-3"><VerificationForm placeId={p.id} onDone={() => setVerify(false)} /></td></tr>}
    {editing && <tr><td colSpan={5} className="px-3 pb-3"><PlaceForm id={p.id} onDone={() => { onEdit(); onChanged(); }} /></td></tr>}
  </>;
}

function PlaceForm({ id, onDone }: { id?: string; onDone: () => void }) {
  const [cats, setCats] = useState<Category[]>([]);
  const [f, setF] = useState<PlaceInput>({ name: "", category_slug: "", city: "Helsingborg", street_address: "", info_status: "public_source" });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.categories().then(setCats).catch(() => {}); }, []);
  useEffect(() => { if (id) api.place(id).catch(() => null).then((p) => { if (p) setF({ name: p.name, category_slug: p.category_slug, city: p.city,
    street_address: p.street_address ?? "", lat: p.lat, lng: p.lng, phone: p.phone, website: p.website, info_status: p.info_status }); }); }, [id]);
  const set = <K extends keyof PlaceInput>(k: K, v: PlaceInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  return <Card className="p-5"><form className="grid gap-4 md:grid-cols-2" onSubmit={async (e) => {
    e.preventDefault(); setError(null);
    const body = { ...f, website: f.website || null, source_url: f.source_url || null, source_name: f.source_name || null, phone: f.phone || null, org_number: f.org_number || null };
    try { if (id) { const { source_name: _a, source_url: _b, ...patch } = body; void _a; void _b; await api.admin.updatePlace(id, patch); } else await api.admin.createPlace(body); onDone(); }
    catch (err) { setError(errText(err)); } }}>
    <div><Label htmlFor="pn">Namn</Label><Input id="pn" value={f.name} onChange={(e) => set("name", e.target.value)} required /></div>
    <div><Label htmlFor="pc">Kategori</Label><Select id="pc" value={f.category_slug} onChange={(e) => set("category_slug", e.target.value)} required>
      <option value="">—</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name_i18n.sv ?? c.slug}</option>)}</Select></div>
    <div><Label htmlFor="pa">Adress</Label><Input id="pa" value={f.street_address} onChange={(e) => set("street_address", e.target.value)} /></div>
    <div><Label htmlFor="pci">Stad</Label><Input id="pci" value={f.city} onChange={(e) => set("city", e.target.value)} required /></div>
    <div><Label htmlFor="plat">Latitud</Label><Input id="plat" inputMode="decimal" value={f.lat ?? ""} onChange={(e) => set("lat", num(e.target.value))} /></div>
    <div><Label htmlFor="plng">Longitud</Label><Input id="plng" inputMode="decimal" value={f.lng ?? ""} onChange={(e) => set("lng", num(e.target.value))} /></div>
    <div><Label htmlFor="pph">Telefon</Label><Input id="pph" value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></div>
    <div><Label htmlFor="pw">Webbplats</Label><Input id="pw" type="url" value={f.website ?? ""} onChange={(e) => set("website", e.target.value)} placeholder="https://" /></div>
    <div><Label htmlFor="po">Org.nr</Label><Input id="po" value={f.org_number ?? ""} onChange={(e) => set("org_number", e.target.value)} /></div>
    <div><Label htmlFor="ps">Informationsstatus</Label><Select id="ps" value={f.info_status} onChange={(e) => set("info_status", e.target.value as InfoStatus)}>
      {INFO_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</Select></div>
    {!id && <><div><Label htmlFor="psn">Källa (namn)</Label><Input id="psn" value={f.source_name ?? ""} onChange={(e) => set("source_name", e.target.value)} required placeholder="t.ex. hitta.se" /></div>
      <div><Label htmlFor="psu">Källa (URL)</Label><Input id="psu" type="url" value={f.source_url ?? ""} onChange={(e) => set("source_url", e.target.value)} required placeholder="https://" /></div></>}
    {error && <Notice tone="error" className="md:col-span-2">{error}</Notice>}
    <div className="flex gap-2 md:col-span-2"><Button type="submit">Spara</Button><Button type="button" variant="ghost" onClick={onDone}>Avbryt</Button></div>
  </form></Card>;
}

function VerificationForm({ placeId, onDone }: { placeId: string; onDone: () => void }) {
  const [type, setType] = useState<VerificationType>("business_identity");
  const [subject, setSubject] = useState("");
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  return <Card className="p-5"><form className="grid gap-4 md:grid-cols-3" onSubmit={async (e) => {
    e.preventDefault(); setError(null);
    try { await api.admin.createVerification(placeId, { verification_type: type, subject, method, evidence: note ? { note } : undefined }); onDone(); }
    catch (err) { setError(errText(err)); } }}>
    <div><Label htmlFor="vt">Typ</Label><Select id="vt" value={type} onChange={(e) => setType(e.target.value as VerificationType)}>{VERIFICATION_TYPES.map((v) => <option key={v}>{v}</option>)}</Select></div>
    <div><Label htmlFor="vs">Vad verifieras</Label><Input id="vs" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Org.nr 556…" required /></div>
    <div><Label htmlFor="vm">Metod</Label><Input id="vm" value={method} onChange={(e) => setMethod(e.target.value)} placeholder="Bolagsverket-uppslag" required /></div>
    <div className="md:col-span-3"><Label htmlFor="vn">Bevis / anteckning</Label><Textarea id="vn" value={note} onChange={(e) => setNote(e.target.value)} /></div>
    {error && <Notice tone="error" className="md:col-span-3">{error}</Notice>}
    <div className="flex gap-2 md:col-span-3"><Button type="submit">Öppna verifiering</Button><Button type="button" variant="ghost" onClick={onDone}>Avbryt</Button></div>
  </form></Card>;
}

function Verifications() {
  const { data, error, reload } = useLoad(useCallback(() => api.admin.verifications("pending"), []));
  return <Queue<AdminVerification> data={data} error={error} empty="Inga väntande verifieringar." render={(v) =>
    <VerificationItem key={v.id} v={v} onDone={reload} />} />;
}
function VerificationItem({ v, onDone }: { v: AdminVerification; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const decide = async (status: "verified" | "rejected") => {
    setError(null);
    try { await api.admin.decideVerification(v.id, { status, rejection_reason: reason || undefined }); onDone(); } catch (e) { setError(errText(e)); } };
  return <Card className="p-5"><p className="eyebrow">{v.verification_type} · {dt(v.created_at)}</p>
    <p className="mt-1 font-medium">{v.place_name}: {v.subject}</p><p className="text-sm text-ink-soft">Metod: {v.method}</p>
    {v.evidence && <pre className="mt-2 whitespace-pre-wrap rounded bg-paper-2 p-2 text-xs">{typeof v.evidence === "string" ? v.evidence : JSON.stringify(v.evidence, null, 2)}</pre>}
    <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => decide("verified")}>Godkänn</Button>
      <Input className="h-8 max-w-xs" placeholder="Skäl vid avslag" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Skäl" />
      <Button size="sm" variant="danger" onClick={() => decide("rejected")}>Avslå</Button></div>
    {error && <Notice tone="error" className="mt-3">{error}</Notice>}</Card>;
}

function Reviews() {
  const { data, error, reload } = useLoad(useCallback(() => api.admin.reviews(undefined), []));
  return <Queue<AdminReview> data={data} error={error} empty="Inga omdömen att granska." render={(r) => <Card key={r.id} className="p-5">
    <p className="eyebrow">{r.place_name} · {r.status} · äkthet {r.authenticity_score ?? "—"}</p>
    <p className="mt-1 font-medium">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} — {r.author_name}</p><p className="mt-2 whitespace-pre-line text-sm">{r.body}</p>
    <div className="mt-3 flex gap-2">{(["published", "flagged", "removed"] as const).map((s) =>
      <Button key={s} size="sm" variant={s === "published" ? "primary" : s === "removed" ? "danger" : "secondary"}
        onClick={async () => { await api.admin.moderateReview(r.id, s).catch(() => null); reload(); }}>{s === "published" ? "Publicera" : s === "flagged" ? "Flagga" : "Ta bort"}</Button>)}</div></Card>} />;
}

function Claims() {
  const { data, error, reload } = useLoad(useCallback(() => api.admin.claims("pending"), []));
  return <Queue<AdminClaim> data={data} error={error} empty="Inga väntande anspråk." render={(c) => <Card key={c.id} className="p-5">
    <p className="font-medium">{c.place_name}</p><p className="text-sm text-ink-soft">{c.user_email} · {c.role_title} · {dt(c.created_at)}</p>
    <p className="mt-2 text-xs text-ink-muted">Kontrollera behörighet (t.ex. Bolagsverket firmatecknare) innan du godkänner.</p>
    <div className="mt-3 flex gap-2"><Button size="sm" onClick={async () => { await api.admin.decideClaim(c.id, "verified").catch(() => null); reload(); }}>Godkänn</Button>
      <Button size="sm" variant="danger" onClick={async () => { await api.admin.decideClaim(c.id, "rejected").catch(() => null); reload(); }}>Avslå</Button></div></Card>} />;
}

function Appeals() {
  const { data, error, reload } = useLoad(useCallback(() => api.admin.appeals(), []));
  return <Queue<AdminAppeal> data={data} error={error} empty="Inga överklaganden." render={(a) => <AppealItem key={a.id} a={a} onDone={reload} />} />;
}
function AppealItem({ a, onDone }: { a: AdminAppeal; onDone: () => void }) {
  const [res, setRes] = useState("");
  return <Card className="p-5"><p className="eyebrow">{a.place_name} · {a.status} · {dt(a.created_at)}</p><p className="mt-2 whitespace-pre-line">{a.message}</p>
    {a.evidence_url && <a className="text-sm underline" href={a.evidence_url} target="_blank" rel="noreferrer noopener">Bevis</a>}
    {a.status === "open" ? <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); await api.admin.resolveAppeal(a.id, res).catch(() => null); onDone(); }}>
      <Input value={res} onChange={(e) => setRes(e.target.value)} placeholder="Beslut och motivering" minLength={5} required aria-label="Beslut" /><Button size="sm">Avsluta</Button></form>
      : <p className="mt-2 text-sm text-ink-soft">Beslut: {a.resolution}</p>}</Card>;
}

function Audit() {
  const { data, error } = useLoad(useCallback(() => api.admin.auditLog(200), []));
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Skeleton className="h-64" />;
  return <div className="overflow-x-auto rounded-lg border border-line bg-surface"><table className="w-full min-w-[720px] text-sm">
    <thead className="bg-paper-2 text-left text-ink-soft"><tr><th className="p-3">Tid</th><th className="p-3">Vem</th><th className="p-3">Händelse</th><th className="p-3">Detaljer</th></tr></thead>
    <tbody>{data.map((e: AuditEntry) => <tr key={e.id} className="border-t border-line align-top"><td className="p-3 whitespace-nowrap">{dt(e.created_at)}</td>
      <td className="p-3">{e.actor_email ?? "system"}</td><td className="p-3 font-medium">{e.action}</td>
      <td className="p-3"><code className="text-xs text-ink-soft">{JSON.stringify(e.payload)}</code></td></tr>)}</tbody></table></div>;
}

function Queue<T>({ data, error, empty, render }: { data: T[] | null; error: string | null; empty: string; render: (x: T) => React.ReactNode }) {
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Skeleton className="h-48" />;
  if (data.length === 0) return <Notice>{empty}</Notice>;
  return <div className="space-y-4">{data.map(render)}</div>;
}
