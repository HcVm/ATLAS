"use client"

import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Bell, Check, Trash2, RefreshCw, ExternalLink, Loader2 } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context" // Import useCompany
import {
  getUserNotifications,
  markNotificationAsRead,
  deleteNotification,
  markAllNotificationsAsRead,
  getRelatedInfo,
} from "@/lib/notifications"

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState("all")
  const [counts, setCounts] = useState({ all: 0, unread: 0, read: 0 })
  const { toast } = useToast()
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany() // Use selectedCompany

  const fetchNotifications = useCallback(
    async (filter: "all" | "unread" | "read") => {
      if (!user) return

      setLoading(true)
      try {
        // Para admins, usar la empresa seleccionada
        const companyId = user.role === "admin" && selectedCompany ? selectedCompany.id : undefined
        const data = await getUserNotifications(user.id, filter, companyId)
        setNotifications(data)

        // Actualizar contadores
        const all = await getUserNotifications(user.id, "all", companyId)
        const unread = await getUserNotifications(user.id, "unread", companyId)
        const read = await getUserNotifications(user.id, "read", companyId)

        setCounts({
          all: all.length,
          unread: unread.length,
          read: read.length,
        })
      } catch (error) {
        console.error("Error fetching notifications:", error)
        toast({
          title: "Error",
          description: "No se pudieron cargar las notificaciones",
          variant: "destructive",
        })
      } finally {
        setLoading(false)
      }
    },
    [user, selectedCompany, toast],
  ) // Add selectedCompany to dependencies

  useEffect(() => {
    if (user) {
      fetchNotifications(activeTab as "all" | "unread" | "read")
    }
  }, [user, activeTab, fetchNotifications])

  const handleMarkAsRead = async (id: string) => {
    try {
      await markNotificationAsRead(id)
      toast({
        title: "Notificación marcada como leída",
        description: "La notificación ha sido marcada como leída",
      })
      fetchNotifications(activeTab as "all" | "unread" | "read")
    } catch (error) {
      console.error("Error marking notification as read:", error)
      toast({
        title: "Error",
        description: "No se pudo marcar la notificación como leída",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteNotification(id)
      toast({
        title: "Notificación eliminada",
        description: "La notificación ha sido eliminada",
      })
      fetchNotifications(activeTab as "all" | "unread" | "read")
    } catch (error) {
      console.error("Error deleting notification:", error)
      toast({
        title: "Error",
        description: "No se pudo eliminar la notificación",
        variant: "destructive",
      })
    }
  }

  const handleMarkAllAsRead = async () => {
    if (!user) return

    try {
      const companyId = user.role === "admin" && selectedCompany ? selectedCompany.id : undefined
      await markAllNotificationsAsRead(user.id, companyId)
      toast({
        title: "Notificaciones marcadas como leídas",
        description: "Todas las notificaciones han sido marcadas como leídas",
      })
      fetchNotifications(activeTab as "all" | "unread" | "read")
    } catch (error) {
      console.error("Error marking all notifications as read:", error)
      toast({
        title: "Error",
        description: "No se pudieron marcar todas las notificaciones como leídas",
        variant: "destructive",
      })
    }
  }

  const handleRefresh = () => {
    fetchNotifications(activeTab as "all" | "unread" | "read")
  }

  const handleNotificationClick = async (notification: any) => {
    if (!notification.type || !notification.related_id) {
      console.warn("Notification missing type or related_id, cannot navigate.", notification)
      toast({
        title: "Información incompleta",
        description: "Esta notificación no tiene un destino válido.",
        variant: "destructive",
      })
      return
    }

    try {
      // Marcar como leída al hacer clic
      if (!notification.read) {
        await markNotificationAsRead(notification.id)
      }

      const relatedInfo = await getRelatedInfo(notification.type, notification.related_id)
      console.log("Related Info:", relatedInfo) // Debugging line

      if (!relatedInfo || !relatedInfo.data) {
        // Ensure data exists
        console.warn(
          "No related info found for notification type:",
          notification.type,
          "and relatedId:",
          notification.related_id,
        )
        toast({
          title: "Información no disponible",
          description: "No se pudo encontrar la información relacionada con esta notificación.",
          variant: "destructive",
        })
        return
      }

      // Navegar según el tipo
      switch (relatedInfo.type) {
        case "document":
          router.push(`/documents/${notification.related_id}`)
          break
        case "news":
          router.push(`/news/view/${notification.related_id}`)
          break
        case "department":
          router.push(`/departments`)
          break
        case "sale":
          router.push(`/sales`)
          break
        case "quotation":
          router.push(`/quotations`)
          break
        default:
          console.warn("Unhandled notification type for navigation:", relatedInfo.type)
          toast({
            title: "Tipo de notificación no soportado",
            description: "No se puede navegar a la vista para este tipo de notificación.",
            variant: "destructive",
          })
          break
      }

      // Actualizar la lista después de marcar como leída
      fetchNotifications(activeTab as "all" | "unread" | "read")
    } catch (error) {
      console.error("Error handling notification click:", error)
      toast({
        title: "Error de navegación",
        description: "Ocurrió un error al intentar navegar a la información relacionada.",
        variant: "destructive",
      })
    }
  }

  const getNotificationTypeLabel = (type: string) => {
    switch (type) {
      case "document_created":
        return "Documento creado"
      case "document_moved":
        return "Documento movido"
      case "document_status_changed":
        return "Estado de documento"
      case "news_published":
        return "Noticia publicada"
      case "department_created":
        return "Departamento creado"
      case "user_created":
        return "Usuario creado"
      case "sale_created":
        return "Venta creada"
      case "quotation_review":
        return "Cotización en revisión"
      case "quotation_status_update":
        return "Estado de cotización"
      default:
        return "Sistema"
    }
  }

  const getNotificationTypeColor = (type: string) => {
    switch (type) {
      case "document_created":
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
      case "document_moved":
        return "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200"
      case "document_status_changed":
        return "bg-slate-300 text-slate-900 dark:bg-slate-600 dark:text-slate-100"
      case "news_published":
        return "bg-slate-400 text-white dark:bg-slate-500 dark:text-slate-100"
      case "department_created":
        return "bg-slate-500 text-white dark:bg-slate-400 dark:text-slate-900"
      case "user_created":
        return "bg-slate-600 text-white dark:bg-slate-300 dark:text-slate-900"
      case "sale_created":
        return "bg-green-100 text-green-700 dark:bg-green-800 dark:text-green-300"
      case "quotation_review":
        return "bg-yellow-100 text-yellow-700 dark:bg-yellow-800 dark:text-yellow-300"
      case "quotation_status_update":
        return "bg-blue-100 text-blue-700 dark:bg-blue-800 dark:text-blue-300"
      default:
        return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
    }
  }

  const isNavigable = (notification: any) => {
    return notification.type && notification.related_id
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center h-[50vh]">
        <p className="text-slate-500">Debe iniciar sesión para ver las notificaciones</p>
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-5">
      <ClarityPageHeader
        eyebrow="Actividad"
        title="Notificaciones"
        description="Avisos del sistema y actualizaciones pendientes"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleRefresh} className="h-9">
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Actualizar
            </Button>
            {counts.unread > 0 && (
              <Button size="sm" onClick={handleMarkAllAsRead} className="h-9">
                <Check className="h-3.5 w-3.5 mr-1.5" />
                <span className="sm:hidden">Marcar todas</span>
                <span className="hidden sm:inline">Marcar todas como leídas</span>
              </Button>
            )}
          </>
        }
      />

      {/* Interactive Filter Cards */}
      <div className="grid grid-cols-3 gap-3.5">
        <ClarityFilterCard
          label="Todas"
          value={counts.all}
          note="Historial reciente"
          tone="neutral"
          active={activeTab === "all"}
          onClick={() => setActiveTab("all")}
        />
        <ClarityFilterCard
          label="No leídas"
          value={counts.unread}
          note="Por revisar"
          tone="coral"
          active={activeTab === "unread"}
          onClick={() => setActiveTab("unread")}
        />
        <ClarityFilterCard
          label="Leídas"
          value={counts.read}
          note="Revisadas"
          tone="emerald"
          active={activeTab === "read"}
          onClick={() => setActiveTab("read")}
        />
      </div>

      {/* Clean Monochrome Feed */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card py-16 gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Cargando notificaciones...</p>
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 px-4 text-center">
          <Bell className="mb-3 h-7 w-7 text-muted-foreground/60" />
          <p className="text-sm font-medium text-foreground">
            No hay notificaciones {activeTab === "unread" ? "no leídas" : activeTab === "read" ? "leídas" : ""}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
          {notifications.map((notification) => (
            <div
              key={notification.id}
              onClick={() => isNavigable(notification) && handleNotificationClick(notification)}
              className={`flex items-start justify-between gap-4 px-5 py-4 transition-colors ${
                isNavigable(notification) ? "cursor-pointer hover:bg-muted/40" : ""
              } ${!notification.read ? "bg-card" : "bg-muted/15"}`}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
                    !notification.read ? "bg-[#F49050]" : "bg-zinc-300 dark:bg-zinc-700"
                  }`}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className={`truncate text-sm ${!notification.read ? "font-semibold text-foreground" : "font-medium text-foreground/80"}`}>
                      {notification.title}
                    </h3>
                    {notification.type && (
                      <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {getNotificationTypeLabel(notification.type)}
                      </span>
                    )}
                    {isNavigable(notification) && (
                      <ExternalLink className="h-3 w-3 text-muted-foreground" />
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground break-words">
                    {notification.message}
                  </p>
                  {notification.created_at && (
                    <p className="text-[11px] text-muted-foreground/80">
                      {format(new Date(notification.created_at), "d 'de' MMMM, yyyy 'a las' HH:mm", { locale: es })}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {!notification.read && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
                    title="Marcar como leída"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleMarkAsRead(notification.id)
                    }}
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                  title="Eliminar"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleDelete(notification.id)
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
