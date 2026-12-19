import { type NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { GoogleGenAI } from "@google/genai"

const GEMINI_API_KEY = process.env.GEMINI_API_KEY

async function getSupabaseServerClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            )
          } catch {
            // Safe when called in contexts where cookie mutation is disallowed
          }
        },
      },
    },
  )
}

async function getProductStock(supabase: any, companyId: string) {
  if (!companyId) return []
  try {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, code, current_stock, minimum_stock, unit_of_measure, is_active")
      .eq("company_id", companyId)
      .eq("is_active", true)
      .limit(10)

    if (error) throw error
    return data || []
  } catch (error) {
    console.error("Error fetching products:", error)
    return []
  }
}

async function buildLocalCopilotReply(
  supabase: any,
  companyId: string,
  departmentName: string,
  message: string,
): Promise<string> {
  const lower = message
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

  if (/(stock|producto|inventario|almacen|reponer|faltante)/.test(lower)) {
    const products = await getProductStock(supabase, companyId)
    if (products.length > 0) {
      const low = products.filter((p: any) => (p.current_stock ?? 0) <= (p.minimum_stock ?? 0))
      const lines = products.slice(0, 8).map((p: any) => {
        const flag = (p.current_stock ?? 0) <= (p.minimum_stock ?? 0) ? "⚠️" : "✅"
        return `${flag} ${p.name} (${p.code}): ${p.current_stock ?? 0} ${p.unit_of_measure || "unid."}`
      })
      return `Resumen de inventario (modo copiloto local, ${low.length} bajo mínimo):\n${lines.join("\n")}\n\nPara ver disponible prometible (ATP), reservas y plan de compras completo, abre /warehouse/supply-chain.`
    }
    return "No encontré productos activos en tu empresa. Puedes revisarlo en /warehouse/products."
  }

  if (/(cobran|vencid|cartera|margen|rentabil|finanz)/.test(lower)) {
    return "Puedes consultar rentabilidad real vs cotizada, bloqueo documental vs deuda vencida y aging de cartera directamente en /finance o /collections."
  }

  if (/(cotiz|win rate|embudo|peru compras|precio|crm)/.test(lower)) {
    return "Revisa el embudo de conversión, aprobadas sin venta y el comparador de precios de Perú Compras en /sales/intelligence."
  }

  if (/(automatiz|cron|tarea|pendiente|resumen|urgente|prioridad)/.test(lower)) {
    return "Abre /automation para ver la bandeja unificada de acciones prioritarias (críticas, altas y medias), el estado de los cron jobs y el Copiloto Operativo ATLAS con cifras reales."
  }

  if (/(crear|agregar|anadir).*(evento|recordatorio|cita)/.test(lower)) {
    return "Para crear un evento rápido, usa el formulario de calendario en este asistente o ve a /calendar indicando título, fecha y descripción."
  }

  return `Estoy operando en modo copiloto local${departmentName ? ` para ${departmentName}` : ""} (sin clave externa de Gemini configurada). Puedes usar Ctrl+K para buscar cualquier operación o ir a /automation para consultar métricas en vivo.`
}

