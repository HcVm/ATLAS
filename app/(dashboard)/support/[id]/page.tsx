"use client"

import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect } from "react"
import { readRows } from "@/lib/list-reads"
import { useLatestRead } from "@/lib/use-latest-read"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, MessageSquare, Paperclip, Send, Edit, Save, X, Download, User, Ticket, Clock, CheckCircle, XCircle, Lock, Loader2 } from "lucide-react"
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
  open: { label: "Abierto", color: "bg-primary/10 text-primary border-primary/25", icon: Ticket },
  in_progress: { label: "En Progreso", color: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25", icon: Clock },
  resolved: { label: "Resuelto", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25", icon: CheckCircle },
  closed: { label: "Cerrado", color: "bg-muted text-muted-foreground border-border", icon: XCircle },
}

const priorityConfig = {
  low: { label: "Baja", color: "bg-muted text-muted-foreground border-border" },
  medium: { label: "Media", color: "bg-primary/10 text-primary border-primary/25" },
  high: { label: "Alta", color: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/25" },
  urgent: { label: "Urgente", color: "bg-destructive/10 text-destructive border-destructive/25" },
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
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando ticket...</p>
        </CardContent>
      </Card>
    )
  }

  if (!ticket) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <CardTitle>Ticket no encontrado</CardTitle>
          <CardDescription>El ticket que buscas no existe o no tienes permisos para verlo.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild>
            <Link href="/support">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Soporte
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const status = statusConfig[ticket.status as keyof typeof statusConfig] ?? { icon: Ticket, color: "bg-muted text-muted-foreground border-border", label: ticket.status }
  const priority = priorityConfig[ticket.priority as keyof typeof priorityConfig] ?? { color: "bg-muted text-muted-foreground border-border", label: ticket.priority }
  const StatusIcon = status.icon

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 max-w-6xl mx-auto space-y-6"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground -ml-2">
            <Link href="/support">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Soporte
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="atlas-heading text-foreground">{ticket.title}</h1>
            <Badge variant="outline" className="font-mono bg-muted">
              {ticket.ticket_number}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Creado por <span className="font-medium text-foreground">{ticket.profiles?.full_name}</span> ·{" "}
            {ticket.created_at && formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true, locale: es })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Badge variant="outline" className={`${status.color} gap-1.5 px-3 py-1 text-xs font-semibold`}>
            <StatusIcon className="h-3.5 w-3.5" />
            {status.label}
          </Badge>
          <Badge variant="outline" className={`${priority.color} px-3 py-1 text-xs font-semibold`}>
            Prioridad {priority.label}
          </Badge>
        </div>
      </motion.div>

      <div className="atlas-editor">
        {/* Main Column */}
        <div className="space-y-6 min-w-0">
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader>
                <CardTitle>Descripción y Adjuntos</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="whitespace-pre-wrap text-sm text-foreground/90 leading-relaxed bg-muted/50 p-4 rounded-xl border border-border">
                  {ticket.description}
                </div>

                {attachments.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-border">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Paperclip className="h-3.5 w-3.5 text-primary" />
                      Adjuntos ({attachments.length})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {attachments.map((attachment) => (
                        <div
                          key={attachment.id}
                          className="border border-border bg-muted/30 rounded-xl p-3 hover:border-primary/40 transition-colors space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate text-foreground">{attachment.file_name}</p>
                              <p className="text-xs text-muted-foreground">
                                {attachment.file_size ? `${(attachment.file_size / 1024 / 1024).toFixed(2)} MB · ` : ""}
                                Por {attachment.profiles?.full_name ?? "Usuario"}
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => downloadAttachment(attachment)}
                              aria-label={`Descargar ${attachment.file_name}`}
                              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-primary hover:bg-accent"
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                          {attachment.file_type?.startsWith("image/") && (
                            <img
                              src={attachment.file_url || "/placeholder.svg"}
                              alt={attachment.file_name}
                              className="w-full h-36 object-cover rounded-lg border border-border bg-muted"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* Comments */}
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-primary" />
                  Comentarios ({comments.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  {comments.map((comment) => (
                    <div key={comment.id} className="flex items-start gap-3">
                      <Avatar className="h-9 w-9 border border-border shrink-0">
                        <AvatarImage src={comment.profiles?.avatar_url || ""} />
                        <AvatarFallback className="text-xs bg-accent text-primary font-semibold">
                          {(comment.profiles?.full_name ?? "Usuario")
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">{comment.profiles?.full_name ?? "Usuario"}</span>
                          <span className="text-xs text-muted-foreground">
                            {comment.created_at && formatDistanceToNow(new Date(comment.created_at), { addSuffix: true, locale: es })}
                          </span>
                        </div>
                        <div className="text-sm text-foreground/90 bg-muted/50 p-3.5 rounded-r-xl rounded-bl-xl border border-border whitespace-pre-wrap">
                          {comment.content}
                        </div>
                      </div>
                    </div>
                  ))}

                  {comments.length === 0 && (
                    <div className="text-center py-10 bg-muted/30 rounded-xl border border-dashed border-border">
                      <MessageSquare className="h-7 w-7 text-muted-foreground/50 mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">No hay comentarios aún</p>
                    </div>
                  )}
                </div>

                {/* Add Comment */}
                {ticket.status !== "closed" ? (
                  <div className="pt-5 border-t border-border">
                    <div className="flex items-start gap-3">
                      <Avatar className="h-9 w-9 border border-border shrink-0 hidden sm:flex">
                        <AvatarImage src={user?.avatar_url || ""} />
                        <AvatarFallback className="text-xs bg-accent text-primary font-semibold">
                          {user?.full_name
                            ?.split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 space-y-3 min-w-0">
                        <Textarea
                          placeholder="Escribe un comentario o respuesta..."
                          value={newComment}
                          onChange={(e) => setNewComment(e.target.value)}
                          rows={3}
                          className="resize-none"
                        />
                        <div className="flex justify-end">
                          <Button onClick={handleAddComment} disabled={!newComment.trim() || submittingComment}>
                            <Send className="h-4 w-4 mr-2" />
                            {submittingComment ? "Enviando..." : "Enviar Comentario"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="pt-5 border-t border-border">
                    <div className="flex items-center justify-center gap-2 p-4 bg-muted/40 rounded-xl border border-border text-sm text-muted-foreground">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>Este ticket está cerrado. No se pueden agregar más comentarios.</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Right Sticky Rail (Consolidated to 2 Cards) */}
        <motion.aside variants={itemVariants} className="space-y-5 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Gestión y Clasificación</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {editingStatus && canManageTicket ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Estado</label>
                    <Select value={newStatus} onValueChange={setNewStatus}>
                      <SelectTrigger>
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

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Asignar a</label>
                    <Select value={assigningTo} onValueChange={setAssigningTo}>
                      <SelectTrigger>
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
                      <p className="text-xs text-muted-foreground">No hay usuarios de tecnología disponibles</p>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button size="sm" onClick={handleStatusUpdate} disabled={updatingTicket} className="flex-1">
                      <Save className="h-4 w-4 mr-1.5" />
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
                      <X className="h-4 w-4 mr-1.5" />
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Estado</span>
                    <Badge variant="outline" className={status.color}>{status.label}</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Prioridad</span>
                    <Badge variant="outline" className={priority.color}>{priority.label}</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Categoría</span>
                    <Badge variant="secondary">
                      {categoryConfig[ticket.category as keyof typeof categoryConfig]?.label ?? ticket.category}
                    </Badge>
                  </div>

                  {canManageTicket && (
                    <Button size="sm" variant="outline" onClick={() => setEditingStatus(true)} className="w-full mt-2">
                      <Edit className="h-4 w-4 mr-2" />
                      Gestionar Ticket
                    </Button>
                  )}

                  {!canManageTicket &&
                    (user?.role === "admin" || user?.departments?.name === "Tecnología") &&
                    ticket.status !== "closed" && (
                      <p className="text-xs text-center text-muted-foreground bg-muted/50 border border-border p-2.5 rounded-lg">
                        Solo el personal de Tecnología puede gestionar tickets
                      </p>
                    )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Personas y Cronología</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div>
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Solicitante</span>
                  <div className="flex items-center gap-2.5 mt-1.5">
                    <Avatar className="h-8 w-8 border border-border">
                      <AvatarImage src={ticket.profiles?.avatar_url || ""} />
                      <AvatarFallback className="text-xs bg-accent text-primary">
                        {ticket.profiles?.full_name
                          ?.split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm font-medium text-foreground truncate">{ticket.profiles?.full_name}</span>
                  </div>
                </div>

                <div>
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Asignado a</span>
                  {ticket.assigned_profile ? (
                    <div className="flex items-center gap-2.5 mt-1.5">
                      <Avatar className="h-8 w-8 border border-border">
                        <AvatarImage src={ticket.assigned_profile.avatar_url || ""} />
                        <AvatarFallback className="text-xs bg-accent text-primary">
                          {ticket.assigned_profile.full_name
                            ?.split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium text-foreground truncate">{ticket.assigned_profile.full_name}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 mt-1.5 text-muted-foreground text-sm">
                      <User className="h-4 w-4" />
                      <span>Sin asignar</span>
                    </div>
                  )}
                </div>
              </div>

              <Separator />

              <dl className="space-y-2 text-xs">
                <div className="flex justify-between items-center gap-2">
                  <dt className="text-muted-foreground">Creado</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    {ticket.created_at && new Date(ticket.created_at).toLocaleDateString("es-PE")}
                  </dd>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <dt className="text-muted-foreground">Actualizado</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    {ticket.updated_at && new Date(ticket.updated_at).toLocaleDateString("es-PE")}
                  </dd>
                </div>
                {ticket.resolved_at && (
                  <div className="flex justify-between items-center gap-2">
                    <dt className="text-muted-foreground">Resuelto</dt>
                    <dd className="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {new Date(ticket.resolved_at).toLocaleDateString("es-PE")}
                    </dd>
                  </div>
                )}
                {ticket.closed_at && (
                  <div className="flex justify-between items-center gap-2">
                    <dt className="text-muted-foreground">Cerrado</dt>
                    <dd className="font-medium text-foreground tabular-nums">
                      {new Date(ticket.closed_at).toLocaleDateString("es-PE")}
                    </dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>
        </motion.aside>
      </div>
    </motion.div>
  )
}
