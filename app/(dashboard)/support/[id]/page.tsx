"use client"

import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect } from "react"
import { readRows } from "@/lib/list-reads"
import { useLatestRead } from "@/lib/use-latest-read"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, MessageSquare, Paperclip, Send, Edit, Save, X, Download, User, Ticket, Calendar, Clock, CheckCircle, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import Link from "next/link"
import { formatDistanceToNow } from "date-fns"
import { es } from "date-fns/locale"
import { motion } from "framer-motion"

interface SupportTicket {
  id: string
  ticket_number: string
  title: string
  description: string
  status: string
  priority: string
  category: string
  created_by: string
  assigned_to: string | null
  company_id: string
  created_at: string | null
  updated_at: string | null
  resolved_at: string | null
  closed_at: string | null
  profiles?: {
    full_name: string
    avatar_url?: string | null
  }
  assigned_profile?: {
    full_name: string
    avatar_url?: string | null
  } | null
}

interface SupportComment {
  id: string
  ticket_id: string
  user_id: string
  content: string
  is_internal: boolean | null
  created_at: string | null
  profiles: {
    full_name: string
    avatar_url?: string | null
  }
}

interface SupportAttachment {
  id: string
  ticket_id: string
  comment_id?: string | null
  file_name: string
  file_url: string
  file_size?: number | null
  file_type?: string | null
  uploaded_by: string
  created_at: string | null
  profiles: {
    full_name: string
  }
}

interface TechUser {
  id: string
  full_name: string
  email: string
  avatar_url?: string | null
  role?: string | null
  department_name?: string
}

const statusConfig = {
  open: { label: "Abierto", color: "bg-blue-500", icon: Ticket },
  in_progress: { label: "En Progreso", color: "bg-yellow-500", icon: Clock },
  resolved: { label: "Resuelto", color: "bg-green-500", icon: CheckCircle },
  closed: { label: "Cerrado", color: "bg-gray-500", icon: XCircle },
}

const priorityConfig = {
  low: { label: "Baja", color: "bg-slate-500" },
  medium: { label: "Media", color: "bg-blue-500" },
  high: { label: "Alta", color: "bg-orange-500" },
  urgent: { label: "Urgente", color: "bg-red-500" },
}

const categoryConfig = {
  hardware: { label: "Hardware" },
  software: { label: "Software" },
  network: { label: "Red" },
  email: { label: "Email" },
  system: { label: "Sistema" },
  other: { label: "Otro" },
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4 },
  },
}

