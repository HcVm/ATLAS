"use server"

import { supabaseAdmin } from "@/lib/supabase-admin"

export async function uploadCV(formData: FormData) {
    const file = formData.get("file") as File
    const jobId = formData.get("jobId") as string
    if (!file || !jobId) {
        return { error: "Faltan datos requeridos (archivo o ID del trabajo)" }
    }

    try {
        const extension = file.name.match(/\.(pdf|docx?|jpe?g|png)$/i)?.[1]
        if (!extension || !file.size || file.size > 10 * 1024 * 1024) return { error: "Archivo no válido o mayor de 10 MB" }
        const { data: job } = await supabaseAdmin.from("job_postings").select("id").eq("id", jobId)
            .eq("status", "published").maybeSingle()
        if (!job) return { error: "Convocatoria no disponible" }
        const filePath = job.id + "/" + crypto.randomUUID() + "." + extension.toLowerCase()

        const arrayBuffer = await file.arrayBuffer()
        const buffer = Buffer.from(arrayBuffer)

        const { error: uploadError, data } = await supabaseAdmin.storage
            .from('candidates_cv')
            .upload(filePath, buffer, {
                contentType: file.type,
                upsert: false
            })

        if (uploadError) {
            console.error("Server upload error:", uploadError)
            return { error: "Error subiendo el archivo al servidor: " + uploadError.message }
        }

        return { publicUrl: "/api/files/candidates_cv/" + filePath }
    } catch (error: any) {
        console.error("Unexpected upload error:", error)
        return { error: "Error inesperado al subir el CV" }
    }
}
