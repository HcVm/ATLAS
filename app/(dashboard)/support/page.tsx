"use client"

import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"

import { Workbench } from "@/components/ui/workbench"
import { useState, useEffect, useMemo } from "react"
import { useLatestRead } from "@/lib/use-latest-read"
import { ProgressiveList } from "@/components/progressive-list"
import { readRows } from "@/lib/list-reads"
import { Plus, Search, Ticket, Clock, CheckCircle, XCircle, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
  created_at: string | null
  profiles: { full_name: string | null } | null
  assigned_profile: { full_name: string | null } | null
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

export default function SupportPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [priorityFilter, setPriorityFilter] = useState<string>("all")
  const [categoryFilter, setCategoryFilter] = useState<string>("all")
  const [activeTab, setActiveTab] = useState("all")

  // Verificar si el usuario puede ver todos los tickets (admin o departamento de Tecnología)
  const canViewAllTickets = user?.role === "admin" || user?.departments?.name === "Tecnología"

  useEffect(() => {
    if (user) {
      fetchTickets()
    }
  }, [user, selectedCompany])

  const beginRead = useLatestRead()
  const fetchTickets = async () => {
    const signal = beginRead()
    try {
      setLoading(true)

      const companyId = selectedCompany?.id || user?.company_id
      if (!companyId) {
        console.log("No company ID available")
        setTickets([])
        return
      }

      const data = await readRows((from, to) => {
        let query = supabase
          .from("support_tickets")
          .select(`
            id, title, description, ticket_number, status, priority, category, created_by, assigned_to, created_at,
            profiles!support_tickets_created_by_fkey (
              full_name
            ),
            assigned_profile:profiles!support_tickets_assigned_to_fkey (
              full_name
            )
          `)
          .eq("company_id", companyId)
          .order("created_at", { ascending: false })

        // Si no puede ver todos, filtrar solo los suyos
        if (!canViewAllTickets) {
          query = query.or(`created_by.eq.${user?.id},assigned_to.eq.${user?.id}`)
        }
        return query.order("id").range(from, to).abortSignal(signal)
      })
      if (!signal.aborted) setTickets(data)
    } catch (error) {
      if (signal.aborted) return
      console.error("Error:", error)
      toast.error("Error al cargar los tickets")
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  const filteredTickets = useMemo(() => tickets.filter((ticket) => {
    const matchesSearch =
      ticket.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.ticket_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.description.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesStatus = statusFilter === "all" || ticket.status === statusFilter
    const matchesPriority = priorityFilter === "all" || ticket.priority === priorityFilter
    const matchesCategory = categoryFilter === "all" || ticket.category === categoryFilter

    let matchesTab = true
    if (activeTab === "my") {
      matchesTab = ticket.created_by === user?.id
    } else if (activeTab === "assigned" && canViewAllTickets) {
      matchesTab = ticket.assigned_to === user?.id
    }

    return matchesSearch && matchesStatus && matchesPriority && matchesCategory && matchesTab
  }), [tickets, searchTerm, statusFilter, priorityFilter, categoryFilter, activeTab, user?.id, canViewAllTickets])

  const stats = useMemo(() => {
    const result = { total: tickets.length, open: 0, in_progress: 0, resolved: 0, my_tickets: 0 }
    for (const ticket of tickets) {
      const { status } = ticket
      if (status === "open" || status === "in_progress" || status === "resolved") result[status]++
      if (ticket.created_by === user?.id) result.my_tickets++
    }
    return result
  }, [tickets, user?.id])

  if (loading) {
    return (
      <div className="container mx-auto p-6 min-h-[calc(100vh-4rem)]">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            <p className="mt-2 text-muted-foreground">Cargando tickets...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 space-y-6"
    >
      {/* Header */}
      <motion.div variants={itemVariants}>
        <ClarityPageHeader
          eyebrow={selectedCompany?.name || "Atención"}
          title="Soporte Técnico"
          description={canViewAllTickets ? "Gestiona todos los tickets de soporte" : "Gestiona tus tickets de soporte"}
          actions={
            <Button asChild size="sm" className="h-9 px-4">
              <Link href="/support/new">
                <Plus className="h-4 w-4 mr-1.5" />
                Nuevo ticket
              </Link>
            </Button>
          }
        />
      </motion.div>

      {/* Interactive Status Filter Cards */}
      <Workbench title="Tickets" summary={
        <motion.div variants={itemVariants} className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <ClarityFilterCard
            label="Total"
            value={stats.total}
            note="Tickets visibles"
            tone="neutral"
            active={statusFilter === "all"}
            onClick={() => setStatusFilter("all")}
          />
          <ClarityFilterCard
            label="Abiertos"
            value={stats.open}
            note="Pendientes de atención"
            tone="coral"
            active={statusFilter === "open"}
            onClick={() => setStatusFilter("open")}
          />
          <ClarityFilterCard
            label="En Progreso"
            value={stats.in_progress}
            note="En diagnóstico"
            tone="neutral"
            active={statusFilter === "in_progress"}
            onClick={() => setStatusFilter("in_progress")}
          />
          <ClarityFilterCard
            label="Resueltos"
            value={stats.resolved}
            note="Cerrados con éxito"
            tone="emerald"
            active={statusFilter === "resolved"}
            onClick={() => setStatusFilter("resolved")}
          />
        </motion.div>
      }>
        {/* Inline Filter Strip */}
        <motion.div variants={itemVariants} className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar tickets por asunto o código..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 bg-card"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger className="w-[165px] bg-card">
                <SelectValue placeholder="Prioridad" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las prioridades</SelectItem>
                <SelectItem value="low">Baja</SelectItem>
                <SelectItem value="medium">Media</SelectItem>
                <SelectItem value="high">Alta</SelectItem>
                <SelectItem value="urgent">Urgente</SelectItem>
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[170px] bg-card">
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las categorías</SelectItem>
                <SelectItem value="hardware">Hardware</SelectItem>
                <SelectItem value="software">Software</SelectItem>
                <SelectItem value="network">Red</SelectItem>
                <SelectItem value="email">Email</SelectItem>
                <SelectItem value="system">Sistema</SelectItem>
                <SelectItem value="other">Otro</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </motion.div>

        {/* Tabs */}
        <motion.div variants={itemVariants}>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="all">Todos</TabsTrigger>
              <TabsTrigger value="my">Mis Tickets</TabsTrigger>
              {canViewAllTickets && <TabsTrigger value="assigned">Asignados a mí</TabsTrigger>}
            </TabsList>

            <TabsContent value={activeTab} className="mt-0">
              {filteredTickets.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 px-4 text-center">
                  <Ticket className="mb-3 h-7 w-7 text-muted-foreground/60" />
                  <h3 className="text-base font-semibold text-foreground">No hay tickets</h3>
                  <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                    {searchTerm || statusFilter !== "all" || priorityFilter !== "all" || categoryFilter !== "all"
                      ? "No se encontraron tickets con los filtros aplicados."
                      : selectedCompany
                        ? `No hay tickets de soporte para ${selectedCompany.name}.`
                        : "No tienes tickets de soporte aún."}
                  </p>
                  <Button asChild size="sm" className="mt-4 rounded-xl">
                    <Link href="/support/new">
                      <Plus className="mr-1.5 h-4 w-4" />
                      Crear primer ticket
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
                  <ProgressiveList
                    key={JSON.stringify([searchTerm, statusFilter, priorityFilter, categoryFilter, activeTab, user?.id, canViewAllTickets])}
                    rows={filteredTickets}
                  >
                    {(ticket) => {
                      const status = statusConfig[ticket.status as keyof typeof statusConfig]
                      const priority = priorityConfig[ticket.priority as keyof typeof priorityConfig]
                      const category = categoryConfig[ticket.category as keyof typeof categoryConfig]
                      const dotColor =
                        ticket.status === "resolved" || ticket.status === "closed"
                          ? "bg-emerald-500"
                          : ticket.status === "open"
                            ? "bg-[#F49050]"
                            : "bg-zinc-400"
                      return (
                        <div
                          key={ticket.id}
                          className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link href={`/support/${ticket.id}`} className="truncate text-sm font-semibold text-foreground hover:underline">
                                {ticket.title}
                              </Link>
                              <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                                {ticket.ticket_number}
                              </span>
                            </div>
                            <p className="truncate text-xs text-muted-foreground">
                              {category?.label ?? ticket.category}
                              {" · "}
                              Por {ticket.profiles?.full_name || "Usuario"}
                              {ticket.assigned_profile ? ` → ${ticket.assigned_profile.full_name}` : ""}
                              {ticket.created_at
                                ? ` · ${formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true, locale: es })}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/85">
                              <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                              {status?.label ?? ticket.status}
                            </span>
                            <span className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                              {priority?.label ?? ticket.priority}
                            </span>
                          </div>

                          <div className="flex items-center justify-end sm:shrink-0">
                            <Button variant="outline" size="sm" asChild className="h-8 rounded-lg px-3 text-xs">
                              <Link href={`/support/${ticket.id}`}>Ver ticket</Link>
                            </Button>
                          </div>
                        </div>
                      )
                    }}
                  </ProgressiveList>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </motion.div>
      </Workbench>
    </motion.div>
  )
}
