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
    <div className="space-y-6">
      {/* Estado de Google Maps */}
      {mapsError && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-red-700">
              <AlertCircle className="h-5 w-5" />
              <span className="font-medium">Error con Google Maps:</span>
              <span>{mapsError}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Configuración de Ruta */}
      <Card className="bg-gradient-to-br from-white to-slate-50/50 border-slate-200 shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Route className="h-5 w-5" />
            Planificador de Ruta
          </CardTitle>
          <CardDescription className="text-slate-600">
            Calcula la ruta óptima para la entrega de esta cotización
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Origen y Destino */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="route-origin" className="text-slate-700">
                Origen
              </Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-3 h-4 w-4 text-green-500" />
                <Input
                  id="route-origin"
                  value={origin}
                  onChange={handleOriginChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Dirección de origen..."
                  className="pl-10 border-slate-200 focus:border-slate-400"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="route-destination" className="text-slate-700">
                Destino
              </Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-3 h-4 w-4 text-red-500" />
                <Input
                  id="route-destination"
                  value={destination}
                  onChange={handleDestinationChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Dirección de destino..."
                  className="pl-10 border-slate-200 focus:border-slate-400"
                />
              </div>
            </div>
          </div>

          {/* Opciones de Ruta */}
          <div className="flex gap-6">
            <div className="flex items-center space-x-2">
              <Switch id="avoid-tolls" checked={avoidTolls} onCheckedChange={setAvoidTolls} />
              <Label htmlFor="avoid-tolls" className="text-slate-700">
                Evitar peajes
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch id="avoid-highways" checked={avoidHighways} onCheckedChange={setAvoidHighways} />
              <Label htmlFor="avoid-highways" className="text-slate-700">
                Evitar autopistas
              </Label>
            </div>
          </div>

          {/* Botón Calcular */}
          <Button
            type="button"
            onClick={handleCalculateRoute}
            disabled={loading || saving || !mapsLoaded || !!mapsError}
            className="w-full bg-gradient-to-r from-slate-600 to-slate-700 hover:from-slate-700 hover:to-slate-800"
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

          {/* Estado de carga */}
          {!mapsLoaded && !mapsError && (
            <div className="text-center text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
              <p>Cargando Google Maps...</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mapa */}
      <Card className="bg-gradient-to-br from-white to-slate-50/50 border-slate-200 shadow-lg">
        <CardHeader>
          <CardTitle className="text-slate-800">Mapa de Ruta</CardTitle>
        </CardHeader>
        <CardContent className="relative">
          <div
            ref={mapRef}
            className="w-full h-96 rounded-lg border border-slate-200 bg-slate-100"
            style={{ minHeight: "400px" }}
          />
          {!mapsLoaded && !mapsError && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-100 rounded-lg">
              <div className="text-center">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-slate-600" />
                <p className="text-slate-600">Cargando Google Maps...</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Información de Ruta */}
      {routeInfo && (
        <Card className="bg-gradient-to-br from-white to-slate-50/50 border-slate-200 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-slate-800">
              <span>Información de Ruta</span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => window.open(routeInfo.googleMapsUrl, "_blank")}
                  className="border-slate-200 hover:bg-slate-100"
                >
                  <ExternalLink className="h-4 w-4 mr-1" />
                  Ver en Maps
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveRoute}
                  disabled={saving || readOnly || loading}
                  className="bg-gradient-to-r from-slate-600 to-slate-700 hover:from-slate-700 hover:to-slate-800"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-1" />
                      Guardar Ruta
                    </>
                  )}
                </Button>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-lg border border-blue-200">
                <Route className="h-10 w-10 text-blue-600" />
                <div>
                  <p className="text-sm text-slate-600">Distancia Total</p>
                  <p className="text-xl font-bold text-blue-600">{formatDistance(routeInfo.distance.value)}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-4 bg-green-50 rounded-lg border border-green-200">
                <Clock className="h-10 w-10 text-green-600" />
                <div>
                  <p className="text-sm text-slate-600">Duración Estimada</p>
                  <p className="text-xl font-bold text-green-600">{formatDuration(routeInfo.duration.value)}</p>
                </div>
              </div>
            </div>

            <Separator className="my-4" />

            <div className="space-y-3">
              <div>
                <Label className="text-sm font-medium text-slate-600">Origen</Label>
                <p className="text-sm text-slate-700 bg-slate-50 p-2 rounded border border-slate-200">
                  {routeInfo.origin}
                </p>
              </div>
              <div>
                <Label className="text-sm font-medium text-slate-600">Destino</Label>
                <p className="text-sm text-slate-700 bg-slate-50 p-2 rounded border border-slate-200">
                  {routeInfo.destination}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
