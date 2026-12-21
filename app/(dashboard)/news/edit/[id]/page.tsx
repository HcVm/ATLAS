"use client"

import type React from "react"

import { useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, FileUp, Save, ImageIcon, Trash2, Loader2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { v4 as uuidv4 } from "uuid"
import Image from "next/image"
import { processImage, validateImageFile, calculateCompressionRatio, formatFileSize } from "@/lib/image-utils"

export default function EditNewsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { user } = useAuth()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [compressionInfo, setCompressionInfo] = useState<{
    originalSize: number
    compressedSize: number
    ratio: number
  } | null>(null)
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    published: false,
    image_url: "",
  })

  useEffect(() => {
    if (!user || (user.role !== "admin" && user.role !== "supervisor")) return
    let current = true
    setLoading(true)
    setUnavailable(false)
    async function fetchNewsItem() {
      try {
        const { data, error } = await supabase.from("news").select("*").eq("id", id).single()
        if (!current) return
        if (error || !data) {
          setUnavailable(true)
          return
        }
        setFormData({
          title: data.title,
          content: data.content,
          published: data.published ?? false,
          image_url: data.image_url ?? "",
        })
        setImagePreview(data.image_url ?? null)
      } catch {
        if (current) setUnavailable(true)
      } finally {
        if (current) setLoading(false)
      }
    }
    void fetchNewsItem()
    return () => { current = false }
  }, [user?.id, user?.role, id])

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const validation = validateImageFile(file)
    if (!validation.valid) {
      setError(validation.error || "Error de validación")
      return
    }

    setProcessing(true)
    setCompressionInfo(null)
    setError("")

    try {
      const { blob, fileName } = await processImage(file, {
        maxWidth: 1200,
        maxHeight: 800,
        quality: 0.85,
        format: "webp",
      })

      const originalSize = file.size
      const compressedSize = blob.size
      const ratio = calculateCompressionRatio(originalSize, compressedSize)

      setCompressionInfo({
        originalSize,
        compressedSize,
        ratio,
      })

      const processedFile = new File([blob], fileName, { type: "image/webp" })
      setImageFile(processedFile)

      const previewUrl = URL.createObjectURL(blob)
      setImagePreview(previewUrl)

      if (ratio > 0) {
        setSuccess(
          `Imagen optimizada: ${formatFileSize(originalSize)} → ${formatFileSize(compressedSize)} (${ratio}% menos)`,
        )
      }
    } catch (error: any) {
      console.error("Error processing image:", error)
      setError("Error al procesar la imagen: " + error.message)
      setCompressionInfo(null)
    } finally {
      setProcessing(false)
    }
  }

  const handleRemoveImage = () => {
    setImageFile(null)
    setImagePreview(null)
    setCompressionInfo(null)
    setFormData({ ...formData, image_url: "" })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError("")
    setSuccess("")

    try {
      if (!user) {
        throw new Error("Usuario no autenticado")
      }

      if (!formData.title || !formData.content) {
        throw new Error("Por favor completa los campos requeridos")
      }

      let imageUrl = formData.image_url

      if (imageFile) {
        const fileName = `${uuidv4()}.webp`
        const filePath = `news/${fileName}`

        const { error: uploadError, data: uploadData } = await supabase.storage
          .from("images")
          .upload(filePath, imageFile, {
            cacheControl: "3600",
            contentType: "image/webp",
          })

        if (uploadError) {
          throw new Error(`Error al subir la imagen: ${uploadError.message}`)
        }

        const { data: urlData } = supabase.storage.from("images").getPublicUrl(filePath)
        imageUrl = urlData.publicUrl
      }

      const { data, error } = await supabase
        .from("news")
        .update({
          title: formData.title,
          content: formData.content,
          image_url: imageUrl,
          published: formData.published,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()

      if (error) throw new Error(`Error al actualizar la noticia: ${error.message}`)

      setSuccess("Noticia actualizada exitosamente")
      setTimeout(() => {
        router.push("/news")
      }, 2000)
    } catch (error: any) {
      setError(error.message)
    } finally {
      setSaving(false)
    }
  }

  if (user?.role !== "admin" && user?.role !== "supervisor") {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <h1 className="atlas-heading">Acceso Denegado</h1>
          <CardDescription>No tienes permisos para acceder a esta página.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button variant="outline" onClick={() => router.push("/news")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Noticias
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (unavailable) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <h1 className="atlas-heading">Noticia no disponible</h1>
          <CardDescription>No se pudo abrir la noticia. Comprueba tu conexión y el acceso al borrador.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => router.push("/news")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Noticias
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => router.push("/news")}
            className="text-muted-foreground hover:text-foreground -ml-2"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Noticias
          </Button>
          <div>
            <h1 className="atlas-heading">Editar Noticia<span className="text-coral" aria-hidden="true">.</span></h1>
            <p className="text-muted-foreground">Actualiza el contenido, la portada y la visibilidad de la publicación</p>
          </div>
        </div>
        {!loading && (
          <Badge variant={formData.published ? "default" : "secondary"}>
            {formData.published ? "Publicado" : "Borrador"}
          </Badge>
        )}
      </div>

      {loading ? (
        <Card className="mx-auto max-w-md">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="mt-4 text-sm text-muted-foreground">Cargando noticia...</p>
          </CardContent>
        </Card>
      ) : (
        <div className="atlas-editor">
          <Card>
            <CardHeader>
              <CardTitle>Información de la Noticia</CardTitle>
              <CardDescription>Edita el titular, el cuerpo y la imagen de portada</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                {success && (
                  <Alert className="border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200">
                    <AlertDescription>{success}</AlertDescription>
                  </Alert>
                )}

                <div className="space-y-2">
                  <Label htmlFor="title">Título de la Noticia</Label>
                  <Input
                    id="title"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    required
                    disabled={saving}
                    className="h-11"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="content">Contenido</Label>
                  <Textarea
                    id="content"
                    value={formData.content}
                    onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                    disabled={saving}
                    rows={9}
                    required
                    className="min-h-[220px]"
                  />
                </div>

                <div className="space-y-2.5">
                  <Label htmlFor="image-upload">Imagen de Portada</Label>
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border bg-muted/40 p-4">
                    <Button type="button" variant="outline" size="sm" asChild disabled={saving || processing}>
                      <label htmlFor="image-upload" className="cursor-pointer">
                        <FileUp className="h-4 w-4 mr-2" />
                        {processing ? "Procesando..." : imagePreview ? "Cambiar imagen" : "Subir imagen"}
                        <input
                          id="image-upload"
                          name="image-upload"
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={handleImageChange}
                          disabled={saving || processing}
                        />
                      </label>
                    </Button>
                    {imagePreview && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={handleRemoveImage}
                        disabled={processing || saving}
                      >
                        <Trash2 className="h-4 w-4 mr-1.5" />
                        Quitar imagen
                      </Button>
                    )}
                    <span className="text-xs text-muted-foreground">Se optimiza automáticamente en WebP.</span>
                  </div>
                  {compressionInfo && (
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                      <p className="font-semibold">Imagen optimizada</p>
                      <p>
                        {formatFileSize(compressionInfo.originalSize)} → {formatFileSize(compressionInfo.compressedSize)} ({compressionInfo.ratio}% de ahorro)
                      </p>
                    </div>
                  )}
                  {processing && (
                    <div className="flex items-center text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Optimizando imagen...
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/40 p-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="published" className="text-sm font-semibold">Publicar noticia</Label>
                    <p className="text-xs text-muted-foreground">
                      {formData.published
                        ? "Visible para todo el equipo en el tablero y noticias."
                        : "Guardada como borrador; visible solo para editores."}
                    </p>
                  </div>
                  <Switch
                    id="published"
                    checked={formData.published}
                    onCheckedChange={(checked) => setFormData({ ...formData, published: checked })}
                    disabled={saving}
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 border-t border-border pt-5">
                  <Button type="button" variant="outline" onClick={() => router.push("/news")} disabled={saving}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={saving || processing}>
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Guardando...
                      </>
                    ) : processing ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Procesando...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4 mr-2" />
                        Guardar Cambios
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle className="text-base">Vista Previa</CardTitle>
              <CardDescription>Así se presentará la noticia al equipo</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="w-full overflow-hidden rounded-xl border border-border bg-background">
                {imagePreview ? (
                  <div className="relative aspect-[16/9] w-full bg-muted overflow-hidden">
                    <Image
                      src={imagePreview || "/placeholder.svg"}
                      alt="Vista previa"
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, 40vw"
                    />
                  </div>
                ) : (
                  <div className="aspect-[16/9] bg-muted flex items-center justify-center">
                    <ImageIcon className="h-10 w-10 text-muted-foreground" />
                  </div>
                )}
                <div className="p-4 space-y-2.5">
                  <h3 className="text-base font-semibold leading-snug text-foreground">
                    {formData.title || "Título de la noticia"}
                  </h3>
                  <p className="text-muted-foreground text-sm line-clamp-3 leading-relaxed">
                    {formData.content || "Contenido de la noticia..."}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {new Date().toLocaleDateString("es-ES")}
                    </p>
                    <Badge variant={formData.published ? "default" : "secondary"}>
                      {formData.published ? "Publicado" : "Borrador"}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
