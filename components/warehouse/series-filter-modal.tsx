"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { AlertCircle } from "lucide-react"

interface SeriesFilterModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  totalSeries: number
  onApplyFilter: (filteredSerials: string[]) => void
  allSerials: string[]
}

export function SeriesFilterModal({
  open,
  onOpenChange,
  totalSeries,
  onApplyFilter,
  allSerials,
}: SeriesFilterModalProps) {
  const [filterMode, setFilterMode] = useState<"all" | "range" | "specific">("all")
  const [startSeries, setStartSeries] = useState("")
  const [endSeries, setEndSeries] = useState("")
  const [specificSeriesInput, setSpecificSeriesInput] = useState("")
  const [selectedCount, setSelectedCount] = useState(totalSeries)

  const getFilteredSerials = (mode: string) => {
    let filtered: string[] = []

    if (mode === "all") {
      filtered = allSerials
    } else if (mode === "range") {
      const start = startSeries.trim()
      const end = endSeries.trim()

      if (!start || !end) return []

      const startNumeric = start.match(/(\d+)$/) ? Number.parseInt(start.match(/(\d+)$/)![1], 10) : Number.NaN
      const endNumeric = end.match(/(\d+)$/) ? Number.parseInt(end.match(/(\d+)$/)![1], 10) : Number.NaN

      if (isNaN(startNumeric) || isNaN(endNumeric)) return []

      filtered = allSerials.filter((serial) => {
        const numericSuffix = serial.match(/(\d+)$/) ? Number.parseInt(serial.match(/(\d+)$/)![1], 10) : Number.NaN
        if (isNaN(numericSuffix)) return false
        return numericSuffix >= startNumeric && numericSuffix <= endNumeric
      })
    } else if (mode === "specific") {
      const specificList = specificSeriesInput
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0)

      if (specificList.length === 0) return []

      const specificNumerics = new Set<number>()
      specificList.forEach((spec) => {
        if (spec.match(/^\d+$/)) {
          specificNumerics.add(Number.parseInt(spec, 10))
        } else {
          const numeric = spec.match(/(\d+)$/) ? Number.parseInt(spec.match(/(\d+)$/)![1], 10) : Number.NaN
          if (!isNaN(numeric)) specificNumerics.add(numeric)
        }
      })

      filtered = allSerials.filter((serial) => {
        const serialNumeric = serial.match(/(\d+)$/) ? Number.parseInt(serial.match(/(\d+)$/)![1], 10) : Number.NaN
        return !isNaN(serialNumeric) && specificNumerics.has(serialNumeric)
      })
    }

    return filtered
  }

  useEffect(() => {
    const filtered = getFilteredSerials(filterMode)
    setSelectedCount(filtered.length)
  }, [filterMode, startSeries, endSeries, specificSeriesInput, allSerials])

  const handleFilterModeChange = (mode: string) => {
    setFilterMode(mode as any)
  }

  const handleSpecificSeriesChange = (value: string) => {
    setSpecificSeriesInput(value)
  }

  const handleStartSeriesChange = (value: string) => {
    setStartSeries(value)
  }

  const handleEndSeriesChange = (value: string) => {
    setEndSeries(value)
  }

  const handleApplyFilter = () => {
    const filtered = getFilteredSerials(filterMode)
    onApplyFilter(filtered)
    onOpenChange(false)
  }

  const handleSelectAll = () => {
    handleFilterModeChange("all")
  }

  const handleClear = () => {
    setStartSeries("")
    setEndSeries("")
    setSpecificSeriesInput("")
    setFilterMode("all")
  }

  const previewMatches = getFilteredSerials(filterMode)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-dialog sm:max-w-xl">
        <DialogHeader className="atlas-dialog-header">
          <DialogTitle>Filtrar Series</DialogTitle>
          <DialogDescription>
            Total de series disponibles: <span className="font-semibold tabular-nums text-foreground">{totalSeries}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="atlas-dialog-body space-y-4">
          <Tabs value={filterMode} onValueChange={handleFilterModeChange} className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="all">Todas</TabsTrigger>
              <TabsTrigger value="range">Rango</TabsTrigger>
              <TabsTrigger value="specific">Específicas</TabsTrigger>
            </TabsList>

            <TabsContent value="all" className="mt-4">
              <div className="bg-accent/55 border border-primary/20 rounded-xl p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-sm text-foreground">Generar todas las series</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Se generarán <span className="tabular-nums font-medium">{totalSeries}</span> etiquetas.
                  </p>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="range" className="mt-4 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="series-start">Serie de inicio (ej: 0001 o ARMHCAL-047-251113-1-1)</Label>
                <Input
                  id="series-start"
                  placeholder="0001"
                  value={startSeries}
                  onChange={(e) => handleStartSeriesChange(e.target.value)}
                  className="font-mono text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="series-end">Serie final (ej: 0100 o ARMHCAL-047-251113-1-100)</Label>
                <Input
                  id="series-end"
                  placeholder="0100"
                  value={endSeries}
                  onChange={(e) => handleEndSeriesChange(e.target.value)}
                  className="font-mono text-sm"
                />
              </div>
              {startSeries && endSeries && selectedCount > 0 && (
                <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-3">
                  <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                    Se generarán {selectedCount} etiquetas
                  </p>
                </div>
              )}
            </TabsContent>

            <TabsContent value="specific" className="mt-4 space-y-2">
              <Label htmlFor="specific-series">Series específicas (separadas por comas)</Label>
              <p className="text-xs text-muted-foreground">
                Ej: 0001, 0050, ARMHCAL-047-251113-1-100, ARMHCAL-047-251113-1-6210
              </p>
              <Textarea
                id="specific-series"
                placeholder="0001, 0050, 0100, 6210"
                value={specificSeriesInput}
                onChange={(e) => handleSpecificSeriesChange(e.target.value)}
                rows={4}
                className="text-xs font-mono"
              />
              {specificSeriesInput.trim().length > 0 && (
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-foreground tabular-nums">
                      Series encontradas: {previewMatches.length}
                    </p>
                    {previewMatches.length > 0 && (
                      <Badge variant="secondary" className="text-xs tabular-nums">
                        {previewMatches.length} coincidencias
                      </Badge>
                    )}
                  </div>
                  <div className="max-h-32 overflow-y-auto bg-muted/40 border border-border rounded-xl p-2 space-y-1">
                    {previewMatches.length > 0 ? (
                      previewMatches.slice(0, 10).map((match, idx) => (
                        <div key={idx} className="text-xs font-mono bg-card border border-border rounded-lg px-2 py-1 truncate">
                          {match}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-muted-foreground p-2">
                        No se encontraron coincidencias. Revisa el formato de entrada.
                      </p>
                    )}
                    {previewMatches.length > 10 && (
                      <p className="text-xs text-muted-foreground p-1.5 tabular-nums">
                        ... y {previewMatches.length - 10} más
                      </p>
                    )}
                  </div>
                </div>
              )}
            </TabsContent>
          </Tabs>

          <div className="bg-muted/40 border border-border rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Etiquetas a generar</p>
              <p className="text-2xl font-bold tabular-nums text-primary">{selectedCount}</p>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">de {totalSeries} disponibles</p>
          </div>
        </div>

        <DialogFooter className="atlas-dialog-footer flex-col-reverse sm:flex-row sm:justify-between gap-2 sm:space-x-0">
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleClear}>
              Limpiar
            </Button>
            <Button variant="outline" size="sm" onClick={handleSelectAll}>
              Todas
            </Button>
          </div>
          <Button size="sm" onClick={handleApplyFilter} disabled={selectedCount === 0}>
            {selectedCount === 0 ? "Selecciona series" : `Aplicar Filtro (${selectedCount})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}