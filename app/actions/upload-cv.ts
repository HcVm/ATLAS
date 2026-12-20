"use server"

import { z } from "zod"
import { supabaseAdmin } from "@/lib/supabase-admin"

const jobId = z.string().uuid()
const applicant = z.object({
  first_name: z.string().trim().min(2).max(100),
  last_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(6).max(40),
  linkedin_url: z.union([z.literal(""), z.string().max(500).url().startsWith("https://")]),
  salary_expectation: z.string().trim().min(1).max(80),
  cover_letter: z.string().max(4000),
})

// Proyección pública explícita. Nunca devolver datos de postulantes ni vacantes internas.
export async function publishedJobs(id?: string) {
  if (id !== undefined && !jobId.safeParse(id).success) return []
  let query = supabaseAdmin.from("job_postings")
    .select("id,title,description,location,type,salary_min,salary_max,created_at,department_id,departments:department_id(name),companies:company_id(name,logo_url)")
    .eq("status", "published")
  if (id) query = query.eq("id", id)
  const { data, error } = await query.order("created_at", { ascending: false })
  if (error) throw new Error("No se pudieron consultar las vacantes.")
  return data
}

const formats = {
  pdf: ["application/pdf", "255044462d"],
  doc: ["application/msword", "d0cf11e0a1b11ae1"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "504b0304"],
  png: ["image/png", "89504e470d0a1a0a"],
  jpg: ["image/jpeg", "ffd8ff"],
}

async function documentFile(file: FormDataEntryValue | null, certificate = false) {
  if (!file || typeof file === "string" || !file.size || file.size > 4 * 1024 * 1024) return null
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/^jpeg$/, "jpg")
  if (!extension || !Object.hasOwn(formats, extension)) return null
  if (!certificate && ["jpg", "png"].includes(extension)) return null
  const [type, header] = formats[extension as keyof typeof formats]
  if (file.type !== type) return null
  const bytes = Buffer.from(await file.arrayBuffer())
  if (!bytes.subarray(0, 8).toString("hex").startsWith(header)) return null
  return { bytes, type, extension }
}

export async function submitApplication(id: string, form: FormData) {
  if (!jobId.safeParse(id).success || !(form instanceof FormData)) return { error: "Vacante no disponible." }
  const fields = applicant.safeParse(Object.fromEntries(form))
  if (!fields.success) return { error: "Revisa los datos de la postulación y el enlace de LinkedIn." }
  const { salary_expectation, cover_letter, linkedin_url, ...contact } = fields.data
  if ([salary_expectation, cover_letter].some(text => text.includes("[CERTIFICADO ANTECEDENTES]"))) {
    return { error: "Revisa el texto de la postulación." }
  }
  const cv = await documentFile(form.get("cv"))
  const cert = await documentFile(form.get("certificate"), true)
  if (!cv || (form.has("certificate") && !cert) || cv.bytes.length + (cert?.bytes.length || 0) > 4 * 1024 * 1024) {
    return { error: "Revisa los formatos y el tamaño conjunto de los archivos (máximo 4 MB)." }
  }
  const available = async () => {
    const { data } = await supabaseAdmin.from("job_postings").select("id").eq("id", id).eq("status", "published").maybeSingle()
    return !!data
  }
  if (!(await available())) return { error: "La vacante ya no acepta postulaciones." }
  const bucket = supabaseAdmin.storage.from("candidates_cv")
  const paths: string[] = []
  const candidateId = crypto.randomUUID()
  let candidateCreated = false
  async function upload(file: NonNullable<typeof cv>) {
    const key = id + "/" + crypto.randomUUID() + "." + file.extension
    const { error } = await bucket.upload(key, file.bytes, { contentType: file.type, upsert: false })
    if (error) throw error
    paths.push(key)
    return "/api/files/candidates_cv/" + key
  }
  try {
    const resume_url = await upload(cv)
    const certificate = cert ? await upload(cert) : null
    if (!(await available())) throw new Error("Vacante cerrada")
    const { error } = await supabaseAdmin.from("candidates").insert({
      ...contact, id: candidateId, linkedin_url: linkedin_url || null, resume_url, source: "website",
    })
    if (error) throw error
    candidateCreated = true
    const notes = "Pretensión Salarial: " + salary_expectation + "\n\n" + cover_letter +
      (certificate ? "\n\n[CERTIFICADO ANTECEDENTES]: " + certificate : "")
    const result = await supabaseAdmin.from("job_applications").insert({
      job_id: id, candidate_id: candidateId, stage: "applied", notes,
    })
    if (result.error) throw result.error
    return { error: null }
  } catch {
    if (candidateCreated) {
      const check = await supabaseAdmin.from("job_applications").select("id")
        .eq("job_id", id).eq("candidate_id", candidateId).maybeSingle()
      if (check.data) return { error: null }
      if (check.error) return { error: "No se pudo comprobar la recepción de la postulación." }
      await supabaseAdmin.from("candidates").delete().eq("id", candidateId)
    }
    if (paths.length) await bucket.remove(paths)
    return { error: "No se pudo registrar la postulación. Comprueba la vacante y vuelve a intentarlo." }
  }
}
