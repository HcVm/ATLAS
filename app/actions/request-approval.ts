"use server"

import { readRows } from "@/lib/list-reads"
import { createAuthenticatedServerClient, createServiceClient } from "@/lib/supabase-server"
import type { ApprovalData, RequestWithDetails } from "@/lib/requests-db"

async function reviewer() {
  const client = await createAuthenticatedServerClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) return null
  const { data: profile } = await client.from("profiles").select("id,role,company_id").eq("id", user.id).single()
  if (!profile || !["admin", "supervisor"].includes(profile.role ?? "")) return null
  return { client, profile }
}

// Las asignaciones son administradas por la empresa. Comprobar área y tipo
// en la misma fila, sin combinar permisos de asignaciones distintas.
async function assignments(userId: string, companyId: string) {
  const { data, error } = await createServiceClient().from("request_approvers")
    .select("department_id,request_types").eq("company_id", companyId)
    .eq("approver_user_id", userId).eq("is_active", true)
  if (error) throw error
  return (request: { department_id: string | null; request_type: string | null }) =>
    data.some(rule => (!rule.department_id || rule.department_id === request.department_id)
      && !!request.request_type && rule.request_types.some(type => type === request.request_type))
}

export async function assignedRequests(): Promise<RequestWithDetails[]> {
  const actor = await reviewer()
  if (!actor || actor.profile.role !== "supervisor" || !actor.profile.company_id) return []
  const matches = await assignments(actor.profile.id, actor.profile.company_id)
  const companyId = actor.profile.company_id
  const data = await readRows((from, to) => actor.client.from("requests_with_details").select("*")
    .eq("company_id", companyId).neq("user_id", actor.profile.id)
    .order("created_at", { ascending: false }).order("id").range(from, to))
  return data.filter(matches) as RequestWithDetails[]
}

export async function reviewRequest(id: string, version: string, decision: ApprovalData) {
  const actor = await reviewer()
  const denied = { error: "No tienes autorización para evaluar esta solicitud." }
  const stale = { error: "La solicitud cambió. Actualiza la lista antes de evaluarla." }
  if (!actor || typeof id !== "string" || typeof version !== "string" || !version || !decision) return denied
  const { client, profile } = actor
  const { data: request } = await client.from("employee_requests")
    .select("user_id,company_id,department_id,request_type,status,updated_at").eq("id", id).single()
  if (!request || request.user_id === profile.id) return denied
  if (profile.role === "supervisor") {
    if (profile.company_id !== request.company_id) return denied
    const matches = await assignments(profile.id, request.company_id)
    if (!matches(request)) return denied
  }
  if (!request.status || request.updated_at !== version) return stale
  const next = decision.status
  const allowed = request.status === "APROBADA" ? ["EJECUTADA", "CANCELADA"]
    : request.status === "INGRESADA" || request.status === "EN_GESTION"
      ? ["EN_GESTION", "APROBADA", "DESAPROBADA", "CANCELADA"] : []
  if (!allowed.includes(next) || next === request.status) return stale
  const comment = typeof decision.review_comments === "string" ? decision.review_comments.trim() || null : null
  if (next === "DESAPROBADA" && !comment) return { error: "Indica el motivo del rechazo." }

  // La delegación se limita a la empresa del perfil y al registro leído en su sesión.
  const writer = profile.company_id === request.company_id ? createServiceClient() : client
  const timestamp = new Date().toISOString()
  const { data, error } = await writer.from("employee_requests")
    .update({ status: next, reviewed_by: profile.id, reviewed_at: timestamp, updated_at: timestamp, review_comments: comment })
    .eq("id", id).eq("company_id", request.company_id).eq("user_id", request.user_id)
    .eq("request_type", request.request_type).eq("updated_at", version).eq("status", request.status).select("id").maybeSingle()
  if (error) return { error: "No se pudo guardar la evaluación." }
  return data ? { error: null } : stale
}
