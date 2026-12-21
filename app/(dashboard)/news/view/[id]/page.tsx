"use client"

import { useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Edit, ArrowLeft, Calendar, User, Loader2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/lib/auth-context"
import Image from "next/image"
import Link from "next/link"

export default function ViewNewsPage({ params }: { params: Promise<{ id: string }> }) {
  const unwrappedParams = use(params)
  const { user } = useAuth()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [news, setNews] = useState<any>(null)

  useEffect(() => {
    fetchNewsItem()
  }, [unwrappedParams.id])

  const fetchNewsItem = async () => {
    try {
      const { data, error } = await supabase
        .from("news")
        .select(`
          *,
          profiles!news_created_by_fkey (full_name)
        `)
        .eq("id", unwrappedParams.id)
        .single()

      if (error) throw error

      setNews(data)
    } catch (error: any) {
      setError(`Error al cargar la noticia: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando noticia...</p>
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <h1 className="atlas-heading">Ver Noticia</h1>
          <CardDescription>No se pudo cargar la publicación</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
          <Button variant="outline" asChild>
            <Link href="/news">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Noticias
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (!news) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader className="text-center">
          <h1 className="atlas-heading">Noticia no encontrada</h1>
          <CardDescription>La noticia que buscas no existe o ha sido eliminada.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button variant="outline" asChild>
            <Link href="/news">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Noticias
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="min-w-0 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/news")}
          className="text-muted-foreground hover:text-foreground -ml-2"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Volver a Noticias
        </Button>

        {(user?.role === "admin" || user?.role === "supervisor") && (
          <Button asChild variant="outline">
            <Link href={`/news/edit/${news.id}`}>
              <Edit className="h-4 w-4 mr-2" />
              Editar Noticia
            </Link>
          </Button>
        )}
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="space-y-4 border-b border-border bg-accent/35 p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant={news.published ? "default" : "secondary"}>
              {news.published ? "Publicado" : "Borrador"}
            </Badge>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {new Date(news.created_at).toLocaleDateString("es-ES", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </span>
          </div>

          <h1 className="atlas-heading text-foreground">{news.title}</h1>

          <div className="flex items-center gap-3 pt-1">
            <div className="h-9 w-9 rounded-full flex items-center justify-center text-sm font-bold bg-primary/10 text-primary shrink-0">
              {news.profiles?.full_name?.charAt(0) || <User className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">
                {news.profiles?.full_name || "Usuario Desconocido"}
              </p>
              <p className="text-xs text-muted-foreground">Autor</p>
            </div>
          </div>
        </CardHeader>

        {news.image_url && (
          <div className="relative aspect-[16/9] max-h-[420px] w-full bg-muted border-b border-border overflow-hidden">
            <Image
              src={news.image_url || "/placeholder.svg"}
              alt={news.title}
              fill
              className="object-cover"
              priority
            />
          </div>
        )}

        <CardContent className="p-6 sm:p-8 sm:px-10 space-y-8">
          <div className="max-w-[68ch] space-y-4 text-base text-foreground/90 leading-relaxed">
            {news.content.split("\n").map((paragraph: string, i: number) =>
              paragraph.trim() ? <p key={i}>{paragraph}</p> : null
            )}
          </div>

          <div className="pt-6 border-t border-border flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Fin de la noticia</p>
            <Button variant="outline" size="sm" asChild>
              <Link href="/news">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Volver a Noticias
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
