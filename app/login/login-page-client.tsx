"use client"

import type React from "react"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, Loader2, Lock, Mail, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AtlasLogo } from "@/components/brand/atlas-logo"
import { ThemeToggle } from "@/components/theme-toggle"
import { useAuth } from "@/lib/auth-context"

export default function LoginPageClient() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const router = useRouter()
  const { signIn } = useAuth()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const { error } = await signIn(email, password)
      if (error) {
        setError(
          error.message === "Invalid login credentials"
            ? "Credenciales inválidas. Por favor verifica tu correo y contraseña."
            : error.message,
        )
      } else {
        router.push("/dashboard")
      }
    } catch (err: any) {
      setError(err.message || "Error al iniciar sesión")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="atlas-access">
      <aside className="atlas-coast flex flex-col justify-between p-8 sm:p-10">
        <Link href="/" className="inline-flex w-fit">
          <AtlasLogo className="text-[#FAFAFA]" variant="inverted" size="md" />
        </Link>

        <div className="my-8 space-y-4">
          <p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-coral">
            <span className="h-1.5 w-1.5 rounded-full bg-coral" />
            Plataforma Operativa
          </p>
          <h2 className="text-2xl font-bold leading-snug tracking-[-0.03em] text-[#FAFAFA] sm:text-3xl">
            Claridad operativa en cada venta, entrega y cobranza.
          </h2>
          <p className="text-sm leading-relaxed text-[#A1A1AA]">
            Gestiona múltiples empresas con trazabilidad integral de series, licitaciones y rentabilidad sin ruido visual.
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-[#27272A] pt-4 font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA]">
          <span>ERP Multiempresa</span>
          <span>Perú</span>
        </div>
      </aside>

      <main className="flex flex-col justify-between px-5 py-5 sm:px-10 sm:py-7 lg:py-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex lg:invisible">
            <AtlasLogo className="text-foreground" size="sm" />
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-[380px] py-5 sm:py-8">
          <div className="mb-7 space-y-1.5">
            <h1 className="text-3xl font-bold tracking-[-0.04em] text-foreground">
              Iniciar sesión
            </h1>
            <p className="text-sm text-muted-foreground">
              Accede a tu espacio de trabajo con tu correo corporativo.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <Alert variant="destructive" className="border-destructive/40 bg-destructive/5">
                <AlertDescription className="text-sm font-medium">{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Correo electrónico
              </Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                  className="h-11 pl-10 bg-background border-input focus-visible:ring-primary"
                  placeholder="usuario@empresa.pe"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Contraseña
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                  className="h-11 pl-10 pr-10 bg-background border-input focus-visible:ring-primary"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="mt-2 h-11 w-full font-semibold"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verificando acceso...
                </>
              ) : (
                <>
                  Ingresar a ATLAS
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <div className="mt-6 border-t border-border pt-4">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Para crear una cuenta o recuperar tu contraseña, contacta al administrador de tu empresa.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono uppercase tracking-wider">ATLAS</span>
          <Link href="/terms-and-conditions" className="hover:text-foreground transition-colors underline-offset-4 hover:underline">
            Términos y privacidad
          </Link>
        </div>
      </main>
    </div>
  )
}
