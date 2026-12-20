import { supabase } from "./supabase"

// Incrustar los píxeles antes de que html2canvas clone el documento.
// Una URL firmada puede caducar o redirigir a un origen distinto durante la captura.
export async function loadLetterSignature(url?: string | null): Promise<string | null> {
  if (!url) return null
  const prefix = "/api/files/documents/firmas/"
  try {
    let imageUrl = url
    let objectUrl: string | undefined
    if (url.startsWith(prefix)) {
      const name = url.slice(prefix.length)
      if (!/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(name)) throw new Error()
      const { data, error } = await supabase.storage.from("documents").download("firmas/" + name)
      if (error || !data) throw new Error()
      objectUrl = URL.createObjectURL(data)
      imageUrl = objectUrl
    }
    try {
      const image = new Image()
      image.crossOrigin = "anonymous"
      image.src = imageUrl
      await image.decode()
      const canvas = document.createElement("canvas")
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext("2d")
      if (!context || !canvas.width || !canvas.height) throw new Error()
      context.drawImage(image, 0, 0)
      const png = canvas.toDataURL("image/png")
      if (!png.startsWith("data:image/png;base64,")) throw new Error()
      return png
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  } catch {
    throw new Error("No se pudo cargar la firma configurada. Revisa la imagen y tus permisos antes de generar el PDF.")
  }
}
