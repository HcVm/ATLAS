"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { useSelectedLayoutSegment } from "next/navigation"
import { useAuth } from "@/lib/auth-context"
import { getProductPermissions } from "@/lib/role-capabilities"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export default function ProductLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const segment = useSelectedLayoutSegment()
  const { canView, canEdit } = getProductPermissions(user?.role, user?.departments?.name)
  if (loading) return null
  if (canView && (canEdit || (segment !== "new" && segment !== "edit"))) return children

  return (
    <Card className="mx-auto max-w-md text-center">
      <CardHeader>
        <CardTitle>{canView ? "Modo consulta" : "Acceso restringido"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {canView ? "Puedes consultar existencias y precios. Tu perfil no permite crear ni editar productos."
            : "Tu perfil no tiene acceso al catálogo de productos."}
        </p>
        <Button asChild variant="outline">
          <Link href={canView ? "/warehouse/products" : "/dashboard"}>{canView ? "Ver productos" : "Volver al inicio"}</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
