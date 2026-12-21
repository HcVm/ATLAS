"use client"

import type React from "react"

import { useState, useEffect, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { MapPin, Navigation, Clock, Route, ExternalLink, Save, Loader2, AlertCircle } from "lucide-react"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import {
  calculateRoute,
  loadGoogleMapsAPI,
  formatDuration,
  formatDistance,
  isGoogleMapsAvailable,
  type RouteInfo,
} from "@/lib/google-maps-utils"

export type SavedRoute = {
  route_origin_address: string
  route_destination_address: string
  route_distance_km: number
  route_duration_minutes: number
  route_google_maps_url: string
  route_created_at: string
  route_created_by: string
}

interface RoutePlannerProps {
  quotationId: string
  initialOrigin?: string
  initialDestination?: string
  onRouteSaved?: (id: string, route: SavedRoute) => void
  readOnly?: boolean
}

export default function RoutePlanner({
  quotationId,
  initialOrigin = "",
  initialDestination = "",
  onRouteSaved,
  readOnly = false,
}: RoutePlannerProps) {
  const { user } = useAuth()
  const [origin, setOrigin] = useState(initialOrigin)
  const [destination, setDestination] = useState(initialDestination)
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [mapsLoaded, setMapsLoaded] = useState(false)
  const [mapsError, setMapsError] = useState<string | null>(null)
  const [avoidTolls, setAvoidTolls] = useState(false)
  const [avoidHighways, setAvoidHighways] = useState(false)

  // Referencias que persisten entre renders
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<google.maps.Map | null>(null)
  const directionsRenderer = useRef<google.maps.DirectionsRenderer | null>(null)
  const calculation = useRef(0)
  const pending = useRef(false)
  useEffect(() => {
    calculation.current++
    pending.current = false
    setLoading(false)
    setRouteInfo(null)
    directionsRenderer.current?.set("directions", null)
  }, [origin, destination, avoidTolls, avoidHighways])

  // Inicializar mapa
  const initializeMap = useCallback(() => {

    if (!mapRef.current) {
      console.error("❌ Referencia del mapa no disponible")
      return
    }

    if (!isGoogleMapsAvailable()) {
      console.error("❌ Google Maps no disponible")
      return
    }

    // Evitar reinicializar si ya existe
    if (mapInstance.current) {
      return
    }

    try {
      mapInstance.current = new window.google.maps.Map(mapRef.current, {
        center: { lat: -12.0464, lng: -77.0428 }, // Lima, Perú
        zoom: 6,
        mapTypeControl: true,
        streetViewControl: false,
        fullscreenControl: true,
      })

      directionsRenderer.current = new window.google.maps.DirectionsRenderer({
        draggable: false,
      })

      directionsRenderer.current.setMap(mapInstance.current)
    } catch (error) {
      console.error("💥 Error inicializando mapa:", error)
      setMapsError("Error inicializando el mapa")
      toast.error("Error inicializando el mapa")
    }
  }, [])

  useEffect(() => {
    let active = true
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    if (!apiKey && !isGoogleMapsAvailable()) {
      setMapsError("API Key de Google Maps no configurada en las variables de entorno")
      return
    }
    loadGoogleMapsAPI(apiKey ?? "").then(() => {
      if (!active) return
      setMapsLoaded(true)
      initializeMap()
    }).catch(error => {
      if (active) setMapsError(error.message)
    })
    return () => {
      active = false
      calculation.current++
      directionsRenderer.current?.setMap(null)
      directionsRenderer.current = null
      mapInstance.current = null
    }
  }, [initializeMap])

  // Calcular ruta
  const handleCalculateRoute = useCallback(
    async (e?: React.MouseEvent) => {
      // Prevenir propagación del evento
      if (e) {
        e.preventDefault()
        e.stopPropagation()
      }


      if (!origin.trim() || !destination.trim()) {
        toast.error("Por favor ingresa origen y destino")
        return
      }

      if (!mapsLoaded || !isGoogleMapsAvailable()) {
        toast.error("Google Maps aún no está cargado")
        return
      }

      if (pending.current || saving) return
      pending.current = true
      const ticket = ++calculation.current
      setLoading(true)
      try {
        const routeResult = await calculateRoute({
          origin: origin.trim(),
          destination: destination.trim(),
          travelMode: "DRIVING",
          avoidTolls,
          avoidHighways,
        })

        if (ticket !== calculation.current) return
        setRouteInfo(routeResult.info)
        directionsRenderer.current?.setDirections(routeResult.result)
        toast.success("Ruta calculada exitosamente")
      } catch {
        if (ticket === calculation.current) toast.error("No se pudo calcular la ruta")
      } finally {
        if (ticket === calculation.current) {
          pending.current = false
          setLoading(false)
        }
      }
    },
    [origin, destination, mapsLoaded, avoidTolls, avoidHighways, saving],
  )

  // Guardar información de ruta
  const handleSaveRoute = useCallback(
    async (e?: React.MouseEvent) => {
      // Prevenir propagación del evento
      if (e) {
        e.preventDefault()
        e.stopPropagation()
      }


      if (readOnly || saving) return
      if (!routeInfo || !user) {
        toast.error("No hay información de ruta para guardar")
        return
      }

      setSaving(true)
      try {
        const routeData = {
          route_origin_address: routeInfo.origin,
          route_destination_address: routeInfo.destination,
          route_distance_km: Number((routeInfo.distance.value / 1000).toFixed(2)),
          route_duration_minutes: Math.round(routeInfo.duration.value / 60),
          route_google_maps_url: routeInfo.googleMapsUrl,
          route_created_at: new Date().toISOString(),
          route_created_by: user.id,
        }

        const { error } = await supabase.from("quotations").update(routeData).eq("id", quotationId).select("id").single()
        if (error) throw error
        toast.success("Información de ruta guardada exitosamente")
        onRouteSaved?.(quotationId, routeData)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Error al guardar la ruta")

      } finally {
        setSaving(false)
      }
    },
    [routeInfo, user, quotationId, onRouteSaved, readOnly, saving],
  )

  // Manejar cambios en inputs sin causar re-renders
  const handleOriginChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setOrigin(e.target.value)
  }, [])

  const handleDestinationChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setDestination(e.target.value)
  }, [])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault()
        e.stopPropagation()
        handleCalculateRoute()
      }
    },
    [handleCalculateRoute],
  )

  return (
    <div className="space-y-5">
      {/* Estado de Google Maps */}
      {mapsError && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
          <div className="flex items-start gap-2.5 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Error con Google Maps:</span>{" "}
              <span>{mapsError}</span>
            </div>
          </div>
        </div>
      )}

      {/* Configuración de Ruta */}
      <Card className="rounded-2xl border border-border bg-card shadow-none">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Route className="h-4 w-4 text-[#F49050]" />
            Planificador de ruta
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Calcula la ruta óptima para la entrega de esta cotización
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Origen y Destino */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="route-origin" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Origen
              </Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-500" />
                <Input
                  id="route-origin"
                  value={origin}
                  onChange={handleOriginChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Dirección de origen..."
                  className="pl-10"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="route-destination" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Destino
              </Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#F49050]" />
                <Input
                  id="route-destination"
                  value={destination}
                  onChange={handleDestinationChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Dirección de destino..."
                  className="pl-10"
                />
              </div>
            </div>
          </div>

          {/* Opciones y acción principal */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center space-x-2">
                <Switch id="avoid-tolls" checked={avoidTolls} onCheckedChange={setAvoidTolls} />
                <Label htmlFor="avoid-tolls" className="text-sm text-foreground cursor-pointer">
                  Evitar peajes
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Switch id="avoid-highways" checked={avoidHighways} onCheckedChange={setAvoidHighways} />
                <Label htmlFor="avoid-highways" className="text-sm text-foreground cursor-pointer">
                  Evitar autopistas
                </Label>
              </div>
            </div>

            <Button
              type="button"
              onClick={handleCalculateRoute}
              disabled={loading || saving || !mapsLoaded || !!mapsError}
              className="w-full sm:w-auto"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Calculando ruta...
                </>
              ) : (
                <>
                  <Navigation className="mr-2 h-4 w-4" />
                  Calcular Ruta
                </>
              )}
            </Button>
          </div>

          {/* Estado de carga */}
          {!mapsLoaded && !mapsError && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-muted/40 py-2.5 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Cargando Google Maps...</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Resumen de Ruta Calculada */}
      {routeInfo && (
        <Card className="rounded-2xl border border-border bg-card shadow-none">
          <CardHeader className="pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-semibold text-foreground">Resumen de ruta</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Distancia y tiempo estimado para el recorrido seleccionado
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => window.open(routeInfo.googleMapsUrl, "_blank")}
                >
                  <ExternalLink className="h-4 w-4 mr-1.5" />
                  Ver en Maps
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveRoute}
                  disabled={saving || readOnly || loading}
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-1.5" />
                      Guardar Ruta
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-muted/40 p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  <span className="h-2 w-2 rounded-full bg-[#F49050]" />
                  Distancia total
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Route className="h-4 w-4 text-muted-foreground" />
                  <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
                    {formatDistance(routeInfo.distance.value)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/40 p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Duración estimada
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
                    {formatDuration(routeInfo.duration.value)}
                  </p>
                </div>
              </div>
            </div>

            <Separator />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Origen
                </p>
                <p className="mt-1 text-sm text-foreground">{routeInfo.origin}</p>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F49050]" />
                  Destino
                </p>
                <p className="mt-1 text-sm text-foreground">{routeInfo.destination}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Mapa */}
      <Card className="rounded-2xl border border-border bg-card shadow-none overflow-hidden">
        <CardHeader className="pb-3 border-b border-border">
          <CardTitle className="text-base font-semibold text-foreground">Mapa de ruta</CardTitle>
        </CardHeader>
        <CardContent className="relative p-4">
          <div
            ref={mapRef}
            className="w-full h-96 rounded-xl border border-border bg-muted/40"
            style={{ minHeight: "400px" }}
          />
          {!mapsLoaded && !mapsError && (
            <div className="absolute inset-4 flex items-center justify-center bg-muted/40 rounded-xl">
              <div className="text-center">
                <Loader2 className="h-7 w-7 animate-spin mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Cargando Google Maps...</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
