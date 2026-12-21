"use client"

import type React from "react"

import type { ReactElement } from "react"
import { useState, useEffect, useRef, use } from "react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Download, FileText, Eye, X, Shield, CheckCircle, AlertTriangle, Clock, Lock, Calendar, User } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/use-toast"
import { createClient } from "@supabase/supabase-js"
import { AnonymousDownloadForm, type AnonymousUserData } from "@/components/public/anonymous-download-form"
import {
  generateDownloadToken,
  downloadBlob,
  applyWatermarkToPdf,
  createDownloadSummary,
} from "@/lib/watermark-generator"

// Crear cliente Supabase sin autenticación para acceso público
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const supabasePublic = createClient(supabaseUrl, supabaseAnonKey)

// Status options
const statusOptions = [
  {
    value: "pending",
    label: "Pendiente",
    color: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  {
    value: "in_progress",
    label: "En Progreso",
    color: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",
  },
  {
    value: "completed",
    label: "Completado",
    color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  },
  {
    value: "cancelled",
    label: "Cancelado",
    color: "bg-destructive/10 text-destructive border-destructive/25",
  },
]

// Tema dinámico obtenido desde la empresa emisora en base de datos

export default function PublicDocumentPage({ params }: { params: Promise<{ id: string }> }): ReactElement {
  const { id } = use(params)

  const [documentData, setDocumentData] = useState<any>(null)
  const [attachments, setAttachments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloadLoading, setDownloadLoading] = useState(false)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [downloadFormOpen, setDownloadFormOpen] = useState(false)
  const [viewerUrl, setViewerUrl] = useState<string | null>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (id) {
      fetchDocument()
      fetchAttachments()
    }
  }, [id])

  // Efecto para prevenir interacciones específicas pero permitir scroll
  useEffect(() => {
    if (typeof window === "undefined") return

    const preventContextMenu = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
      toast({
        title: "Vista previa protegida",
        description: "Para descargar el documento, utilice el botón 'Descargar Documento'",
        variant: "destructive",
        duration: 3000,
      })
      return false
    }

    const preventKeyboardShortcuts = (e: KeyboardEvent) => {
      // Prevenir Ctrl+S, Ctrl+P, F12, etc.
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "s" || e.key === "p" || e.key === "P" || e.key === "u" || e.key === "U")
      ) {
        e.preventDefault()
        toast({
          title: "Acción no permitida",
          description: "Para descargar el documento, utilice el botón 'Descargar Documento'",
          variant: "destructive",
          duration: 3000,
        })
        return false
      }

      // Prevenir F12, Ctrl+Shift+I, etc.
      if (e.key === "F12" || (e.ctrlKey && e.shiftKey && e.key === "I")) {
        e.preventDefault()
        return false
      }
    }

    const preventSelection = (e: Event) => {
      e.preventDefault()
      return false
    }

    const preventDrag = (e: DragEvent) => {
      e.preventDefault()
      return false
    }

    // Aplicar event listeners cuando el visor esté abierto
    if (viewerOpen) {
      // Eventos en la ventana principal
      window.document.addEventListener("contextmenu", preventContextMenu, true)
      window.document.addEventListener("keydown", preventKeyboardShortcuts, true)
      window.document.addEventListener("selectstart", preventSelection, true)
      window.document.addEventListener("dragstart", preventDrag, true)

      // Prevenir impresión
      window.addEventListener("beforeprint", preventContextMenu, true)
    }

    return () => {
      // Limpiar event listeners
      if (typeof window !== "undefined") {
        window.document.removeEventListener("contextmenu", preventContextMenu, true)
        window.document.removeEventListener("keydown", preventKeyboardShortcuts, true)
        window.document.removeEventListener("selectstart", preventSelection, true)
        window.document.removeEventListener("dragstart", preventDrag, true)
        window.removeEventListener("beforeprint", preventContextMenu, true)
      }
    }
  }, [viewerOpen])

  const fetchDocument = async () => {
    try {
      setLoading(true)
      setError(null)

      // Usar cliente público para obtener documento
      const { data, error } = await supabasePublic
        .from("documents")
        .select(`
          *,
          profiles!documents_created_by_fkey (id, full_name, email),
          departments!documents_current_department_id_fkey (id, name, color, companies (id, name, color, logo_url))
        `)
        .eq("id", id)
        .eq("is_public", true)
        .single()

      if (error) {
        if (error.code === "PGRST116") {
          setError("Documento no encontrado o no público")
        } else {
          console.error("Supabase error:", error)
          setError("Error al cargar el documento")
        }
        return
      }

      if (!data) {
        setError("Documento no encontrado")
        return
      }

      setDocumentData(data)
    } catch (error: any) {
      console.error("Error fetching document:", error)
      setError("Error al cargar el documento")
    } finally {
      setLoading(false)
    }
  }

  const fetchAttachments = async () => {
    try {
      console.log("[v0] Fetching attachments for document ID:", id)
      console.log("[v0] Document ID type:", typeof id)

      const { data, error } = await supabasePublic.from("document_attachments").select("*").eq("document_id", id)

      console.log("[v0] Attachments query result:", { data, error })

      if (error) {
        console.error("Error fetching attachments:", error)
        return
      }

      setAttachments(data || [])
      console.log("[v0] Setting attachments:", data || [])
    } catch (error) {
      console.error("Error in fetchAttachments:", error)
    }
  }

  const getStatusBadge = (status: string) => {
    const option = statusOptions.find((opt) => opt.value === status)
    if (option) {
      return (
        <Badge variant="outline" className={option.color}>
          {option.label}
        </Badge>
      )
    }
    return <Badge variant="outline">{status}</Badge>
  }

  const isDocumentExpired = () => {
    if (!documentData?.expiry_date) return false
    const expiryDate = new Date(documentData.expiry_date)
    return expiryDate < new Date()
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return "N/A"
    return format(new Date(dateString), "dd 'de' MMMM 'de' yyyy", { locale: es })
  }

  const trackPublicDownload = async (anonymousData: AnonymousUserData, downloadToken: string) => {
    try {
      // Generar session ID único
      let sessionId = localStorage.getItem("public_session_id")
      if (!sessionId) {
        sessionId = `pub_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`
        localStorage.setItem("public_session_id", sessionId)
      }

      // Obtener información básica
      const userAgent = navigator.userAgent
      const referrer = window.document.referrer || window.location.href

      // Intentar obtener IP y geolocalización
      let ipInfo = { ip: null, country: null, city: null }
      try {
        const ipResponse = await fetch("https://ipapi.co/json/")
        if (ipResponse.ok) {
          const ipData = await ipResponse.json()
          ipInfo = {
            ip: ipData.ip || null,
            country: ipData.country_name || null,
            city: ipData.city || null,
          }
        }
      } catch (e) {
        console.log("Could not get IP info:", e)
      }

      // Preparar datos para insertar
      const downloadData = {
        document_id: documentData.id,
        user_id: null,
        download_type: "main_file",
        session_id: sessionId,
        ip_address: ipInfo.ip,
        user_agent: userAgent,
        referrer: referrer,
        country: ipInfo.country,
        city: ipInfo.city,
        file_name: documentData.title,
        is_public_access: true,
        anonymous_name: anonymousData.name,
        anonymous_organization: anonymousData.organization,
        anonymous_contact: anonymousData.contact,
        anonymous_purpose: anonymousData.purpose,
        download_token: downloadToken,
        downloaded_at: new Date().toISOString(),
      }

      console.log("Inserting download data:", downloadData)

      // Registrar la descarga con información del usuario anónimo
      const { data, error } = await supabasePublic.from("document_downloads").insert(downloadData)

      if (error) {
        console.error("Error tracking download:", error)
        throw error
      }

      console.log("Download tracked successfully:", data)
    } catch (error) {
      console.error("Error in trackPublicDownload:", error)
      throw error
    }
  }

  const trackPublicAttachmentDownload = async (
    anonymousData: AnonymousUserData,
    downloadToken: string,
    attachment: any,
  ) => {
    try {
      // Generar session ID único
      let sessionId = localStorage.getItem("public_session_id")
      if (!sessionId) {
        sessionId = `pub_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`
        localStorage.setItem("public_session_id", sessionId)
      }

      // Obtener información básica
      const userAgent = navigator.userAgent
      const referrer = window.document.referrer || window.location.href

      // Intentar obtener IP y geolocalización
      let ipInfo = { ip: null, country: null, city: null }
      try {
        const ipResponse = await fetch("https://ipapi.co/json/")
        if (ipResponse.ok) {
          const ipData = await ipResponse.json()
          ipInfo = {
            ip: ipData.ip || null,
            country: ipData.country_name || null,
            city: ipData.city || null,
          }
        }
      } catch (e) {
        console.log("Could not get IP info:", e)
      }

      // Preparar datos para insertar
      const downloadData = {
        document_id: documentData.id,
        user_id: null,
        download_type: "attachment",
        attachment_id: attachment.id,
        session_id: sessionId,
        ip_address: ipInfo.ip,
        user_agent: userAgent,
        referrer: referrer,
        country: ipInfo.country,
        city: ipInfo.city,
        file_name: attachment.file_name,
        file_size: attachment.file_size,
        is_public_access: true,
        anonymous_name: anonymousData.name,
        anonymous_organization: anonymousData.organization,
        anonymous_contact: anonymousData.contact,
        anonymous_purpose: anonymousData.purpose,
        download_token: downloadToken,
        downloaded_at: new Date().toISOString(),
      }

      // Registrar la descarga
      const { data, error } = await supabasePublic.from("document_downloads").insert(downloadData)

      if (error) {
        console.error("Error tracking attachment download:", error)
        throw error
      }

      console.log("Attachment download tracked successfully:", data)
    } catch (error) {
      console.error("Error in trackPublicAttachmentDownload:", error)
      throw error
    }
  }

  // Función simplificada para usar el visor nativo del navegador con protecciones
  const viewFile = async (fileUrl: string) => {
    try {
      let filePath = fileUrl

      if (filePath.startsWith("http")) {
        try {
          const url = new URL(filePath)
          const pathMatch = url.pathname.match(/\/storage\/v1\/object\/public\/documents\/(.+)/)
          if (pathMatch && pathMatch[1]) {
            filePath = pathMatch[1]
          } else {
            filePath = url.pathname.replace("/storage/v1/object/public/", "")
          }
        } catch (e) {
          console.error("Error parsing URL:", e)
        }
      }

      // Crear URL firmada de corta duración para visualización
      const { data: signedUrlData, error: signedUrlError } = filePath.startsWith("/api/files/")
        ? { data: { signedUrl: filePath }, error: null }
        : await supabasePublic.storage
          .from("documents")
          .createSignedUrl(filePath, 300) // 5 minutos

      if (signedUrlData?.signedUrl) {
        // Usar la URL firmada directamente con parámetros para deshabilitar herramientas
        const secureUrl = `${signedUrlData.signedUrl}#toolbar=0&navpanes=0&scrollbar=0&view=FitH&zoom=85`
        setViewerUrl(secureUrl)
        setViewerOpen(true)
      } else {
        console.error("Error creating signed URL:", signedUrlError)
        toast({
          title: "Error",
          description: "No se pudo cargar la vista previa del archivo",
          variant: "destructive",
        })
      }
    } catch (error: any) {
      console.error("Error viewing file:", error)
      toast({
        title: "Error",
        description: "No se pudo cargar la vista previa del archivo",
        variant: "destructive",
      })
    }
  }

  // Función para cerrar el visor y limpiar recursos
  const closeViewer = () => {
    setViewerOpen(false)
    setViewerUrl(null)
  }

  // Función para manejar eventos específicos en la capa de protección
  const handleOverlayInteraction = (e: React.MouseEvent) => {
    // Solo bloquear clic derecho y clic medio
    if (e.button === 2 || e.button === 1) {
      e.preventDefault()
      e.stopPropagation()
      toast({
        title: "Vista previa protegida",
        description: "Para descargar el documento, utilice el botón 'Descargar Documento'",
        variant: "destructive",
        duration: 3000,
      })
      return false
    }
  }

  const handleOverlayContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    toast({
      title: "Vista previa protegida",
      description: "Para descargar el documento, utilice el botón 'Descargar Documento'",
      variant: "destructive",
      duration: 3000,
    })
    return false
  }

  // Modificar la función handleAnonymousDownload para usar la nueva funcionalidad de marca de agua
  const handleAnonymousDownload = async (anonymousData: AnonymousUserData) => {
    try {
      setDownloadLoading(true)

      // Generar token único para esta descarga
      const downloadToken = generateDownloadToken()

      // Registrar la descarga primero
      console.log("Attempting to track download with data:", {
        anonymousData,
        downloadToken,
        documentId: documentData.id,
      })
      await trackPublicDownload(anonymousData, downloadToken)
      console.log("Download tracked successfully")

      // Crear opciones para la información de descarga
      const watermarkOptions = {
        documentTitle: documentData.title,
        downloadedBy: anonymousData.name,
        organization: anonymousData.organization,
        downloadDate: format(new Date(), "dd/MM/yyyy HH:mm"),
        downloadToken: downloadToken,
        documentId: documentData.id,
      }

      // Obtener el archivo original
      let filePath = documentData.file_url

      if (filePath.startsWith("http")) {
        try {
          const url = new URL(filePath)
          const pathMatch = url.pathname.match(/\/storage\/v1\/object\/public\/documents\/(.+)/)
          if (pathMatch && pathMatch[1]) {
            filePath = pathMatch[1]
          } else {
            filePath = url.pathname.replace("/storage/v1/object/public/", "")
          }
        } catch (e) {
          console.error("Error parsing URL:", e)
        }
      }

      const { data: signedUrlData, error: signedUrlError } = filePath.startsWith("/api/files/")
        ? { data: { signedUrl: filePath }, error: null }
        : await supabasePublic.storage
          .from("documents")
          .createSignedUrl(filePath, 60)

      if (signedUrlData?.signedUrl) {
        // Descargar el archivo original
        const response = await fetch(signedUrlData.signedUrl)
        if (!response.ok) throw new Error("Documento no disponible")
        const originalBlob = await response.blob()

        // Mostrar el popup con la información de descarga (con mayor duración y prioridad)
        toast({
          title: "Información de Descarga Controlada",
          description: <div dangerouslySetInnerHTML={{ __html: createDownloadSummary(watermarkOptions) }} />,
          duration: 20000, // 20 segundos
        })

        // Mostrar también una alerta para asegurar que el usuario vea la información
        alert(
          `Documento descargado con éxito.\nToken de verificación: ${watermarkOptions.downloadToken}\nEste token aparece en el documento descargado y permite su trazabilidad.`,
        )

        // Aplicar marca de agua al PDF original
        const watermarkedBlob = await applyWatermarkToPdf(originalBlob, watermarkOptions)

        // Descargar el archivo con marca de agua
        const originalFileName = documentData.file_name || documentData.title || "documento"
        downloadBlob(watermarkedBlob, `${originalFileName}`)

        setDownloadFormOpen(false)
        return
      }

      throw new Error("No se pudo obtener el archivo")
    } catch (error: any) {
      console.error("Error downloading file:", error)
      toast({
        title: "Error al descargar el archivo",
        description: error.message || "Intente nuevamente más tarde",
        variant: "destructive",
      })
    } finally {
      setDownloadLoading(false)
    }
  }

  const downloadAttachment = async (attachment: any, anonymousData?: AnonymousUserData) => {
    if (!attachment?.file_url) {
      toast({
        title: "Error",
        description: "No se encontró el archivo adjunto.",
        variant: "destructive",
      })
      return
    }

    try {
      setDownloadLoading(true)

      // Generar token único para esta descarga
      const downloadToken = generateDownloadToken()

      // Registrar la descarga del adjunto
      await trackPublicAttachmentDownload(
        anonymousData || { name: "", organization: "", contact: "", purpose: "", acceptTerms: true },
        downloadToken,
        attachment,
      )

      // Extraer la ruta del archivo de manera más robusta
      let filePath = attachment.file_url
      let bucketName = "document_attachments"

      if (filePath.startsWith("http")) {
        try {
          const url = new URL(filePath)
          let pathMatch = url.pathname.match(/\/storage\/v1\/object\/public\/document_attachments\/(.+)/)
          if (pathMatch && pathMatch[1]) {
            filePath = pathMatch[1]
          } else {
            pathMatch = url.pathname.match(/\/storage\/v1\/object\/public\/(.+?)\/(.+)/)
            if (pathMatch && pathMatch[1] && pathMatch[2]) {
              bucketName = pathMatch[1]
              filePath = pathMatch[2]
            } else {
              filePath = url.pathname.replace("/storage/v1/object/public/", "")
              if (filePath.startsWith("document_attachments/")) {
                filePath = filePath.replace("document_attachments/", "")
              }
            }
          }
        } catch (e) {
          console.error("Error parsing URL:", e)
        }
      }

      // Crear URL firmada
      const { data: signedUrlData, error: signedUrlError } = filePath.startsWith("/api/files/")
        ? { data: { signedUrl: filePath }, error: null }
        : await supabasePublic.storage
          .from(bucketName)
          .createSignedUrl(filePath, 60)

      if (signedUrlError) {
        console.error("Error creating signed URL:", signedUrlError)
        throw new Error(`Error al crear URL firmada: ${signedUrlError.message}`)
      }

      if (signedUrlData?.signedUrl) {
        // Descargar el archivo original
        const response = await fetch(signedUrlData.signedUrl)
        if (!response.ok) throw new Error("Documento no disponible")
        const originalBlob = await response.blob()

        // Crear opciones para la marca de agua
        const watermarkOptions = {
          documentTitle: `${documentData.title} - Adjunto: ${attachment.file_name}`,
          downloadedBy: "",
          organization: "",
          downloadDate: format(new Date(), "dd/MM/yyyy HH:mm"),
          downloadToken: downloadToken,
          documentId: documentData.id,
        }

        // Mostrar información de descarga
        toast({
          title: "Descarga de Archivo Adjunto",
          description: `Descargando: ${attachment.file_name}`,
          duration: 5000,
        })

        // Si es PDF, aplicar marca de agua, si no, descargar directamente
        if (attachment.file_name.toLowerCase().endsWith(".pdf")) {
          const watermarkedBlob = await applyWatermarkToPdf(originalBlob, watermarkOptions)
          downloadBlob(watermarkedBlob, attachment.file_name)
        } else {
          // Para archivos que no son PDF, descargar directamente
          downloadBlob(originalBlob, attachment.file_name)
        }

        return
      }

      throw new Error("No se pudo obtener el archivo adjunto")
    } catch (error: any) {
      console.error("Error downloading attachment:", error)
      toast({
        title: "Error al descargar el archivo adjunto",
        description: error.message || "Intente nuevamente más tarde",
        variant: "destructive",
      })
    } finally {
      setDownloadLoading(false)
    }
  }

  const companyInfo = documentData?.departments?.companies || null
  const primaryColor = companyInfo?.color || "#1348C7"
  const brandTheme = companyInfo
    ? {
        primary: primaryColor,
        accent: primaryColor,
        light: primaryColor,
        bg: "#f8fafc",
        logo: companyInfo.logo_url || null,
        name: companyInfo.name || "ATLAS",
      }
    : null
  const whatsappUrl: string | null = documentData?.whatsapp_url || null

  if (loading) {
    return (
      <div className="atlas-verification py-8 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto">
          <Card className="overflow-hidden">
            <div className="h-1.5 bg-muted" />
            <CardHeader className="space-y-2 border-b border-border">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/3" />
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (error || !documentData) {
    return (
      <div className="atlas-verification py-12 px-4 sm:px-6">
        <div className="max-w-lg mx-auto">
          <Card className="border-destructive/30">
            <CardHeader className="text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <FileText className="h-6 w-6" />
              </div>
              <CardTitle className="text-destructive">Documento no disponible</CardTitle>
              <CardDescription>No se pudo cargar el documento solicitado</CardDescription>
            </CardHeader>
            <CardContent className="text-center space-y-2">
              <p className="text-sm font-medium text-foreground">
                {error || "Documento no encontrado o no disponible públicamente"}
              </p>
              <p className="text-sm text-muted-foreground">
                Verifique que el enlace sea correcto y que el documento esté disponible para acceso público.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="atlas-verification py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <Card className="overflow-hidden">
          <div className="h-1.5 w-full" style={{ backgroundColor: brandTheme?.primary || "hsl(var(--primary))" }} />
          <CardHeader className="bg-card border-b border-border pb-5">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
              <div className="flex items-start gap-4 min-w-0">
                {brandTheme?.logo && (
                  <div className="flex-shrink-0 rounded-xl border border-border bg-white p-1.5">
                    <img
                      src={brandTheme.logo}
                      alt={`${brandTheme.name} logo`}
                      className="h-11 w-auto object-contain"
                    />
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  {brandTheme?.name && (
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      {brandTheme.name}
                    </p>
                  )}
                  <CardTitle className="text-2xl font-bold text-foreground break-words">
                    {documentData.title}
                  </CardTitle>
                  {documentData.document_number && (
                    <CardDescription className="font-mono text-sm">
                      No. {documentData.document_number}
                    </CardDescription>
                  )}
                </div>
              </div>
              {documentData.is_certified && (
                <Badge
                  variant="outline"
                  className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 flex items-center gap-1.5 px-3 py-1.5 self-start shrink-0"
                >
                  <Shield className="h-4 w-4" />
                  <span>Documento Certificado</span>
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            {/* Certificación */}
            {documentData.is_certified && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold flex items-center gap-2 text-foreground">
                    <Shield className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    Información de Certificación
                  </h3>
                  {isDocumentExpired() ? (
                    <Badge variant="destructive" className="flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      <span>Certificado Expirado</span>
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                    >
                      <CheckCircle className="mr-1 h-3 w-3" />
                      <span>Certificado Válido</span>
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-muted/40 p-4 rounded-xl border border-amber-500/25">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Tipo de Certificación
                    </p>
                    <p className="font-medium text-foreground mt-0.5 break-words">
                      {documentData.certification_type || "Certificado General"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Número de Certificado
                    </p>
                    <p className="font-mono font-medium text-foreground mt-0.5 break-words">
                      {documentData.certificate_number || "No especificado"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Fecha de Emisión
                    </p>
                    <p className="font-medium text-foreground mt-0.5">
                      {documentData.issued_date
                        ? format(new Date(documentData.issued_date), "dd 'de' MMMM 'de' yyyy", { locale: es })
                        : "No especificada"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Fecha de Expiración
                    </p>
                    <p className="font-medium text-foreground mt-0.5">
                      {documentData.expiry_date
                        ? format(new Date(documentData.expiry_date), "dd 'de' MMMM 'de' yyyy", { locale: es })
                        : "No especificada"}
                    </p>
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" />
                      Emitido por
                    </p>
                    <p className="font-medium text-foreground mt-0.5 break-words">
                      {documentData.issued_by || "LUIS ARELLANO"}{" "}
                      {documentData.issuer_role && `(${documentData.issuer_role})`}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {documentData.is_certified && <Separator />}

            {/* Información del documento */}
            <div>
              <h3 className="text-base font-semibold mb-4 text-foreground">Información del Documento</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Estado</p>
                  <div className="mt-1.5">{getStatusBadge(documentData.status)}</div>
                </div>
                <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Departamento Actual
                  </p>
                  <div className="flex items-center mt-1.5 gap-2">
                    <div
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: documentData.departments?.color || "#888888" }}
                    />
                    <p className="font-medium text-foreground">{documentData.departments?.name || "No asignado"}</p>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Fecha de Creación
                  </p>
                  <p className="font-medium text-foreground mt-1">{formatDate(documentData.created_at)}</p>
                </div>
                {documentData.profiles && (
                  <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Creado por</p>
                    <p className="font-medium text-foreground mt-1">{documentData.profiles.full_name}</p>
                  </div>
                )}
                {documentData.description && (
                  <div className="col-span-1 sm:col-span-2 rounded-xl border border-border bg-muted/30 p-3.5">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Descripción</p>
                    <p className="mt-1.5 text-sm text-foreground whitespace-pre-line">{documentData.description}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Documento Principal */}
            <Separator />
            <div>
              <h3 className="text-base font-semibold mb-3 flex items-center gap-2 text-foreground">
                <FileText className="h-4 w-4 text-primary" />
                Documento Principal
              </h3>
              <div className="rounded-xl border border-primary/20 bg-accent/45 p-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-foreground break-words">{documentData.title}</div>
                    <div className="text-sm text-muted-foreground mt-0.5">
                      Documento certificado ·{" "}
                      {format(new Date(documentData.created_at), "dd/MM/yyyy", { locale: es })}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto shrink-0">
                    {documentData.file_url && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => viewFile(documentData.file_url)}
                          className="w-full sm:w-auto"
                        >
                          <Eye className="mr-1.5 h-4 w-4" />
                          Ver
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => setDownloadFormOpen(true)}
                          disabled={downloadLoading}
                          className="w-full sm:w-auto"
                        >
                          <Download className="mr-1.5 h-4 w-4" />
                          {downloadLoading ? "Procesando..." : "Descargar"}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Archivos Adjuntos */}
            {attachments.length > 0 && (
              <>
                <Separator />
                <div>
                  <h3 className="text-base font-semibold mb-3 flex items-center gap-2 text-foreground">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    Archivos Adjuntos ({attachments.length})
                  </h3>
                  <div className="space-y-2.5">
                    {attachments.map((attachment) => (
                      <div
                        key={attachment.id}
                        className="rounded-xl border border-border bg-card p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-foreground truncate">{attachment.file_name}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {formatDate(attachment.created_at)}
                            {attachment.file_size
                              ? ` · ${(attachment.file_size / 1024 / 1024).toFixed(1)} MB`
                              : ""}
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full sm:w-auto shrink-0"
                          onClick={() => {
                            // Crear un formulario temporal para la descarga del adjunto
                            const attachmentForm = document.createElement("div")
                            attachmentForm.innerHTML = `
                              <div class="fixed inset-0 bg-slate-950/45 backdrop-blur-[3px] flex items-center justify-center z-50 p-4">
                                <div class="bg-card text-foreground border border-border rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
                                  <div class="px-6 py-4 border-b border-border">
                                    <h3 class="text-lg font-semibold">Descargar Archivo Adjunto</h3>
                                    <p class="text-sm text-muted-foreground mt-1 break-words">
                                      Para descargar "${attachment.file_name}", necesitamos algunos datos:
                                    </p>
                                  </div>
                                  <form id="attachment-form">
                                    <div class="px-6 py-4 space-y-3.5">
                                      <div>
                                        <label class="block text-sm font-medium mb-1">Nombre completo *</label>
                                        <input type="text" name="name" required class="w-full px-3 py-2 text-sm bg-background text-foreground border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring" />
                                      </div>
                                      <div>
                                        <label class="block text-sm font-medium mb-1">Organización</label>
                                        <input type="text" name="organization" class="w-full px-3 py-2 text-sm bg-background text-foreground border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring" />
                                      </div>
                                      <div>
                                        <label class="block text-sm font-medium mb-1">Contacto (email/teléfono)</label>
                                        <input type="text" name="contact" class="w-full px-3 py-2 text-sm bg-background text-foreground border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring" />
                                      </div>
                                      <div>
                                        <label class="block text-sm font-medium mb-1">Propósito de descarga</label>
                                        <textarea name="purpose" rows="2" class="w-full px-3 py-2 text-sm bg-background text-foreground border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"></textarea>
                                      </div>
                                    </div>
                                    <div class="px-6 py-3.5 border-t border-border bg-muted/40 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                                      <button type="button" onclick="this.closest('.fixed').remove()" class="px-4 py-2 text-sm font-medium border border-input bg-background text-foreground rounded-lg hover:bg-muted">
                                        Cancelar
                                      </button>
                                      <button type="submit" class="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">
                                        Descargar
                                      </button>
                                    </div>
                                  </form>
                                </div>
                              </div>
                            `
                            document.body.appendChild(attachmentForm)

                            const form = attachmentForm.querySelector("#attachment-form") as HTMLFormElement
                            form.addEventListener("submit", async (e) => {
                              e.preventDefault()
                              const formData = new FormData(form)
                              const anonymousData: AnonymousUserData = {
                                name: formData.get("name") as string,
                                organization: (formData.get("organization") as string) || "",
                                contact: (formData.get("contact") as string) || "",
                                purpose: (formData.get("purpose") as string) || "",
                                acceptTerms: true,
                              }

                              if (!anonymousData.name.trim()) {
                                alert("El nombre es requerido")
                                return
                              }

                              attachmentForm.remove()
                              await downloadAttachment(attachment, anonymousData)
                            })
                          }}
                          disabled={downloadLoading}
                        >
                          <Download className="h-4 w-4 mr-1.5" />
                          {downloadLoading ? "Descargando..." : "Descargar"}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </CardContent>

          <CardFooter className="flex flex-col space-y-4 bg-muted/25 border-t border-border pt-5">
            {whatsappUrl && (
              <div className="w-full text-center pb-2">
                <div className="flex flex-col items-center gap-2.5">
                  <p className="text-sm text-muted-foreground">¿Tienes alguna duda?</p>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors duration-200 text-sm font-medium"
                  >
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.890-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488" />
                    </svg>
                    Contactar soporte
                  </a>
                </div>
              </div>
            )}

            <div className="w-full text-center text-xs text-muted-foreground space-y-1">
              <p>Este documento está disponible para acceso público y puede ser verificado por su autenticidad.</p>
              <p className="flex items-center justify-center gap-1">
                <Clock className="h-3 w-3" />
                Accedido: {formatDate(new Date().toISOString())}
              </p>
            </div>
          </CardFooter>
        </Card>

        {/* Formulario de descarga anónima */}
        <AnonymousDownloadForm
          isOpen={downloadFormOpen}
          onClose={() => setDownloadFormOpen(false)}
          onSubmit={handleAnonymousDownload}
          documentTitle={documentData.title}
          loading={downloadLoading}
        />

        {/* Visor de archivos con protección selectiva */}
        <Dialog open={viewerOpen} onOpenChange={closeViewer}>
          <DialogContent className="atlas-dialog max-w-4xl w-[92vw] h-[90dvh]">
            <DialogHeader className="atlas-dialog-header">
              <DialogTitle className="flex items-center gap-2 text-base">
                <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="truncate">Vista previa protegida: {documentData.title}</span>
              </DialogTitle>
              <DialogDescription>
                Esta es una vista previa de solo lectura. Para descargar el documento con marca de agua, utilice el
                botón &quot;Descargar&quot;.
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 min-h-0 relative bg-muted/30 p-3">
              {viewerUrl && (
                <div className="relative w-full h-full">
                  {/* Iframe con el PDF - permitir scroll pero bloquear selección */}
                  <iframe
                    ref={iframeRef}
                    src={viewerUrl}
                    className="w-full h-full border border-border rounded-lg bg-background select-none"
                    title="Vista previa del documento"
                    style={{
                      userSelect: "none",
                      WebkitUserSelect: "none",
                      MozUserSelect: "none",
                      msUserSelect: "none",
                    }}
                  />

                  {/* Capa de protección selectiva que solo bloquea clic derecho */}
                  <div
                    ref={overlayRef}
                    className="absolute inset-0 z-20"
                    onContextMenu={handleOverlayContextMenu}
                    onMouseDown={handleOverlayInteraction}
                    style={{
                      background: "transparent",
                      pointerEvents: "none",
                      userSelect: "none",
                      WebkitUserSelect: "none",
                      MozUserSelect: "none",
                      msUserSelect: "none",
                    }}
                  />

                  {/* Marca de agua superpuesta */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                    <div className="text-foreground/10 text-4xl md:text-6xl font-bold transform rotate-[-45deg] select-none">
                      VISTA PREVIA
                    </div>
                  </div>
                </div>
              )}
            </div>
            {/* Aviso de seguridad fijo en la parte inferior */}
            <div className="shrink-0 bg-amber-500/10 border-t border-amber-500/20 px-4 py-2.5 text-center text-xs sm:text-sm text-amber-800 dark:text-amber-200">
              <div className="flex items-center justify-center gap-2">
                <Lock className="h-4 w-4 flex-shrink-0" />
                <span className="font-medium">
                  Para descargar este documento con marca de agua y seguimiento, utilice el botón &quot;Descargar&quot;
                </span>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* CSS adicional para bloquear interacciones específicas */}
        <style jsx>{`
          iframe {
            -webkit-user-select: none;
            -moz-user-select: none;
            -ms-user-select: none;
            user-select: none;
          }
        `}</style>
      </div>
    </div>
  )
}