export default function SupportTicketDetailPage() {
  const params = useParams()
  const router = useRouter()
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [ticket, setTicket] = useState<SupportTicket | null>(null)
  const [comments, setComments] = useState<SupportComment[]>([])
  const [attachments, setAttachments] = useState<SupportAttachment[]>([])
  const [loading, setLoading] = useState(true)
  const [newComment, setNewComment] = useState("")
  const [submittingComment, setSubmittingComment] = useState(false)
  const [editingStatus, setEditingStatus] = useState(false)
  const [newStatus, setNewStatus] = useState("")
  const [canManageTicket, setCanManageTicket] = useState(false)
  const [techUsers, setTechUsers] = useState<TechUser[]>([])
  const [assigningTo, setAssigningTo] = useState<string>("")
  const [updatingTicket, setUpdatingTicket] = useState(false)

  const ticketId = params.id as string

  useEffect(() => {
    if (user && ticketId) {
      fetchTicketDetails()
    }
  }, [user, ticketId])

  const beginTicket = useLatestRead()
  useEffect(() => {
    if (!editingStatus || !canManageTicket) return
    const controller = new AbortController()
    fetchTechUsers(controller.signal)
    return () => controller.abort()
  }, [editingStatus, canManageTicket, selectedCompany?.id, user?.company_id])

  const fetchTechUsers = async (signal: AbortSignal) => {
    const companyId = selectedCompany?.id || user?.company_id
    if (!companyId) return

    try {
      setTechUsers([])
      const allUsers = await readRows((from, to) => supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url, role, departments!profiles_department_id_fkey(name)")
        .eq("company_id", companyId)
        .order("full_name").order("id").range(from, to).abortSignal(signal))
      if (signal.aborted) return

      const techUsers = (allUsers || []).filter((user) => {
        const isAdmin = user.role === "admin"
        const isTech = user.departments?.name === "Tecnología"
        return isAdmin || isTech
      })

      const formattedUsers: TechUser[] = techUsers.map((user) => ({
        id: user.id,
        full_name: user.full_name || user.email,
        email: user.email,
        avatar_url: user.avatar_url,
        role: user.role,
        department_name: user.departments?.name,
      }))

      setTechUsers(formattedUsers)
    } catch (error) {
      if (signal.aborted) return
      console.error("💥 Error in fetchTechUsers:", error)
      toast.error("Error al cargar usuarios de tecnología")
    }
  }

  const fetchTicketDetails = async () => {
    if (!ticketId || ticketId === "new" || ticketId === "undefined") {
      router.push("/support")
      return
    }

    const signal = beginTicket()
    try {
      setLoading(true)

      const { data: ticketData, error: ticketError } = await supabase
        .from("support_tickets")
        .select(`
          *,
          profiles!support_tickets_created_by_fkey (
            full_name,
            avatar_url
          ),
          assigned_profile:profiles!support_tickets_assigned_to_fkey (
            full_name,
            avatar_url
          )
        `)
        .eq("id", ticketId)
        .abortSignal(signal)
        .single()
      if (signal.aborted) return
      if (ticketError) {
        console.error("Error fetching ticket:", ticketError)
        toast.error("Error al cargar el ticket")
        router.push("/support")
        return
      }

      setTicket(ticketData)
      setNewStatus(ticketData.status)
      setAssigningTo(ticketData.assigned_to || "none")

      const canManage =
        (user?.role === "admin" || user?.departments?.name === "Tecnología") && ticketData.status !== "closed"
      setCanManageTicket(canManage)

      const [comments, attachments] = await Promise.allSettled([
        readRows((from, to) => supabase.from("support_comments")
          .select("*, profiles(full_name, avatar_url)").eq("ticket_id", ticketId)
          .order("created_at").order("id").range(from, to).abortSignal(signal)),
        readRows((from, to) => supabase.from("support_attachments")
          .select("*, profiles(full_name)").eq("ticket_id", ticketId)
          .order("created_at").order("id").range(from, to).abortSignal(signal)),
      ])
      if (signal.aborted) return
      setComments(comments.status === "fulfilled" ? comments.value : [])
      setAttachments(attachments.status === "fulfilled" ? attachments.value : [])
      if (comments.status === "rejected") toast.error("No se pudieron cargar los comentarios")
      if (attachments.status === "rejected") toast.error("No se pudieron cargar los adjuntos")
    } catch (error) {
      if (signal.aborted) return
      console.error("Error:", error)
      toast.error("Error al cargar los detalles del ticket")
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  const handleAddComment = async () => {
    if (!newComment.trim() || !user) return

    try {
      setSubmittingComment(true)

      const { data, error } = await supabase
        .from("support_comments")
        .insert({
          ticket_id: ticketId,
          user_id: user.id,
          content: newComment.trim(),
          is_internal: false,
        })
        .select(`
          *,
          profiles (
            full_name,
            avatar_url
          )
        `)
        .single()

      if (error) {
        console.error("Error adding comment:", error)
        toast.error("Error al agregar comentario")
        return
      }

      setComments((prev) => [...prev, data])
      setNewComment("")
      toast.success("Comentario agregado")
    } catch (error) {
      console.error("Error:", error)
      toast.error("Error al agregar comentario")
    } finally {
      setSubmittingComment(false)
    }
  }

  const handleStatusUpdate = async () => {
    if (!ticket || !canManageTicket || ticket.status === "closed") {
      toast.error("No se puede modificar un ticket cerrado")
      return
    }

    try {
      setUpdatingTicket(true)

      const assignedToValue = assigningTo === "none" ? null : assigningTo

      const updateData: any = {
        status: newStatus,
        assigned_to: assignedToValue,
        updated_at: new Date().toISOString(),
      }

      if (newStatus === "resolved") {
        updateData.resolved_at = new Date().toISOString()
      } else if (newStatus === "closed") {
        updateData.closed_at = new Date().toISOString()
      }

      const { error: directError } = await supabase.from("support_tickets").update(updateData).eq("id", ticketId)

      if (directError) {
        console.error("Error updating ticket:", directError)
        toast.error("Error al actualizar ticket")
        return
      }

      toast.success("Ticket actualizado correctamente")
      setEditingStatus(false)
      await fetchTicketDetails()
    } catch (error) {
      console.error("Error:", error)
      toast.error("Error al actualizar ticket")
    } finally {
      setUpdatingTicket(false)
    }
  }

  const downloadAttachment = async (attachment: SupportAttachment) => {
    try {
      const response = await fetch(attachment.file_url)
      if (!response.ok) throw new Error("Archivo no disponible")
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = attachment.file_name
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (error) {
      console.error("Error downloading file:", error)
      toast.error("Error al descargar archivo")
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto p-6 min-h-[calc(100vh-4rem)]">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            <p className="mt-2 text-muted-foreground">Cargando ticket...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!ticket) {
    return (
      <div className="container mx-auto p-6 min-h-[calc(100vh-4rem)]">
        <div className="text-center py-20">
          <h2 className="text-2xl font-bold mb-2">Ticket no encontrado</h2>
          <p className="text-muted-foreground mb-4">El ticket que buscas no existe o no tienes permisos para verlo.</p>
          <Link href="/support">
            <Button>Volver a Soporte</Button>
          </Link>
        </div>
      </div>
    )
  }

  const status = statusConfig[ticket.status as keyof typeof statusConfig] ?? { icon: Ticket, color: "bg-slate-500", label: ticket.status }
  const priority = priorityConfig[ticket.priority as keyof typeof priorityConfig] ?? { color: "bg-slate-500", label: ticket.priority }
  const StatusIcon = status.icon

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 max-w-6xl"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div>
           <Button variant="ghost" size="sm" asChild className="pl-0 hover:bg-transparent hover:text-blue-600 dark:hover:text-blue-400 mb-2">
            <Link href="/support">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Soporte
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-foreground atlas-heading">
              {ticket.title}
            </h1>
            <Badge variant="outline" className="text-sm py-1 px-3 bg-white/50 dark:bg-slate-800/50">
              {ticket.ticket_number}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 flex items-center gap-2">
            Creado por <span className="font-medium text-slate-700 dark:text-slate-300">{ticket.profiles?.full_name}</span> •{" "}
            {ticket.created_at && formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true, locale: es })}
          </p>
        </div>

        <div className={`px-4 py-2 rounded-full flex items-center gap-2 ${status.color} text-white shadow-lg`}>
          <StatusIcon className="h-5 w-5" />
          <span className="font-bold">{status.label}</span>
        </div>
      </motion.div>

      <Workbench title="Gestión del ticket" mode="record" summary={
        <div className="space-y-6">
              {/* Status & Assignment */}
              <motion.div variants={itemVariants}>
                <Card className="bg-card">
                  <CardHeader>
                    <CardTitle className="text-lg">Gestión del Ticket</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {editingStatus && canManageTicket ? (
                      <div className="space-y-4">
                        <div>
                          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Estado:</label>
                          <Select value={newStatus} onValueChange={setNewStatus}>
                            <SelectTrigger className="mt-1 bg-white/50 dark:bg-slate-800/50">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="open">Abierto</SelectItem>
                              <SelectItem value="in_progress">En Progreso</SelectItem>
                              <SelectItem value="resolved">Resuelto</SelectItem>
                              <SelectItem value="closed">Cerrado</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div>
                          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Asignar a:</label>
                          <Select value={assigningTo} onValueChange={setAssigningTo}>
                            <SelectTrigger className="mt-1 bg-white/50 dark:bg-slate-800/50">
                              <SelectValue placeholder="Sin asignar" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Sin asignar</SelectItem>
                              {techUsers.map((techUser) => (
                                <SelectItem key={techUser.id} value={techUser.id}>
                                  <div className="flex items-center gap-2">
                                    <span>{techUser.full_name}</span>
                                    <Badge variant="secondary" className="text-xs">
                                      {techUser.role === "admin" ? "Admin" : techUser.department_name}
                                    </Badge>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {techUsers.length === 0 && (
                            <p className="text-xs text-muted-foreground mt-1">No hay usuarios de tecnología disponibles</p>
                          )}
                        </div>

                        <div className="flex gap-2 pt-2">
                          <Button size="sm" onClick={handleStatusUpdate} disabled={updatingTicket} className="flex-1 bg-primary hover:bg-primary/90">
                            <Save className="h-4 w-4 mr-1" />
                            Guardar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingStatus(false)
                              setNewStatus(ticket.status)
                              setAssigningTo(ticket.assigned_to || "none")
                            }}
                            disabled={updatingTicket}
                            className="flex-1"
                          >
                            <X className="h-4 w-4 mr-1" />
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between p-3 bg-muted rounded-lg border border-slate-100 dark:border-slate-800">
                          <span className="text-sm font-medium text-muted-foreground">Estado Actual</span>
                          <Badge className={`${status.color} text-white border-none shadow-sm`}>
                            {status.label}
                          </Badge>
                        </div>

                        {canManageTicket && (
                          <Button size="sm" variant="outline" onClick={() => setEditingStatus(true)} className="w-full border-blue-200 text-blue-600 hover:bg-blue-50 dark:border-blue-900 dark:text-blue-400 dark:hover:bg-blue-900/20">
                            <Edit className="h-4 w-4 mr-2" />
                            Gestionar Ticket
                          </Button>
                        )}

                        {!canManageTicket &&
                          (user?.role === "admin" || user?.departments?.name === "Tecnología") &&
                          ticket.status !== "closed" && (
                            <p className="text-xs text-center text-muted-foreground bg-muted p-2 rounded">
                              Solo el personal de Tecnología puede gestionar tickets
                            </p>
                          )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>

              {/* Details */}
              <motion.div variants={itemVariants}>
                <Card className="bg-card">
                  <CardHeader>
                    <CardTitle className="text-lg">Detalles Adicionales</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Prioridad</span>
                      <div className="mt-1">
                        <Badge className={`${priority.color} text-white border-none shadow-sm`}>
                          {priority.label}
                        </Badge>
                      </div>
                    </div>
                    <Separator />
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Categoría</span>
                      <div className="mt-1">
                        <Badge variant="secondary" className="bg-muted text-slate-700 dark:text-slate-300">
                          {categoryConfig[ticket.category as keyof typeof categoryConfig]?.label ?? ticket.category}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>

              {/* People */}
              <motion.div variants={itemVariants}>
                <Card className="bg-card">
                  <CardHeader>
                    <CardTitle className="text-lg">Personas</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Creado por</span>
                      <div className="flex items-center gap-3 mt-2 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={ticket.profiles?.avatar_url || ""} />
                          <AvatarFallback className="text-xs">
                            {ticket.profiles?.full_name
                              ?.split(" ")
                              .map((n) => n[0])
                              .join("")
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium">{ticket.profiles?.full_name}</span>
                      </div>
                    </div>

                    <Separator />

                    <div>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Asignado a</span>
                      {ticket.assigned_profile ? (
                        <div className="flex items-center gap-3 mt-2 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={ticket.assigned_profile.avatar_url || ""} />
                            <AvatarFallback className="text-xs">
                              {ticket.assigned_profile.full_name
                                ?.split(" ")
                                .map((n) => n[0])
                                .join("")
                                .toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm font-medium">{ticket.assigned_profile.full_name}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 mt-2 p-2 text-muted-foreground">
                          <User className="h-4 w-4" />
                          <span className="text-sm">Sin asignar</span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>

              {/* Timestamps */}
              <motion.div variants={itemVariants}>
                <Card className="bg-card">
                  <CardHeader>
                    <CardTitle className="text-lg">Cronología</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Creado</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">{ticket.created_at && new Date(ticket.created_at).toLocaleDateString("es-ES")}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Actualizado</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">{ticket.updated_at && new Date(ticket.updated_at).toLocaleDateString("es-ES")}</span>
                    </div>
                    {ticket.resolved_at && (
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground">Resuelto</span>
                        <span className="font-medium text-green-600 dark:text-green-400">{new Date(ticket.resolved_at).toLocaleDateString("es-ES")}</span>
                      </div>
                    )}
                    {ticket.closed_at && (
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground">Cerrado</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">{new Date(ticket.closed_at).toLocaleDateString("es-ES")}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            </div>
      }>
        <div className="space-y-6">
            {/* Ticket Details */}
            <motion.div variants={itemVariants}>
              <Card className="bg-card">
                <CardHeader>
                  <CardTitle>Descripción</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-muted p-4 rounded-lg border border-slate-100 dark:border-slate-800">
                    {ticket.description}
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Attachments */}
            {attachments.length > 0 && (
              <motion.div variants={itemVariants}>
                <Card className="bg-card">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Paperclip className="h-4 w-4 text-blue-500" />
                      Adjuntos ({attachments.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {attachments.map((attachment) => (
                        <div key={attachment.id} className="border border-border rounded-lg p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate text-slate-700 dark:text-slate-200">{attachment.file_name}</p>
                              <p className="text-xs text-muted-foreground">
                                {attachment.file_size && `${(attachment.file_size / 1024 / 1024).toFixed(2)} MB • `}
                                Por {attachment.profiles?.full_name ?? "Usuario"}
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => downloadAttachment(attachment)}
                              className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                          {attachment.file_type?.startsWith("image/") && (
                            <div className="mt-2">
                              <img
                                src={attachment.file_url || "/placeholder.svg"}
                                alt={attachment.file_name}
                                className="w-full h-32 object-cover rounded bg-muted"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Comments */}
            <motion.div variants={itemVariants}>
              <Card className="bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-blue-500" />
                    Comentarios ({comments.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                    {comments.map((comment) => (
                      <div key={comment.id} className="flex items-start gap-4 group">
                        <Avatar className="h-10 w-10 border-2 border-white dark:border-slate-700 shadow-sm">
                          <AvatarImage src={comment.profiles?.avatar_url || ""} />
                          <AvatarFallback>
                            {(comment.profiles?.full_name ?? "Usuario")
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-foreground">{(comment.profiles?.full_name ?? "Usuario")}</span>
                            <span className="text-xs text-muted-foreground">
                              {comment.created_at && formatDistanceToNow(new Date(comment.created_at), { addSuffix: true, locale: es })}
                            </span>
                          </div>
                          <div className="text-sm text-slate-700 dark:text-slate-300 bg-muted p-4 rounded-r-xl rounded-bl-xl border border-slate-100 dark:border-slate-800 shadow-sm">
                            {comment.content}
                          </div>
                        </div>
                      </div>
                    ))}

                    {comments.length === 0 && (
                      <div className="text-center py-12 bg-muted rounded-xl border border-dashed border-border">
                        <MessageSquare className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-muted-foreground">No hay comentarios aún</p>
                      </div>
                    )}
                  </div>

                  {/* Add Comment */}
                  {ticket.status !== "closed" ? (
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-start gap-4">
                        <Avatar className="h-10 w-10 border-2 border-white dark:border-slate-700 shadow-sm">
                          <AvatarImage src={user?.avatar_url || ""} />
                          <AvatarFallback>
                            {user?.full_name
                              ?.split(" ")
                              .map((n) => n[0])
                              .join("")
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 space-y-3">
                          <Textarea
                            placeholder="Escribe un comentario o respuesta..."
                            value={newComment}
                            onChange={(e) => setNewComment(e.target.value)}
                            rows={3}
                            className="bg-card border-border resize-none focus:ring-blue-500"
                          />
                          <div className="flex justify-end">
                            <Button
                              onClick={handleAddComment}
                              disabled={!newComment.trim() || submittingComment}
                              className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/10"
                            >
                              <Send className="h-4 w-4 mr-2" />
                              {submittingComment ? "Enviando..." : "Enviar Comentario"}
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-center p-4 bg-muted rounded-lg border border-border">
                        <p className="text-sm text-muted-foreground">
                          🔒 Este ticket está cerrado. No se pueden agregar más comentarios.
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          </div>
      </Workbench>
    </motion.div>
  )
}
