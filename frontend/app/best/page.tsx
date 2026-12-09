"use client";
import { BestListsGrid, HowWeChoose } from "@/components/best/BestLists";
import { useI18n } from "@/lib/i18n/context";

export default function BestIndexPage() {
  const { t } = useI18n();
  return <div className="container py-12 md:py-16">
    <p className="eyebrow">Helsingborg · Skåne</p>
    <h1 className="mt-3 max-w-3xl font-serif text-4xl font-semibold leading-[1.08] tracking-tight md:text-6xl">{t("best.title")}</h1>
    <p className="mt-4 max-w-2xl text-lg text-ink-soft">{t("best.lead")}</p>
    <BestListsGrid className="mt-10" />
    <HowWeChoose className="mt-10" />
  </div>;
}
