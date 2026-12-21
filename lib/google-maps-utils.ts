// ============================================================================
// UTILIDADES PARA GOOGLE MAPS - VERSIÓN SIMPLIFICADA Y FUNCIONAL
// Funciones para integración con Google Maps API
// ============================================================================

export interface RouteInfo {
  origin: string
  destination: string
  distance: {
    text: string
    value: number // en metros
  }
  duration: {
    text: string
    value: number // en segundos
  }
  polyline: string
  googleMapsUrl: string
}

export interface RouteRequest {
  origin: string
  destination: string
  travelMode?: "DRIVING" | "WALKING" | "TRANSIT" | "BICYCLING"
  avoidTolls?: boolean
  avoidHighways?: boolean
}

let googleMapsPromise: Promise<void> | null = null

export async function calculateRoute(request: RouteRequest) {
  if (!isGoogleMapsAvailable()) throw new Error("Google Maps API no está cargada")
  const maps = window.google.maps
  const result = await new maps.DirectionsService().route({
    origin: request.origin,
    destination: request.destination,
    travelMode: maps.TravelMode[request.travelMode || "DRIVING"],
    avoidTolls: request.avoidTolls || false,
    avoidHighways: request.avoidHighways || false,
    unitSystem: maps.UnitSystem.METRIC,
    region: "PE",
  })
  const route = result.routes[0]
  const leg = route?.legs[0]
  if (!leg?.distance || !leg.duration) throw new Error("La ruta no incluye distancia y duración")
  const info: RouteInfo = {
    origin: request.origin,
    destination: request.destination,
    distance: leg.distance,
    duration: leg.duration,
    polyline: route.overview_polyline,
    googleMapsUrl: generateGoogleMapsUrl(request.origin, request.destination),
  }
  return { info, result }
}

// Función para generar URL de Google Maps
export function generateGoogleMapsUrl(origin: string, destination: string): string {
  const baseUrl = "https://www.google.com/maps/dir/"
  const encodedOrigin = encodeURIComponent(origin)
  const encodedDestination = encodeURIComponent(destination)
  return `${baseUrl}${encodedOrigin}/${encodedDestination}`
}

// Función para formatear duración
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds / 60)
  const hours = Math.floor(total / 60)
  const minutes = total % 60

  if (hours > 0) {
    return `${hours}h ${minutes}min`
  }
  return `${minutes}min`
}

// Función para formatear distancia
export function formatDistance(meters: number): string {
  const km = meters / 1000
  if (km >= 1) {
    return `${km.toFixed(2)} km`
  }
  return `${meters} m`
}

export function isGoogleMapsAvailable(): boolean {
  return typeof window !== "undefined" && !!window.google?.maps?.DirectionsService && !!window.google.maps.Map
}

export function loadGoogleMapsAPI(apiKey: string): Promise<void> {
  if (isGoogleMapsAvailable()) return Promise.resolve()
  if (googleMapsPromise) return googleMapsPromise
  googleMapsPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script")
    const target = window as Window & { atlasMapsReady?: () => void }
    const finish = () => {
      clearTimeout(timeout)
      delete target.atlasMapsReady
      if (isGoogleMapsAvailable()) resolve()
      else {
        script.remove()
        googleMapsPromise = null
        reject(new Error("No se pudo cargar Google Maps"))
      }
    }
    const timeout = setTimeout(finish, 20000)
    target.atlasMapsReady = finish
    script.src = "https://maps.googleapis.com/maps/api/js?" + new URLSearchParams({
      key: apiKey, libraries: "places,geometry", language: "es", region: "PE", loading: "async", callback: "atlasMapsReady",
    })
    script.async = true
    script.onerror = finish
    document.head.appendChild(script)
  })
  return googleMapsPromise
}
