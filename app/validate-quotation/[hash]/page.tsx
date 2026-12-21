"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  CheckCircle,
  XCircle,
  Clock,
  Shield,
  FileText,
  Building,
  Calendar,
  AlertTriangle,
} from "lucide-react"
import { formatDateLong, formatDateTime, getCurrentDateTimeISO } from "@/lib/date-utils"
import { AtlasLogo } from "@/components/brand/atlas-logo"
import { ThemeToggle } from "@/components/theme-toggle"

interface ValidationData {
  quotationNumber: string
  companyName: string
  companyRuc: string
  totalAmount: number
  quotationDate: string
  createdAt: string
}

export default function ValidateQuotationPage() {
  const params = useParams()
  const hash = params.hash as string
  const [validation, setValidation] = useState<ValidationData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const abort = new AbortController()
    setError(null)
    setValidation(null)

    const validateQuotation = async () => {
      try {
        setLoading(true)
        const response = await fetch(`/api/validate-quotation/${encodeURIComponent(hash)}`, { signal: abort.signal, cache: "no-store" })
        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error || "Error al validar cotización")
        }

        if (!abort.signal.aborted) setValidation(data.validation)
      } catch (err) {
        if (!abort.signal.aborted) setError(err instanceof Error ? err.message : "Error desconocido")
      } finally {
        if (!abort.signal.aborted) setLoading(false)
      }
    }

    void validateQuotation()
    return () => abort.abort()
  }, [hash])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: "PEN",
    }).format(amount)
  }

  const formatDate = (dateString: string) => {
    return formatDateLong(dateString)
  }

  const formatDateTimeLocal = (dateString: string) => {
    return formatDateTime(dateString)
  }

  const shell = (content: React.ReactNode) => (
    <div className="atlas-public min-h-svh bg-background">
      <header className="flex items-center justify-between border-b bg-card px-5 py-3 sm:px-10 print:hidden">
        <AtlasLogo />
        <ThemeToggle />
      </header>
      <main className="atlas-verification py-8 sm:py-10 px-4 sm:px-6">{content}</main>
    </div>
  )

  if (loading) {
    return shell(
      <Card className="w-full max-w-md mx-auto">
        <CardContent className="flex items-center justify-center p-8 gap-3">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary" />
          <span className="text-sm font-medium text-foreground">Validando cotización...</span>
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return shell(
      <Card className="w-full max-w-xl mx-auto border-destructive/30">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <XCircle className="h-7 w-7" />
          </div>
          <CardTitle className="text-foreground">Validación Fallida</CardTitle>
          <CardDescription>{error}</CardDescription>
        </CardHeader>
        <CardContent className="text-center space-y-4">
          <p className="text-sm text-muted-foreground">La cotización no pudo ser validada. Esto puede deberse a:</p>
          <ul className="text-sm text-muted-foreground space-y-1 text-left max-w-sm mx-auto list-disc list-inside">
            <li>El código QR ha expirado</li>
            <li>El hash de validación es inválido</li>
            <li>La cotización ha sido desactivada</li>
            <li>Error temporal del servidor</li>
          </ul>
        </CardContent>
      </Card>
    )
  }

  if (!validation) {
    return shell(
      <Card className="w-full max-w-md mx-auto">
        <CardContent className="text-center p-8 space-y-3">
          <XCircle className="h-12 w-12 text-muted-foreground mx-auto" />
          <p className="text-base font-medium text-muted-foreground">No se encontró la validación</p>
        </CardContent>
      </Card>
    )
  }

  return shell(
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Surface 1: Certificate Header + Key Quotation Metrics */}
      <Card className="overflow-hidden">
        <div className="h-1.5 bg-emerald-500" />
        <CardHeader className="bg-emerald-500/10 border-b border-border p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              <CheckCircle className="h-7 w-7" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="bg-card text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1">
                  <Shield className="h-3 w-3" />
                  Código registrado
                </Badge>
                <Badge variant="outline" className="font-mono bg-card">
                  {validation.quotationNumber}
                </Badge>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                Cotización registrada en ATLAS
              </h1>
              <p className="text-sm text-muted-foreground">
                Compara el número, emisor, importe y fecha con el documento recibido.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1">
              <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-primary" />
                Monto Total
              </dt>
              <dd className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                {formatCurrency(validation.totalAmount)}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1">
              <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-primary" />
                Fecha de Cotización
              </dt>
              <dd className="text-sm font-semibold text-foreground">{formatDate(validation.quotationDate)}</dd>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1">
              <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-primary" />
                Emisión del código
              </dt>
              <dd className="text-sm font-semibold text-foreground">{formatDateTimeLocal(validation.createdAt)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Surface 2: Involved Parties */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building className="h-5 w-5 text-primary" />
            Empresa emisora
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <p className="font-semibold text-base text-foreground">{validation.companyName}</p>
            <p className="text-sm text-muted-foreground font-mono tabular-nums">RUC: {validation.companyRuc}</p>
          </div>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">
        La consulta del {formatDateTime(getCurrentDateTimeISO())} muestra los datos registrados al emitir el QR.
        No certifica el archivo completo ni la vigencia comercial de la oferta.
      </p>
    </div>
  )
}
