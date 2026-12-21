import type React from "react"
import { cn } from "@/lib/utils"

export interface ClarityPageHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  actions?: React.ReactNode
  className?: string
}

export function ClarityPageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: ClarityPageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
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
  )
}

export type ClarityTone = "neutral" | "coral" | "emerald" | "red"

const DOT_CLASSES: Record<ClarityTone, string> = {
  neutral: "bg-zinc-400",
  coral: "bg-coral",
  emerald: "bg-emerald-500",
  red: "bg-red-500",
}

const ACTIVE_RING_CLASSES: Record<ClarityTone, string> = {
  neutral: "border-foreground ring-1 ring-foreground",
  coral: "border-coral-ink ring-1 ring-coral-ink",
  emerald: "border-emerald-500 ring-1 ring-emerald-500",
  red: "border-red-500 ring-1 ring-red-500",
}

export interface ClarityFilterCardProps {
  label: string
  value: React.ReactNode
  note?: string
  tone?: ClarityTone
  active?: boolean
  onClick?: () => void
  className?: string
}

export function ClarityFilterCard({
  label,
  value,
  note,
  tone = "neutral",
  active = false,
  onClick,
  className,
}: ClarityFilterCardProps) {
  const baseClassName = cn(
    "rounded-2xl border bg-card px-5 py-4 text-left transition-colors",
    onClick && "cursor-pointer hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:ring-ring",
    active ? ACTIVE_RING_CLASSES[tone] : "border-border",
    className,
  )

  const content = (
    <>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="truncate">{label}</span>
        <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT_CLASSES[tone])} />
      </div>
      <div className="mt-2 truncate text-2xl font-bold tabular-nums text-foreground">
        {value}
      </div>
      {note && <p className="mt-0.5 truncate text-xs text-muted-foreground">{note}</p>}
    </>
  )

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={baseClassName}>
        {content}
      </button>
    )
  }

  return <div className={baseClassName}>{content}</div>
}
