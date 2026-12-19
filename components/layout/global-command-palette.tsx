"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import {
  ArrowRight,
  Barcode,
  FileText,
  Loader2,
  Package,
  Receipt,
  Truck,
} from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import {
  EMPTY_SEARCH_RESULTS,
  searchGlobalOperations,
  type GlobalSearchResults,
} from "@/lib/global-search"
import {
  getAccessibleModules,
  getDeliveryStatusLabel,
  getSaleStatusLabel,
  normalizeDepartment,
} from "@/lib/role-capabilities"
import { OperationDossierDialog } from "@/components/operations/operation-dossier-dialog"
import { SerialTraceDialog } from "@/components/operations/serial-trace-dialog"

export const OPEN_COMMAND_PALETTE_EVENT = "atlas:open-command-palette"

export function GlobalCommandPalette() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const router = useRouter()

  const [open, setOpen] = useState(false)
  const [scanMode, setScanMode] = useState(false)
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<GlobalSearchResults>(EMPTY_SEARCH_RESULTS)
  const [dossierSaleId, setDossierSaleId] = useState<string | null>(null)
  const [dossierOpen, setDossierOpen] = useState(false)
  const [serialTraceId, setSerialTraceId] = useState<string | null>(null)
  const [serialTraceOpen, setSerialTraceOpen] = useState(false)

  const companyId = user?.role === "admin" ? selectedCompany?.id : user?.company_id

  const modules = useMemo(
    () => getAccessibleModules(user?.role, user?.departments?.name),
    [user?.role, user?.departments?.name],
  )

  const filteredModules = useMemo(() => {
    const term = normalizeDepartment(query)
    if (!term) return modules.slice(0, 8)
    return modules.filter(
      (mod) =>
        normalizeDepartment(mod.label).includes(term) ||
        normalizeDepartment(mod.description).includes(term) ||
        mod.keywords.some((k) => normalizeDepartment(k).includes(term)),
    )
  }, [modules, query])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setScanMode(false)
        setOpen((prev) => !prev)
      }
    }
    const onOpenEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ mode?: string; initialQuery?: string }>).detail
      setScanMode(detail?.mode === "scan")
      if (detail?.initialQuery) {
        setQuery(detail.initialQuery)
      }
      setOpen(true)
    }

    window.addEventListener("keydown", onKeyDown)
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent)
    }
  }, [])

  useEffect(() => {
    if (!open) {
      setQuery("")
      setScanMode(false)
      setResults(EMPTY_SEARCH_RESULTS)
      setLoading(false)
      return
    }
    if (query.trim().length < 2) {
      setResults(EMPTY_SEARCH_RESULTS)
      setLoading(false)
      return
    }

    const controller = new AbortController()
    setLoading(true)
    const timer = setTimeout(() => {
      searchGlobalOperations(query, companyId, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setResults(data)
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults(EMPTY_SEARCH_RESULTS)
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, query, companyId])

  const openDossier = (saleId: string) => {
    setOpen(false)
    setDossierSaleId(saleId)
    setDossierOpen(true)
  }

  const navigate = (href: string) => {
    setOpen(false)
    router.push(href)
  }

  const hasRecordResults =
    results.sales.length > 0 ||
    results.quotations.length > 0 ||
    results.deliveries.length > 0 ||
    results.serials.length > 0 ||
    results.documents.length > 0

  return (
    <>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder={
            scanMode
              ? "Escanea o ingresa número de serie, código de producto, guía u OCAM..."
              : "Buscar por RUC, entidad, OCAM, SIAF, cotización, serie, guía o módulo..."
          }
          value={query}
          onValueChange={setQuery}
        />
        {scanMode && (
          <div className="flex items-center gap-2 border-b border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
            <Barcode className="h-3.5 w-3.5 shrink-0" />
            <span>Modo escaneo rápido activo: listo para lector de código de barras o entrada manual.</span>
          </div>
        )}
        <CommandList className="max-h-[420px]">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Buscando en {selectedCompany?.name || "tu empresa"}...
            </div>
          )}

          {!loading && !hasRecordResults && filteredModules.length === 0 && (
            <CommandEmpty>No se encontraron operaciones ni módulos para &ldquo;{query}&rdquo;.</CommandEmpty>
          )}

          {results.sales.length > 0 && (
            <CommandGroup heading="Ventas y Expedientes">
              {results.sales.map((sale) => (
                <CommandItem
                  key={`sale-${sale.id}`}
                  value={`sale ${sale.sale_number ?? ""} ${sale.entity_name} ${sale.entity_ruc} ${sale.ocam ?? ""} ${sale.exp_siaf ?? ""}`}
                  onSelect={() => openDossier(sale.id)}
                >
                  <Package className="mr-2 h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {sale.sale_number || `#${sale.id.slice(0, 8)}`} · {sale.entity_name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate font-mono">
                      RUC {sale.entity_ruc}
                      {sale.ocam ? ` · OCAM ${sale.ocam}` : ""}
                      {sale.exp_siaf ? ` · SIAF ${sale.exp_siaf}` : ""}
                      {sale.sale_status ? ` · ${getSaleStatusLabel(sale.sale_status)}` : ""}
                    </p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {results.deliveries.length > 0 && (
            <CommandGroup heading="Entregas y Guías">
              {results.deliveries.map((delivery) => (
                <CommandItem
                  key={`delivery-${delivery.id}`}
                  value={`delivery ${delivery.tracking_number ?? ""} ${delivery.sales?.entity_name ?? ""} ${delivery.sales?.sale_number ?? ""}`}
                  onSelect={() => openDossier(delivery.sale_id)}
                >
                  <Truck className="mr-2 h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      Guía {delivery.tracking_number || "sin número"} · {delivery.sales?.entity_name || "Venta"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {getDeliveryStatusLabel(delivery.delivery_status)}
                      {delivery.sales?.sale_number ? ` · ${delivery.sales.sale_number}` : ""}
                    </p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {results.serials.length > 0 && (
            <CommandGroup heading="Series y Productos">
              {results.serials.map((serial) => (
                <CommandItem
                  key={`serial-${serial.id}`}
                  value={`serial ${serial.serial_number} ${serial.product_code} ${serial.product_name}`}
                  onSelect={() => {
                    setOpen(false)
                    setSerialTraceId(serial.id)
                    setSerialTraceOpen(true)
                  }}
                >
                  <Barcode className="mr-2 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate font-mono">{serial.serial_number}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {serial.product_name} ({serial.product_code}) · Rastrear lote, garantía y soporte
                    </p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {results.quotations.length > 0 && (
            <CommandGroup heading="Cotizaciones">
              {results.quotations.map((q) => (
                <CommandItem
                  key={`q-${q.id}`}
                  value={`quotation ${q.quotation_number ?? ""} ${q.entity_name} ${q.entity_ruc}`}
                  onSelect={() => navigate("/quotations")}
                >
                  <Receipt className="mr-2 h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {q.quotation_number || "Sin número"} · {q.entity_name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate font-mono">
                      RUC {q.entity_ruc} {q.status ? `· ${q.status}` : ""}
                    </p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {results.documents.length > 0 && (
            <CommandGroup heading="Documentos">
              {results.documents.map((doc) => (
                <CommandItem
                  key={`doc-${doc.id}`}
                  value={`document ${doc.document_number} ${doc.title}`}
                  onSelect={() => navigate(`/documents/${doc.id}`)}
                >
                  <FileText className="mr-2 h-4 w-4 text-slate-600 dark:text-slate-400" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{doc.title}</p>
                    <p className="text-xs text-muted-foreground font-mono truncate">{doc.document_number}</p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {hasRecordResults && filteredModules.length > 0 && <CommandSeparator />}

          {filteredModules.length > 0 && (
            <CommandGroup heading="Módulos y Navegación Rápida">
              {filteredModules.map((mod) => (
                <CommandItem
                  key={mod.id}
                  value={`module ${mod.label} ${mod.description} ${mod.keywords.join(" ")}`}
                  onSelect={() => navigate(mod.href)}
                >
                  <ArrowRight className="mr-2 h-4 w-4 text-muted-foreground" />
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-medium">{mod.label}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{mod.description}</span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>

      <OperationDossierDialog
        saleId={dossierSaleId}
        open={dossierOpen}
        onOpenChange={setDossierOpen}
      />

      <SerialTraceDialog
        serialOrId={serialTraceId}
        companyId={companyId}
        open={serialTraceOpen}
        onOpenChange={setSerialTraceOpen}
        onOpenDossier={(saleId) => {
          setDossierSaleId(saleId)
          setDossierOpen(true)
        }}
      />
    </>
  )
}
