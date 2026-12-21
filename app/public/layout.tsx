import type React from "react"
import { AtlasLogo } from "@/components/brand/atlas-logo"
import { ThemeToggle } from "@/components/theme-toggle"

export const metadata = {
  title: "Consulta pública",
  description: "Consultas públicas y oportunidades laborales de ATLAS",
}

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="atlas-public min-h-svh bg-background">
      <header className="flex items-center justify-between border-b bg-card px-5 py-3 sm:px-10 print:hidden">
        <AtlasLogo />
        <ThemeToggle />
      </header>
      <main>{children}</main>
    </div>
  )
}
