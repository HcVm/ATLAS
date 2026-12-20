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
    <div className="grid min-h-svh bg-card lg:grid-cols-2">
      <aside aria-hidden="true" className="andes m-4 mb-0 h-36 rounded-3xl sm:h-52 lg:order-last lg:mb-4 lg:ml-0 lg:h-auto" />
      <main className="flex flex-col justify-between px-6 py-7 sm:px-12 lg:py-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex">
            <AtlasLogo />
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-[400px] py-10">
          <div className="mb-8 space-y-2">
            <h1 className="text-4xl font-bold tracking-[-0.04em]">
              Iniciar sesión
            </h1>
            <p className="text-sm text-muted-foreground">
              Accede a tu espacio de trabajo con tu correo corporativo.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <Alert variant="destructive" className="border-destructive/40 bg-destructive/5">
                <AlertDescription className="text-sm font-medium">{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-semibold">
                Correo electrónico
              </Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                  className="h-12 pl-10 bg-card border-border focus-visible:ring-primary"
                  placeholder="usuario@empresa.pe"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-semibold">
                Contraseña
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                  className="h-12 pl-10 pr-10 bg-card border-border focus-visible:ring-primary"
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
              className="h-12 w-full font-semibold shadow-sm"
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

          <div className="mt-7 border-t pt-5">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Para crear una cuenta o recuperar tu contraseña, contacta al administrador de tu empresa.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>ATLAS</span>
          <Link href="/terms-and-conditions" className="hover:text-foreground transition-colors underline-offset-4 hover:underline">
            Términos y privacidad
          </Link>
        </div>
      </main>
    </div>
  )
}
