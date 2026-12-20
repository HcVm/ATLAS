"use client"

import Link from "next/link"
import { ArrowLeft, ShieldAlert } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { CompanyProfileManager } from "../_components/company-profile-manager"
import { LetterheadManager } from "../_components/letterhead-manager"

export default function CompanySettingsPage() {
  const { user } = useAuth()

  if (user && user.role !== "admin") {
    return (
      <div className="p-6">
        <Card className="mx-auto max-w-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              Acceso restringido
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>Solo los administradores pueden gestionar el perfil corporativo y bancario de las empresas.</p>
            <Button asChild variant="outline" size="sm">
              <Link href="/settings">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Volver a Configuración
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-8 p-6 pb-20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1 text-muted-foreground">
            <Link href="/settings">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Configuración
            </Link>
          </Button>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">
            Configuración de Empresas (Perú)
          </h1>
          <p className="text-sm text-muted-foreground">
            Gestiona una o varias empresas con sus propios datos SUNAT, cuentas bancarias, firma digital, prefijos
            documentales, hojas membretadas y marcas monitoreadas.
          </p>
        </div>
      </div>

      <CompanyProfileManager />
      <LetterheadManager />
    </div>
  )
}
