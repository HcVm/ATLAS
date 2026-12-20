"use client"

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
      <motion.div variants={itemVariants} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-foreground atlas-heading">
            <Ticket className="h-8 w-8 text-blue-600" />
            Soporte Técnico
          </h1>
          <p className="text-muted-foreground mt-1">
            {canViewAllTickets ? "Gestiona todos los tickets de soporte" : "Gestiona tus tickets de soporte"}
            {selectedCompany && <span className="ml-2 text-primary font-medium">- {selectedCompany.name}</span>}
          </p>
        </div>
        <Link href="/support/new">
          <Button className="shadow-lg shadow-primary/10 bg-primary hover:bg-primary/90 text-primary-foreground border-none">
            <Plus className="h-4 w-4 mr-2" />
            Nuevo Ticket
          </Button>
        </Link>
      </motion.div>

      {/* Stats Cards */}
      <Workbench title="Tickets" summary={
        <motion.div variants={itemVariants} className="atlas-metrics">
            <Card className="bg-card overflow-hidden hover:scale-[1.02] transition-transform duration-300">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total</CardTitle>
                <Ticket className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{stats.total}</div>
              </CardContent>
            </Card>

            <Card className="bg-card overflow-hidden hover:scale-[1.02] transition-transform duration-300">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Abiertos</CardTitle>
                <AlertCircle className="h-4 w-4 text-blue-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-600">{stats.open}</div>
              </CardContent>
            </Card>

            <Card className="bg-card overflow-hidden hover:scale-[1.02] transition-transform duration-300">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">En Progreso</CardTitle>
                <Clock className="h-4 w-4 text-yellow-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-600">{stats.in_progress}</div>
              </CardContent>
            </Card>

            <Card className="bg-card overflow-hidden hover:scale-[1.02] transition-transform duration-300">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Resueltos</CardTitle>
                <CheckCircle className="h-4 w-4 text-green-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{stats.resolved}</div>
              </CardContent>
            </Card>
          </motion.div>
      }>
        {/* Filters */}
        <motion.div variants={itemVariants}>
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Filtros</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                    <Input
                      placeholder="Buscar tickets..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10 bg-white/50 dark:bg-slate-800/50 border-border"
                    />
                  </div>
                </div>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full sm:w-[180px] bg-white/50 dark:bg-slate-800/50 border-border">
                    <SelectValue placeholder="Estado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    <SelectItem value="open">Abierto</SelectItem>
                    <SelectItem value="in_progress">En Progreso</SelectItem>
                    <SelectItem value="resolved">Resuelto</SelectItem>
                    <SelectItem value="closed">Cerrado</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="w-full sm:w-[180px] bg-white/50 dark:bg-slate-800/50 border-border">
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
                  <SelectTrigger className="w-full sm:w-[180px] bg-white/50 dark:bg-slate-800/50 border-border">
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
            </CardContent>
          </Card>
        </motion.div>

        {/* Tabs */}
        <motion.div variants={itemVariants}>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm p-1 rounded-xl border border-border mb-6">
              <TabsTrigger value="all" className="rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-700 data-[state=active]:shadow-sm">Todos</TabsTrigger>
              <TabsTrigger value="my" className="rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-700 data-[state=active]:shadow-sm">Mis Tickets</TabsTrigger>
              {canViewAllTickets && <TabsTrigger value="assigned" className="rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-700 data-[state=active]:shadow-sm">Asignados a mí</TabsTrigger>}
            </TabsList>

            <TabsContent value={activeTab} className="space-y-4">
              {filteredTickets.length === 0 ? (
                <Card className="bg-card">
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <Ticket className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="text-lg font-semibold mb-2 text-foreground">No hay tickets</h3>
                    <p className="text-muted-foreground text-center mb-4">
                      {searchTerm || statusFilter !== "all" || priorityFilter !== "all" || categoryFilter !== "all"
                        ? "No se encontraron tickets con los filtros aplicados."
                        : selectedCompany
                          ? `No hay tickets de soporte para ${selectedCompany.name}.`
                          : "No tienes tickets de soporte aún."}
                    </p>
                    <Link href="/support/new">
                      <Button className="shadow-lg shadow-primary/10 bg-primary hover:bg-primary/90 text-primary-foreground border-none">
                        <Plus className="h-4 w-4 mr-2" />
                        Crear primer ticket
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4">
                  <ProgressiveList key={JSON.stringify([searchTerm, statusFilter, priorityFilter, categoryFilter, activeTab, user?.id, canViewAllTickets])} rows={filteredTickets}>{(ticket) => {
                    const status = statusConfig[ticket.status as keyof typeof statusConfig]
                    const priority = priorityConfig[ticket.priority as keyof typeof priorityConfig]
                    const category = categoryConfig[ticket.category as keyof typeof categoryConfig]
                    const StatusIcon = status?.icon ?? Ticket
                    return (
                      <Card key={ticket.id} className="hover:shadow-md transition-all duration-300 bg-card overflow-hidden group">
                        <CardHeader>
                          <div className="flex items-start justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <CardTitle className="text-lg">
                                  <Link href={`/support/${ticket.id}`} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                                    {ticket.title}
                                  </Link>
                                </CardTitle>
                                <Badge variant="outline" className="text-xs bg-muted">
                                  {ticket.ticket_number}
                                </Badge>
                              </div>
                              <CardDescription className="line-clamp-2">{ticket.description}</CardDescription>
                            </div>
                            <div className="flex flex-col items-end gap-2">
                              <div className="flex items-center gap-2">
                                <Badge className={`${priority?.color ?? "bg-slate-500"} text-white border-none shadow-sm`}>
                                  {priority?.label ?? ticket.priority}
                                </Badge>
                                <Badge variant="secondary" className="bg-muted text-slate-700 dark:text-slate-300">
                                  {category?.label ?? ticket.category}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4 text-sm text-muted-foreground">
                              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted">
                                <StatusIcon className={`h-3.5 w-3.5 ${
                                  ticket.status === 'open' ? 'text-blue-500' :
                                  ticket.status === 'in_progress' ? 'text-yellow-500' :
                                  ticket.status === 'resolved' ? 'text-green-500' : 'text-slate-500'
                                }`} />
                                <span className="font-medium text-slate-700 dark:text-slate-300">{status?.label ?? ticket.status}</span>
                              </div>
                              <span>Por: <span className="font-medium text-slate-700 dark:text-slate-300">{ticket.profiles?.full_name || "Usuario"}</span></span>
                              {ticket.assigned_profile && <span>Asignado a: <span className="font-medium text-slate-700 dark:text-slate-300">{ticket.assigned_profile.full_name}</span></span>}
                            </div>
                            <div className="text-sm text-muted-foreground font-medium">
                              {ticket.created_at && formatDistanceToNow(new Date(ticket.created_at), {
                                addSuffix: true,
                                locale: es,
                              })}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  }}</ProgressiveList>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </motion.div>
      </Workbench>
    </motion.div>
  )
}
