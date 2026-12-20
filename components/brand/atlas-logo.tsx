import { cn } from "@/lib/utils"

interface AtlasMarkProps {
  size?: number
  variant?: "default" | "inverted" | "monochrome"
  className?: string
}

export function AtlasMark({ size = 32, variant = "default", className }: AtlasMarkProps) {
  const bg =
    variant === "inverted"
      ? "#FFFFFF"
      : variant === "monochrome"
        ? "currentColor"
        : "#0F172A"
  const stroke =
    variant === "inverted"
      ? "#0F172A"
      : variant === "monochrome"
        ? "#FFFFFF"
        : "#FFFFFF"
  const accent =
    variant === "monochrome" ? "#FFFFFF" : "#10B981"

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
      <rect width="32" height="32" rx="8" fill={bg} />
      <path
        d="M8.5 23.5L16 8.5L23.5 23.5"
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.75 18.25H20.25"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M16 14.5V23.5"
        stroke={stroke}
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="16" cy="8.5" r="2.2" fill={accent} />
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
            "font-extrabold tracking-[-0.03em]",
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
