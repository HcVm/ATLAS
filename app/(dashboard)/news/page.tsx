"use client"

import { ClarityPageHeader, ClarityFilterCard } from "@/components/ui/clarity-header"

import { useState, useEffect, useMemo } from "react"
import { useLatestRead } from "@/lib/use-latest-read"
import { ProgressiveList } from "@/components/progressive-list"
import { readRows } from "@/lib/list-reads"
import { Plus, Search, Newspaper, Edit, Trash2, Eye, Calendar, User, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import { useCompany } from "@/lib/company-context"
import { toast } from "@/hooks/use-toast"
import Link from "next/link"

export default function NewsPage() {
  const { user } = useAuth()
  const { selectedCompany } = useCompany()
  const [news, setNews] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean
    newsItem: any | null
    isDeleting: boolean
  }>({
    open: false,
    newsItem: null,
    isDeleting: false,
  })

  useEffect(() => {
    if (user && (user.role === "admin" || user.role === "supervisor")) {
      fetchNews()
    }
  }, [user, selectedCompany])

  const beginRead = useLatestRead()
  const fetchNews = async () => {
    const signal = beginRead()
    try {
      const data = await readRows((from, to) => {
        let query = supabase
          .from("news")
          .select(`
            *,
            profiles!news_created_by_fkey (full_name)
          `)
          .order("created_at", { ascending: false })

        // Filtrar por empresa seleccionada si el usuario es admin
        if (user?.role === "admin" && selectedCompany) {
          query = query.eq("company_id", selectedCompany.id)
        }
        // Si no es admin, aplicar filtros normales de permisos
        else if (user && user.role !== "admin" && user.company_id) {
          query = query.eq("company_id", user.company_id)
        }
        return query.order("id").range(from, to).abortSignal(signal)
      })
      if (!signal.aborted) setNews(data)
    } catch (error) {
      if (signal.aborted) return
      console.error("Error fetching news:", error)
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  const togglePublished = async (id: string, published: boolean) => {
    try {
      const { error } = await supabase.from("news").update({ published: !published }).eq("id", id)

      if (error) throw error

      setNews(news.map((item) => (item.id === id ? { ...item, published: !published } : item)))

      toast({
        title: published ? "Noticia despublicada" : "Noticia publicada",
        description: `La noticia ha sido ${published ? "despublicada" : "publicada"} correctamente.`,
      })
    } catch (error) {
      console.error("Error updating news:", error)
      toast({
        title: "Error",
        description: "No se pudo actualizar el estado de la noticia.",
        variant: "destructive",
      })
    }
  }

  const handleDeleteClick = (newsItem: any) => {
    setDeleteDialog({
      open: true,
      newsItem,
      isDeleting: false,
    })
  }

  const handleDeleteConfirm = async () => {
    if (!deleteDialog.newsItem) return

    try {
      setDeleteDialog((prev) => ({ ...prev, isDeleting: true }))

      const response = await fetch(`/api/news/${deleteDialog.newsItem.id}`, {
        method: "DELETE",
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Error al eliminar la noticia")
      }

      setNews(news.filter((item) => item.id !== deleteDialog.newsItem.id))

      toast({
        title: "Noticia eliminada",
        description: "La noticia ha sido eliminada correctamente.",
      })

      setDeleteDialog({
        open: false,
        newsItem: null,
        isDeleting: false,
      })
    } catch (error: any) {
      console.error("Error deleting news:", error)
      toast({
        title: "Error al eliminar",
        description: error.message || "No se pudo eliminar la noticia",
        variant: "destructive",
      })
      setDeleteDialog((prev) => ({ ...prev, isDeleting: false }))
    }
  }

  const handleSync = async () => {
    try {
      setSyncing(true)
      const response = await fetch("/api/webhooks/scrape-news", {
        method: "POST",
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.error || "Error en la sincronización")

      toast({
        title: "Sincronización completada",
        description: data.message,
      })

      fetchNews() // Refresh list
    } catch (error: any) {
      console.error("Sync error:", error)
      toast({
        title: "Error",
        description: error.message || "Falló la sincronización",
        variant: "destructive",
      })
    } finally {
      setSyncing(false)
    }
  }

  const filteredNews = useMemo(() => news.filter(
    (item) =>
      item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.content.toLowerCase().includes(searchTerm.toLowerCase()),
  ), [news, searchTerm])

  if (user?.role !== "admin" && user?.role !== "supervisor") {
    return (
      <div className="text-center py-10">
        <h1 className="atlas-heading">Acceso Denegado</h1>
        <p className="text-muted-foreground">No tienes permisos para acceder a esta página.</p>
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-6">
      <ClarityPageHeader
        eyebrow={selectedCompany ? selectedCompany.name : "Comunicación"}
        title="Noticias"
        description="Publica comunicados y avisos para la organización"
        actions={
          <>
            {(user?.role === "admin" || user?.role === "supervisor") && (
              <Button variant="outline" size="sm" onClick={handleSync} disabled={syncing} className="h-9">
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Sincronizando..." : "Sincronizar Perú Compras"}
              </Button>
            )}
            <Button asChild size="sm" className="h-9 px-4">
              <Link href="/news/create">
                <Plus className="h-4 w-4 mr-1.5" />
                <span className="hidden sm:inline">Nueva noticia</span>
                <span className="sm:hidden">Crear</span>
              </Link>
            </Button>
          </>
        }
      />

      {/* Summary Row */}
      <div className="grid grid-cols-3 gap-3.5">
        <ClarityFilterCard label="Total" value={news.length} note="Comunicados" tone="neutral" />
        <ClarityFilterCard label="Publicadas" value={news.filter((n) => n.published).length} note="Visibles al equipo" tone="emerald" />
        <ClarityFilterCard label="Borradores" value={news.filter((n) => !n.published).length} note="En edición" tone="coral" />
      </div>

      {/* Inline Search */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar noticias por título o contenido..."
          className="pl-9 bg-card"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="rounded-2xl border border-border bg-card py-20 text-center">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-border border-t-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">Cargando noticias...</p>
        </div>
      ) : filteredNews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card py-16 px-4 text-center">
          <Newspaper className="mx-auto mb-3 h-7 w-7 text-muted-foreground/60" />
          <h3 className="text-base font-semibold text-foreground">No hay noticias publicadas</h3>
          <p className="mt-1 max-w-sm mx-auto text-sm text-muted-foreground">
            Crea el primer comunicado para mantener informado al equipo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ProgressiveList key={JSON.stringify([searchTerm])} rows={filteredNews}>
            {(item) => (
              <div
                key={item.id}
                className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-foreground/30"
              >
                <div className="relative h-44 w-full bg-muted overflow-hidden border-b border-border">
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Newspaper className="h-8 w-8 text-muted-foreground/40" />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      togglePublished(item.id, item.published)
                    }}
                    className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-2.5 py-1 text-[11px] font-medium text-foreground backdrop-blur-sm"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${item.published ? "bg-emerald-500" : "bg-[#F49050]"}`} />
                    {item.published ? "Publicado" : "Borrador"}
                  </button>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <p className="mb-2 text-xs text-muted-foreground">
                    {new Date(item.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}
                  </p>
                  <h3 className="mb-2 line-clamp-2 text-base font-semibold leading-snug text-foreground">
                    {item.title}
                  </h3>
                  <p className="mb-4 flex-1 line-clamp-2 text-sm text-muted-foreground">
                    {item.content || "Sin contenido de texto..."}
                  </p>
                  <div className="mt-auto flex items-center justify-between border-t border-border pt-3.5">
                    <span className="truncate text-xs text-muted-foreground">
                      {item.profiles?.full_name || "Equipo"}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground" asChild>
                        <Link href={`/news/view/${item.id}`}><Eye className="h-4 w-4" /></Link>
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground" asChild>
                        <Link href={`/news/edit/${item.id}`}><Edit className="h-4 w-4" /></Link>
                      </Button>
                      {(user?.role === "admin" || user?.role === "supervisor") && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                          onClick={() => handleDeleteClick(item)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </ProgressiveList>
        </div>
      )}

      <DeleteConfirmationDialog
        open={deleteDialog.open}
        onOpenChange={(open) => setDeleteDialog((prev) => ({ ...prev, open }))}
        onConfirm={handleDeleteConfirm}
        title="Eliminar Noticia"
        description="¿Estás seguro de que deseas eliminar esta noticia? Esta acción eliminará permanentemente la noticia y no se podrá recuperar."
        itemName={deleteDialog.newsItem?.title}
        isDeleting={deleteDialog.isDeleting}
      />
    </div>
  )
}
