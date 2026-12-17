import type React from "react"
import "./globals.css"
import { SpeedInsights } from "@vercel/speed-insights/next"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toaster"
import { AuthProvider } from "@/lib/auth-context"
import { Analytics } from "@vercel/analytics/next"
import { Suspense } from "react"

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "ATLAS - Sistema de Seguimiento de Documentos",
  description: "Aplicación para el seguimiento de documentos entre departamentos y empresas",
  generator: "Héctor Vega - GmKO",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={inter.className}>
        <AuthProvider>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
            <Suspense fallback={null}>
              {children}
              <Toaster />
            </Suspense>
            {process.env.NEXT_PUBLIC_DEMO !== "1" && <><SpeedInsights /><Analytics /></>}
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
