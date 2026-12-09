import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes,
  type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" };
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { className, variant = "primary", size = "md", ...p }, ref) {
  return <button ref={ref} className={cn(
    "pressable inline-flex items-center justify-center gap-2 rounded-md font-medium disabled:cursor-not-allowed disabled:opacity-50",
    size === "sm" ? "h-8 px-3 text-sm" : "h-11 px-5 text-[0.95rem]",
    variant === "primary" && "bg-ink text-paper hover:bg-ink-2",
    variant === "secondary" && "border border-line-strong bg-surface text-ink hover:bg-paper-2",
    variant === "ghost" && "text-ink-soft hover:bg-paper-2 hover:text-ink",
    variant === "danger" && "border border-line-strong bg-surface text-[#8B2E2E] hover:bg-[#FBEDED]",
    className)} {...p} />;
});

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-line bg-surface shadow-card", className)} {...p} />;
}

const field = "w-full rounded-md border border-line-strong bg-surface px-3 text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(field, "h-11", className)} {...p} />;
});
export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(field, "h-11 pr-8", className)} {...p} />;
}
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(field, "min-h-28 py-2", className)} {...p} />;
}
export function Label({ className, ...p }: HTMLAttributes<HTMLLabelElement> & { htmlFor?: string }) {
  return <label className={cn("mb-1.5 block text-sm font-medium text-ink-2", className)} {...p} />;
}
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-shimmer rounded-md bg-paper-2", className)} />;
}
export function Notice({ tone = "info", className, ...p }: HTMLAttributes<HTMLDivElement> & { tone?: "info" | "error" | "success" }) {
  return <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-md border px-4 py-3 text-sm",
    tone === "info" && "border-line bg-paper-2 text-ink-soft",
    tone === "error" && "border-[#E8C4C4] bg-[#FBEDED] text-[#7A2828]",
    tone === "success" && "border-[#BFE3D2] bg-tier-premium-soft text-tier-premium", className)} {...p} />;
}
