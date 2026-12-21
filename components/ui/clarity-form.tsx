import type React from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { cn } from "@/lib/utils"

export interface ClarityFormHeaderProps {
  backHref: string
  backLabel: string
  eyebrow?: string
  title: string
  description?: string
  actions?: React.ReactNode
  className?: string
}

export function ClarityFormHeader({
  backHref,
  backLabel,
  eyebrow,
  title,
  description,
  actions,
  className,
}: ClarityFormHeaderProps) {
  return (
    <div className={cn("space-y-4", className)}>
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{backLabel}</span>
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1 text-xs font-medium text-muted-foreground">{eyebrow}</p>
          )}
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            {title}
            <span className="text-coral" aria-hidden="true">.</span>
          </h1>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
        )}
      </div>
    </div>
  )
}

export interface ClarityFormSectionProps {
  title: string
  description?: string
  badge?: React.ReactNode
  variant?: "split" | "compact"
  children: React.ReactNode
  className?: string
}

export function ClarityFormSection({
  title,
  description,
  badge,
  variant = "split",
  children,
  className,
}: ClarityFormSectionProps) {
  if (variant === "compact") {
    return (
      <section className={cn("space-y-2.5", className)}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
            {description && (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            )}
          </div>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
          {children}
        </div>
      </section>
    )
  }

  return (
    <section
      className={cn(
        "grid grid-cols-1 gap-5 border-t border-border py-6 first:border-t-0 first:pt-0 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10",
        className,
      )}
    >
      <div className="space-y-1.5 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        {description && (
          <p className="text-[13px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5">
        {children}
      </div>
    </section>
  )
}

export interface ClarityFormFooterProps {
  note?: React.ReactNode
  children: React.ReactNode
  className?: string
}

export function ClarityFormFooter({
  note,
  children,
  className,
}: ClarityFormFooterProps) {
  return (
    <div
      className={cn(
        "flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="text-xs text-muted-foreground">{note}</div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {children}
      </div>
    </div>
  )
}
