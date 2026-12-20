import { cn } from "@/lib/utils"

interface AtlasMarkProps {
  size?: number
  variant?: "default" | "inverted" | "monochrome"
  className?: string
}

export function AtlasMark({ size = 32, variant = "default", className }: AtlasMarkProps) {
  const ink = variant === "inverted" ? "white" : "currentColor"
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <path fill={ink} d="M0 28 13 4h6L6.5 28zm10 0 9.5-17.5L29 28h-7l-2.5-5-2.6 5z" />
      <circle cx="27" cy="7" r="4" fill={variant === "monochrome" ? ink : "#F49050"} />
    </svg>
  )
}

interface AtlasLogoProps {
  size?: "sm" | "md" | "lg"
  variant?: "default" | "inverted"
  showSubtitle?: boolean
  subtitle?: string
  className?: string
}

const SIZE_MAP = {
  sm: { mark: 28, title: "text-[15px]", subtitle: "text-[9.5px]" },
  md: { mark: 32, title: "text-[18px]", subtitle: "text-[10px]" },
  lg: { mark: 40, title: "text-[24px]", subtitle: "text-[11px]" },
} as const

export function AtlasLogo({
  size = "md",
  variant = "default",
  showSubtitle = false,
  subtitle = "ERP · Operaciones Perú",
  className,
}: AtlasLogoProps) {
  const s = SIZE_MAP[size]
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <AtlasMark size={s.mark} variant={variant} />
      <div className="flex flex-col leading-none">
        <span
          className={cn(
            "font-extrabold tracking-[0.08em]",
            s.title,
            variant === "inverted" ? "text-white" : "text-foreground",
          )}
        >
          ATLAS
        </span>
        {showSubtitle && (
          <span
            className={cn(
              "mt-1 font-mono font-medium uppercase tracking-[0.12em]",
              s.subtitle,
              variant === "inverted" ? "text-slate-400" : "text-muted-foreground",
            )}
          >
            {subtitle}
          </span>
        )}
      </div>
    </div>
  )
}