async function searchGovernmentInfo(query: string) {
  if (!process.env.GOOGLE_SEARCH_API_KEY || !process.env.GOOGLE_SEARCH_CX) {
    return [
      {
        title: "Portales oficiales",
        snippet: `Para información actualizada sobre "${query}", consulta los portales oficiales de OSCE y Perú Compras.`,
        link: "https://www.gob.pe",
      },
    ]
  }
  try {
    const searchResults = await fetch(
      `https://www.googleapis.com/customsearch/v1?key=${process.env.GOOGLE_SEARCH_API_KEY}&cx=${process.env.GOOGLE_SEARCH_CX}&q=${encodeURIComponent(query + " site:gob.pe OR site:osce.gob.pe OR site:perucompras.gob.pe")}`,
    )

    if (searchResults.ok) {
      const data = await searchResults.json()
      return (
        data.items?.slice(0, 3).map((item: any) => ({
          title: item.title,
          snippet: item.snippet,
          link: item.link,
        })) || []
      )
    }
    return []
  } catch (error) {
    console.error("Error searching government info:", error)
    return []
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseServerClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    const body = await request.json()
    const { message, history, context } = body

    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Mensaje requerido" }, { status: 400 })
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, role, department_id, company_id")
      .eq("id", user.id)
      .single()

    let departmentName = ""
    if (profile?.department_id) {
      const { data: dept } = await supabase
        .from("departments")
        .select("name")
        .eq("id", profile.department_id)
        .single()
      departmentName = dept?.name || ""
    }

    const effectiveCompanyId =
      profile?.role === "admin" && context?.companyId
        ? String(context.companyId)
        : String(profile?.company_id || "")

    // Fallback determinista cuando no existe GEMINI_API_KEY
    if (!GEMINI_API_KEY) {
      const localReply = await buildLocalCopilotReply(
        supabase,
        effectiveCompanyId,
        departmentName,
        message,
      )
      return NextResponse.json({
        success: true,
        mode: "copilot_local",
        response: localReply,
        userId: user.id,
        timestamp: new Date().toISOString(),
      })
    }

    try {
      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY })

      const systemContext = `Eres Atlix, el asistente virtual inteligente del sistema ATLAS para una empresa que vende bienes al Estado Peruano.
Información del usuario:
- Nombre: ${profile?.full_name || "Usuario"}
- Rol: ${profile?.role || "user"}
- Departamento: ${departmentName || "No asignado"}
Responde en español de forma concisa, precisa y profesional.`

      let conversationHistory = systemContext + "\n\n"
      if (history && Array.isArray(history)) {
        history.forEach((msg: any) => {
          conversationHistory += `${msg.role === "user" ? "Usuario" : "Atlix"}: ${msg.content}\n`
        })
      }
      conversationHistory += `Usuario: ${message}\n`

      const lowerMessage = message.toLowerCase()
      let toolResponse = ""

      if (
        lowerMessage.includes("stock") ||
        lowerMessage.includes("producto") ||
        lowerMessage.includes("inventario")
      ) {
        const products = await getProductStock(supabase, effectiveCompanyId)
        if (products.length > 0) {
          toolResponse += "\n\nINVENTARIO ACTUAL:\n"
          products.forEach((p: any) => {
            const stockStatus = (p.current_stock ?? 0) <= (p.minimum_stock ?? 0) ? "BAJO" : "OK"
            toolResponse += `[${stockStatus}] ${p.name} (${p.code}): ${p.current_stock} ${p.unit_of_measure}\n`
          })
        }
      }

      if (
        lowerMessage.includes("peru compras") ||
        lowerMessage.includes("osce") ||
        lowerMessage.includes("ntp")
      ) {
        const searchResults = await searchGovernmentInfo(message)
        if (searchResults.length > 0) {
          toolResponse += "\n\nINFORMACIÓN ENCONTRADA:\n"
          searchResults.forEach((result: any, idx: number) => {
            toolResponse += `${idx + 1}. ${result.title}: ${result.snippet} (${result.link})\n`
          })
        }
      }

      const fullPrompt =
        conversationHistory + (toolResponse ? `\n[DATOS DEL SISTEMA]${toolResponse}\n` : "")

      const response = await ai.models.generateContent({
        model: "gemini-2.0-flash-lite",
        contents: fullPrompt,
      })

      return NextResponse.json({
        success: true,
        mode: "gemini",
        response: response.text || "Lo siento, no pude generar una respuesta.",
        userId: user.id,
        timestamp: new Date().toISOString(),
      })
    } catch (geminiError) {
      console.error("Gemini unavailable, falling back to local copilot:", geminiError)
      const localReply = await buildLocalCopilotReply(
        supabase,
        effectiveCompanyId,
        departmentName,
        message,
      )
      return NextResponse.json({
        success: true,
        mode: "copilot_local",
        response: localReply,
        userId: user.id,
        timestamp: new Date().toISOString(),
      })
    }
  } catch (error: any) {
    console.error("Error in /api/gemini/chat:", error)
    return NextResponse.json({ error: error.message || "Error interno del servidor" }, { status: 500 })
  }
}
