import { type NextRequest, NextResponse } from "next/server"
import { canAccessCompany, getAuthenticatedActor, isValidUuid } from "@/lib/server-auth"

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getAuthenticatedActor()
    if (!actor) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    if (!actor.isAdmin && actor.profile.role !== "supervisor") {
      return NextResponse.json({ error: "Sin permisos para eliminar noticias" }, { status: 403 })
    }

    const { id: newsId } = await params
    if (!isValidUuid(newsId)) {
      return NextResponse.json({ error: "Noticia inválida" }, { status: 400 })
    }

    const { data: newsItem, error: fetchError } = await actor.client
      .from("news")
      .select("id, company_id")
      .eq("id", newsId)
      .maybeSingle()

    if (fetchError || !newsItem) {
      return NextResponse.json({ error: "Noticia no encontrada" }, { status: 404 })
    }

    if (!canAccessCompany(actor, newsItem.company_id)) {
      return NextResponse.json({ error: "Sin permisos para eliminar esta noticia" }, { status: 403 })
    }

    const { error: deleteError } = await actor.client.from("news").delete().eq("id", newsId)

    if (deleteError) {
      console.error("Error deleting news:", deleteError)
      return NextResponse.json({ error: "Error al eliminar la noticia" }, { status: 500 })
    }

    return NextResponse.json({ success: true, message: "Noticia eliminada correctamente" })
  } catch (error) {
    console.error("Error in delete news API:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
