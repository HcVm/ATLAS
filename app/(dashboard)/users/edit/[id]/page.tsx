"use client"

import { Workbench } from "@/components/ui/workbench"
import type React from "react"

import { useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { ArrowLeft, Camera, Loader2, RefreshCw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "@/lib/auth-context"
import { supabase } from "@/lib/supabase"
import { UserEditForm } from "@/components/users/user-edit-form"
import { toast } from "sonner"

export default function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const { user: currentUser } = useAuth()
  const [user, setUser] = useState<any>(null)
  const [departments, setDepartments] = useState<any[]>([])
  const [companies, setCompanies] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (currentUser?.role === "admin") {
      fetchUser()
      fetchDepartments()
      fetchCompanies()
    }
  }, [currentUser, id])

  const fetchUser = async () => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select(`
          *,
          departments!profiles_department_id_fkey (
            id,
            name
          ),
          companies!profiles_company_id_fkey (
            id,
            name,
            code
          )
        `)
        .eq("id", id)
        .single()

      if (error) throw error
      setUser(data)
    } catch (error: any) {
      console.error("Error fetching user:", error)
      setError(error.message)
    } finally {
      setLoading(false)
    }
  }

  const fetchDepartments = async () => {
    try {
      const { data, error } = await supabase.from("departments").select("id, name, company_id").order("name")
      if (error) throw error
      setDepartments(data || [])
    } catch (error: any) {
      console.error("Error fetching departments:", error)
    }
  }

  const fetchCompanies = async () => {
    try {
      const { data, error } = await supabase.from("companies").select("id, name, code").order("name")

      if (error) {
        console.error("Error al cargar empresas:", error)
        toast.error(`Error al cargar empresas: ${error.message}`)
        throw error
      }

      console.log("Empresas cargadas:", data)
      setCompanies(data || [])
    } catch (error: any) {
      console.error("Error fetching companies:", error)
    }
  }

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setUploading(true)

      if (!event.target.files || event.target.files.length === 0) {
        throw new Error("Debes seleccionar una imagen para subir.")
      }

      const file = event.target.files[0]

      if (!file.type.startsWith("image/")) {
        throw new Error("El archivo debe ser una imagen.")
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new Error("La imagen debe ser menor a 5MB.")
      }

      const fileExt = file.name.split(".").pop()
      const timestamp = Date.now()
      const fileName = `${id}/avatar-${timestamp}.${fileExt}`

      console.log("Uploading file:", fileName)
      console.log("User ID:", id)

      if (user.avatar_url) {
        try {
          const oldPath = user.avatar_url.split("/").pop()
          if (oldPath) {
            await supabase.storage.from("avatars").remove([`${id}/${oldPath}`])
          }
        } catch (error) {
          console.log("Could not delete old avatar:", error)
        }
      }
      const { data: uploadData, error: uploadError } = await supabase.storage.from("avatars").upload(fileName, file, {
        cacheControl: "3600",
        upsert: true,
      })

      if (uploadError) {
        console.error("Upload error:", uploadError)
        throw uploadError
      }

      console.log("Upload successful:", uploadData)

      const { data } = supabase.storage.from("avatars").getPublicUrl(fileName)
      const publicUrl = data.publicUrl

      if (!publicUrl) {
        throw new Error("No se pudo obtener la URL de la imagen")
      }

      console.log("Public URL:", publicUrl)

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", id)

      if (updateError) {
        console.error("Profile update error:", updateError)
        throw updateError
      }

      setUser({ ...user, avatar_url: publicUrl })

      toast.success("Foto actualizada correctamente")
    } catch (error: any) {
      console.error("Error uploading avatar:", error)
      toast.error(error.message || "No se pudo subir la imagen.")
    } finally {
      setUploading(false)
      const input = document.getElementById("avatar-upload") as HTMLInputElement
      if (input) input.value = ""
    }
  }

  if (currentUser?.role !== "admin") {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <h1 className="atlas-heading">Acceso Denegado</h1>
          <CardDescription>No tienes permisos para acceder a esta página.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button variant="outline" onClick={() => router.push("/dashboard")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver al Inicio
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (loading) {
    return (
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando usuario...</p>
        </CardContent>
      </Card>
    )
  }

  if (!user) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader className="text-center">
          <h1 className="atlas-heading">Usuario no encontrado</h1>
          <CardDescription>El usuario que buscas no existe.</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button onClick={() => router.push("/users")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Usuarios
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/users")}
            className="text-muted-foreground hover:text-foreground -ml-2"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver a Usuarios
          </Button>
          <div>
            <h1 className="atlas-heading text-foreground">Editar Usuario</h1>
            <p className="text-muted-foreground mt-1 break-all">
              {user.full_name} · {user.email}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={fetchCompanies} className="shrink-0">
          <RefreshCw className="h-4 w-4 mr-2" />
          Recargar empresas
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="atlas-editor atlas-editor-profile">
        <Card className="h-fit">
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Perfil y Foto</CardTitle>
            <CardDescription>Imagen visible para otros usuarios</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center space-y-5 pt-2 pb-6">
            <div className="relative group">
              <Avatar className="h-32 w-32 ring-4 ring-background border border-border">
                <AvatarImage src={user.avatar_url || ""} className="object-cover" />
                <AvatarFallback className="text-3xl font-semibold bg-accent text-primary">
                  {user.full_name
                    ?.split(" ")
                    .map((n: string) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
              <button
                type="button"
                aria-label="Cambiar foto de perfil"
                onClick={() => document.getElementById("avatar-upload")?.click()}
                disabled={uploading}
                className="absolute inset-0 rounded-full bg-slate-950/45 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
              >
                <Camera className="h-7 w-7 text-white" />
              </button>
            </div>

            <div className="text-center space-y-1.5 min-w-0 w-full">
              <p className="font-semibold text-foreground truncate">{user.full_name}</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {user.role && <Badge variant="secondary" className="capitalize">{user.role}</Badge>}
                {user.companies?.code && <Badge variant="outline" className="font-mono">{user.companies.code}</Badge>}
                {user.departments?.name && <Badge variant="outline">{user.departments.name}</Badge>}
              </div>
            </div>

            <input type="file" id="avatar-upload" accept="image/*" onChange={handleAvatarUpload} className="hidden" />

            <div className="flex flex-col items-center gap-2 w-full">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => document.getElementById("avatar-upload")?.click()}
                disabled={uploading}
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Subiendo...
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4 mr-2" />
                    Cambiar Foto
                  </>
                )}
              </Button>
              <p className="text-xs text-center text-muted-foreground">
                Recomendado: 500×500 px. Máx. 5 MB (JPG, PNG).
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="min-w-0">
          <UserEditForm user={user} departments={departments} companies={companies} />
        </div>
      </div>
    </div>
  )
}
