"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Printer } from "lucide-react";
import { Button, Card, Notice, Skeleton } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { PlaceSummary } from "@/lib/types";

/** Shows the place's in-store feedback URL as a printable QR code (GET /admin/places/{id}/feedback-link). */
export function QrPanel({ place, onClose }: { place: PlaceSummary; onClose: () => void }) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    setError(null); setUrl(null); setImg(null);
    api.admin.feedbackLink(place.id).then(async (r) => {
      const path = r.path?.startsWith("/") ? r.path : `/feedback/${encodeURIComponent(r.token)}`;
      const full = `${window.location.origin}${path}`;
      const data = await QRCode.toDataURL(full, { errorCorrectionLevel: "M", margin: 1, width: 640,
        color: { dark: "#0E1A2B", light: "#FFFFFF" } });
      if (live) { setUrl(full); setImg(data); }
    }).catch((e) => { if (live) setError(e instanceof ApiError && e.detail ? e.detail : t("common.error")); });
    return () => { live = false; };
  }, [place.id, t]);

  const print = () => {
    document.body.classList.add("qm-printing");
    const done = () => { document.body.classList.remove("qm-printing"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  };

  return <Card className="p-5">
    <div className="flex items-start justify-between gap-3">
      <div><p className="eyebrow">{t("qr.title")}</p><p className="mt-1 font-serif text-lg font-semibold">{place.name}</p></div>
      <Button size="sm" variant="ghost" onClick={onClose}>{t("common.close")}</Button>
    </div>
    <p className="mt-2 max-w-prose text-sm text-ink-soft">{t("qr.hint")}</p>
    {error && <Notice tone="error" className="mt-4">{error}</Notice>}
    {!error && (!img || !url) && <Skeleton className="mt-4 h-48 w-48" />}
    {img && url && <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
      {/* eslint-disable-next-line @next/next/no-img-element -- data: URL generated locally */}
      <img src={img} alt={`QR: ${url}`} width={192} height={192} className="h-48 w-48 rounded-md border border-line bg-white p-2" />
      <div className="min-w-0 flex-1 space-y-3">
        <code className="block break-all rounded-md bg-paper-2 px-3 py-2 text-xs">{url}</code>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ } }}>
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}{copied ? t("qr.copied") : t("qr.copy")}</Button>
          <Button size="sm" onClick={print}><Printer className="h-4 w-4" aria-hidden />{t("qr.print")}</Button>
        </div>
      </div>
      {/* Print-only sheet: shown alone when printing (see globals.css .qm-print-sheet) */}
      <div className="qm-print-sheet" aria-hidden>
        <p className="font-serif text-[28pt] font-semibold">{place.name}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt="" style={{ width: "11cm", height: "11cm" }} />
        <p className="text-[18pt] font-medium">{t("qr.scan")}</p>
        <p className="text-[10pt] text-ink-muted">{t("qr.printedBy")}</p>
      </div>
    </div>}
  </Card>;
}
