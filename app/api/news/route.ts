import { type NextRequest, NextResponse } from "next/server"
import { getAuthenticatedActor, resolveScopedCompanyId } from "@/lib/server-auth"

export async function POST(request: NextRequest) {
  try {
    const actor = await getAuthenticatedActor()
    if (!actor) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    if (!actor.isAdmin && actor.profile.role !== "supervisor") {
      return NextResponse.json({ error: "Sin permisos para crear noticias" }, { status: 403 })
    }

    const body = await request.json()
    const { title, content, image } = body

    if (!title || !content) {
      return NextResponse.json({ error: "Título y contenido son requeridos" }, { status: 400 })
    }

    const scoped = resolveScopedCompanyId(actor, body.company_id)
    if (scoped.error) return scoped.error
    if (!scoped.companyId) {
      return NextResponse.json({ error: "company_id es requerido" }, { status: 400 })
    }

    const { data: news, error: newsError } = await actor.client
      .from("news")
      .insert({
        title,
        content,
        image_url: image || null,
        created_by: actor.user.id,
        published: true,
        company_id: scoped.companyId,
      })
      .select()
      .single()

    if (newsError) {
      console.error("Error creating news:", newsError)
      return NextResponse.json({ error: "Error al crear la noticia" }, { status: 500 })
    }

    return NextResponse.json({ success: true, news })
  } catch (error) {
    console.error("Error in news API:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const actor = await getAuthenticatedActor()
    if (!actor) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    const url = new URL(request.url)
    const requestedCompanyId = url.searchParams.get("company_id")
    const scoped = resolveScopedCompanyId(actor, requestedCompanyId)
    if (scoped.error) return scoped.error

    let query = actor.client
      .from("news")
      .select(`
        *,
        profiles!news_created_by_fkey (full_name)
      `)
      .eq("published", true)
      .order("created_at", { ascending: false })

    if (scoped.companyId && (requestedCompanyId || !actor.isAdmin)) {
      query = query.eq("company_id", scoped.companyId)
    }

    const { data: news, error } = await query

    if (error) {
      console.error("Error fetching news:", error)
      return NextResponse.json({ error: "Error al obtener noticias" }, { status: 500 })
    }

    return NextResponse.json({ news })
  } catch (error) {
    console.error("Error in news API:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
