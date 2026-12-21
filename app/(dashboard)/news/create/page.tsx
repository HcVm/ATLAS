"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { ArrowLeft, Loader2, Newspaper, ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import Link from "next/link"
import { createNotification } from "@/lib/notifications"
import { processImage, validateImageFile, calculateCompressionRatio, formatFileSize } from "@/lib/image-utils"
import { ClarityFormHeader, ClarityFormSection, ClarityFormFooter } from "@/components/ui/clarity-form"

const formSchema = z
  .object({
    title: z.string().min(3, {
      message: "El título debe tener al menos 3 caracteres.",
    }),
    content: z.string().optional(),
    image: z.instanceof(File).optional(),
  })
  .refine(
    (data) => {
      return data.content || data.image
    },
    {
      message: "Debe proporcionar al menos contenido de texto o una imagen.",
      path: ["content"],
    },
  )

export default function CreateNewsPage() {
  const [loading, setLoading] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [compressionInfo, setCompressionInfo] = useState<{
    originalSize: number
    compressedSize: number
    ratio: number
  } | null>(null)
  const { toast } = useToast()
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      content: "",
    },
  })

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate file
    const validation = validateImageFile(file)
    if (!validation.valid) {
      toast({
        title: "Error",
        description: validation.error,
        variant: "destructive",
      })
      return
    }

    setProcessing(true)
    setCompressionInfo(null)

    try {
      // Process image (convert to WebP and resize)
      const { blob, fileName } = await processImage(file, {
        maxWidth: 1200,
        maxHeight: 800,
        quality: 0.85,
        format: "webp",
      })

      // Calculate compression info
      const originalSize = file.size
      const compressedSize = blob.size
      const ratio = calculateCompressionRatio(originalSize, compressedSize)

      setCompressionInfo({
        originalSize,
        compressedSize,
        ratio,
      })

      // Create File object from blob for form
      const processedFile = new File([blob], fileName, { type: "image/webp" })
      form.setValue("image", processedFile)

      // Create preview URL
      const reader = new FileReader()
      reader.onloadend = () => {
        setImagePreview(reader.result as string)
      }
      reader.readAsDataURL(blob)

      // Show compression info
      if (ratio > 0) {
        toast({
          title: "Imagen optimizada",
          description: `${formatFileSize(originalSize)} → ${formatFileSize(compressedSize)} (${ratio}% menos)`,
        })
      }
    } catch (error: any) {
      console.error("Error processing image:", error)
      toast({
        title: "Error",
        description: "Error al procesar la imagen: " + error.message,
        variant: "destructive",
      })
      setCompressionInfo(null)
    } finally {
      setProcessing(false)
    }
  }

  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!user || (user.role !== "admin" && user.role !== "supervisor")) {
      toast({
        title: "Error",
        description: "No tienes permisos para crear noticias.",
        variant: "destructive",
      })
      return
    }

    setLoading(true)
    try {
      let imageUrl = null

      // Subir imagen si existe
      if (values.image) {
        const fileName = `${Math.random().toString(36).substring(2, 15)}.webp`
        const filePath = `news/${fileName}`

        const { error: uploadError, data: uploadData } = await supabase.storage
          .from("images")
          .upload(filePath, values.image, {
            cacheControl: "3600",
            contentType: "image/webp",
          })

        if (uploadError) throw uploadError

        // Obtener URL pública
        const { data: urlData } = supabase.storage.from("images").getPublicUrl(filePath)
        imageUrl = urlData.publicUrl
      }

      // Determinar la empresa para la noticia
      const companyId = user.role === "admin" ? selectedCompany?.id : user.company_id

      // Crear noticia
      const { data: news, error } = await supabase
        .from("news")
        .insert({
          title: values.title,
          content: values.content || "",
          image_url: imageUrl,
          created_by: user.id,
          published: true,
          company_id: companyId ?? null, // Asignar la empresa seleccionada o la del usuario
        })
        .select()
        .single()

      if (error) throw error

      // Crear notificación para el creador
      await createNotification({
        userId: user.id,
        title: "Noticia publicada con éxito",
        message: `Has publicado la noticia "${values.title}"`,
        type: "news_published",
        relatedId: news.id,
      })

      // Notificar a todos los usuarios sobre la nueva noticia
      // Si hay una empresa seleccionada, solo notificar a usuarios de esa empresa
      let userQuery = supabase.from("profiles").select("id").neq("id", user.id) // Excluir al creador

      if (companyId) {
        userQuery = userQuery.eq("company_id", companyId)
      }

      const { data: allUsers } = await userQuery

      if (allUsers && allUsers.length > 0) {
        for (const userToNotify of allUsers) {
          await createNotification({
            userId: userToNotify.id,
            title: "Nueva noticia disponible",
            message: `Se ha publicado una nueva noticia: "${values.title}"`,
            type: "news_published",
            relatedId: news.id,
          })
        }
      }

      toast({
        title: "Noticia creada",
        description: "La noticia se ha creado y publicado correctamente.",
      })

      router.push("/news")
    } catch (error: any) {
      console.error("Error creating news:", error)
      toast({
        title: "Error",
        description: error.message || "No se pudo crear la noticia.",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-w-0 mx-auto w-full max-w-5xl space-y-6">
      <ClarityFormHeader
        backHref="/news"
        backLabel="Volver a Noticias"
        eyebrow={selectedCompany ? selectedCompany.name : "Comunicación interna"}
        title="Nueva noticia"
        description="Publica un comunicado para mantener informado a todo el equipo."
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2">
          <ClarityFormSection
            title="Contenido"
            description="Redacta un titular claro y el cuerpo del comunicado."
          >
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Título de la noticia *</FormLabel>
                  <FormControl>
                    <Input placeholder="Ej: Nuevo horario de atención por feriados..." {...field} />
                  </FormControl>
                  <FormDescription>Debe ser claro y conciso (mínimo 3 caracteres).</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="content"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cuerpo del mensaje</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Escribe aquí todos los detalles..."
                      className="min-h-[200px] resize-y leading-relaxed"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Opcional si subes una imagen explicativa.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </ClarityFormSection>

          <ClarityFormSection
            title="Imagen destacada"
            description="Se optimiza automáticamente para cargar rápido en toda la plataforma."
            badge={<span className="text-xs text-muted-foreground">Opcional</span>}
          >
            <FormField
              control={form.control}
              name="image"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <div className="space-y-4">
                      <div className="rounded-xl border border-dashed border-border bg-muted/30 p-5">
                        <Input
                          type="file"
                          accept="image/*"
                          onChange={handleImageChange}
                          className="h-auto cursor-pointer border-0 bg-transparent p-0 file:mr-4 file:rounded-lg file:border-0 file:bg-card file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-foreground file:border file:border-border hover:file:bg-muted"
                          disabled={processing || loading}
                        />
                      </div>

                      {compressionInfo && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                          <p className="font-semibold">Imagen optimizada correctamente</p>
                          <p className="mt-1 font-mono">
                            {formatFileSize(compressionInfo.originalSize)} → {formatFileSize(compressionInfo.compressedSize)} ({compressionInfo.ratio}% menos)
                          </p>
                        </div>
                      )}

                      {processing && (
                        <div className="flex h-36 items-center justify-center rounded-xl border border-border bg-muted/40 text-sm text-muted-foreground">
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                          Optimizando imagen...
                        </div>
                      )}

                      {imagePreview && !processing && (
                        <div className="relative overflow-hidden rounded-xl border border-border max-w-md">
                          <img
                            src={imagePreview || "/placeholder.svg"}
                            alt="Preview"
                            className="h-auto max-h-[320px] w-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </ClarityFormSection>

          <ClarityFormFooter note="La noticia se publicará y notificará al equipo correspondiente.">
            <Button variant="outline" type="button" onClick={() => router.back()} className="rounded-xl px-5">
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || processing} className="rounded-xl px-6">
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Newspaper className="mr-1.5 h-4 w-4" />}
              <span>{processing ? "Procesando..." : "Publicar noticia"}</span>
            </Button>
          </ClarityFormFooter>
        </form>
      </Form>
    </div>
  )
}
