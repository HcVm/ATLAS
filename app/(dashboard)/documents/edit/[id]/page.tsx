"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePickerImproved } from "@/components/ui/date-picker-improved"
import { useToast } from "@/hooks/use-toast"
import { Badge } from "@/components/ui/badge"
import { Loader2, Save, ArrowLeft, Shield, Calendar, User, FileText, CheckCircle2 } from "lucide-react"
import { motion } from "framer-motion"
import { cn } from "@/lib/utils"

const containerVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { 
    opacity: 1, 
    y: 0,
    transition: { duration: 0.4, ease: "easeOut" as const }
  }
}

const itemVariants = {
  hidden: { opacity: 0, x: -10 },
  visible: { 
    opacity: 1, 
    x: 0,
    transition: { duration: 0.3 }
  }
}

export default function EditDocumentPage() {
  const params = useParams()
  const documentId = String(params.id)
  const router = useRouter()
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [departments, setDepartments] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState("general")

  // Form fields
  const [title, setTitle] = useState("")
  const [documentNumber, setDocumentNumber] = useState("")
  const [description, setDescription] = useState("")
  const [departmentId, setDepartmentId] = useState("")
  const [isPublic, setIsPublic] = useState(false)

  // Certification fields
  const [isCertified, setIsCertified] = useState(false)
  const [certificationType, setCertificationType] = useState("")
  const [certificateNumber, setCertificateNumber] = useState("")
  const [issuedDate, setIssuedDate] = useState<Date | undefined>(undefined)
  const [expiryDate, setExpiryDate] = useState<Date | undefined>(undefined)
  const [issuerName, setIssuerName] = useState("")
  const [issuerPosition, setIssuerPosition] = useState("")
  const [verificationEnabled, setVerificationEnabled] = useState(true)

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch document
        const { data: document, error: documentError } = await supabase
          .from("documents")
          .select("*")
          .eq("id", documentId)
          .single()

        if (documentError) throw documentError

        // Fetch departments
        const { data: departments, error: departmentsError } = await supabase
          .from("departments")
          .select("*")
          .order("name")

        if (departmentsError) throw departmentsError

        // Set document data
        setTitle(document.title || "")
        setDocumentNumber(document.document_number || "")
        setDescription(document.description || "")
        setDepartmentId(document.current_department_id || "")
        setIsPublic(document.is_public || false)

        // Set certification data
        setIsCertified(document.is_certified || false)
        setCertificationType(document.certification_type || "")
        setCertificateNumber(document.certificate_number || "")

        if (document.issued_date) {
          try {
            setIssuedDate(new Date(document.issued_date))
          } catch (e) { console.error(e) }
        }
        if (document.expiry_date) {
          try {
            setExpiryDate(new Date(document.expiry_date))
          } catch (e) { console.error(e) }
        }

        setIssuerName(document.issuer_name || "")
        setIssuerPosition(document.issuer_position || "")
        setVerificationEnabled(document.verification_enabled !== false)
        setDepartments(departments || [])
        setLoading(false)
      } catch (error: any) {
        console.error("Error fetching data:", error)
        toast({ title: "Error", description: "No se pudo cargar el documento", variant: "destructive" })
        setLoading(false)
      }
    }
    fetchData()
  }, [documentId, toast])

  const handleSave = async () => {
    try {
      setSaving(true)
      const updates: any = {
        title,
        description,
        is_public: isPublic,
        updated_at: new Date().toISOString(),
      }

      if (documentNumber !== undefined) updates.document_number = documentNumber || null
      if (departmentId !== undefined) updates.current_department_id = departmentId || null

      updates.is_certified = isCertified
      if (isCertified) {
        updates.certification_type = certificationType || null
        updates.certificate_number = certificateNumber || null
        updates.issued_date = issuedDate ? issuedDate.toISOString().split("T")[0] : null
        updates.expiry_date = expiryDate ? expiryDate.toISOString().split("T")[0] : null
        updates.issuer_name = issuerName || null
        updates.issuer_position = issuerPosition || null
        updates.verification_enabled = verificationEnabled
      } else {
        updates.certification_type = null
        updates.certificate_number = null
        updates.issued_date = null
        updates.expiry_date = null
        updates.issuer_name = null
        updates.issuer_position = null
        updates.verification_enabled = false
      }

      const { error } = await supabase.from("documents").update(updates).eq("id", documentId)
      if (error) throw error

      toast({ title: "¡Éxito!", description: "Documento actualizado correctamente." })
      router.push(`/documents/${documentId}`)
    } catch (error: any) {
      console.error("Error updating document:", error)
      toast({ title: "Error", description: error.message || "No se pudo actualizar.", variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Card className="mx-auto max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando documento...</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-w-0 max-w-5xl mx-auto space-y-6"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void handleSave()
        }}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => router.back()}
              aria-label="Volver"
              className="shrink-0 mt-0.5"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="atlas-heading text-foreground">Editar Documento</h1>
              <p className="text-sm text-muted-foreground mt-1 truncate">
                {documentNumber ? `#${documentNumber} · ` : ""}
                {title || "Actualiza la información y configuración"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="button" variant="outline" onClick={() => router.back()} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" /> Guardar
                </>
              )}
            </Button>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="atlas-tab-editor">
          <TabsList>
            <TabsTrigger value="general" className="gap-2">
              <FileText className="h-4 w-4 shrink-0" />
              <span>Información General</span>
            </TabsTrigger>
            <TabsTrigger value="access" className="gap-2 justify-between">
              <span className="flex items-center gap-2">
                <User className="h-4 w-4 shrink-0" />
                <span>Acceso y Visibilidad</span>
              </span>
              {isPublic && <Badge variant="secondary" className="ml-auto text-[11px]">Público</Badge>}
            </TabsTrigger>
            <TabsTrigger value="certification" className="gap-2 justify-between">
              <span className="flex items-center gap-2">
                <Shield className="h-4 w-4 shrink-0" />
                <span>Certificación</span>
              </span>
              {isCertified && <Badge variant="secondary" className="ml-auto text-[11px]">Certificado</Badge>}
            </TabsTrigger>
          </TabsList>

          <div className="min-w-0">
            <TabsContent value="general" className="mt-0">
              <motion.div variants={itemVariants}>
                <Card>
                  <CardHeader>
                    <CardTitle>Detalles Básicos</CardTitle>
                    <CardDescription>Información principal del documento.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-2">
                        <Label htmlFor="title">Título</Label>
                        <Input
                          id="title"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          className="h-11"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="documentNumber">Número de Documento</Label>
                        <Input
                          id="documentNumber"
                          value={documentNumber}
                          onChange={(e) => setDocumentNumber(e.target.value)}
                          className="h-11 font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="description">Descripción</Label>
                      <Textarea
                        id="description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="min-h-[120px] resize-none"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="department">Departamento Actual</Label>
                      <Select value={departmentId} onValueChange={setDepartmentId}>
                        <SelectTrigger className="h-11">
                          <SelectValue placeholder="Seleccionar..." />
                        </SelectTrigger>
                        <SelectContent>
                          {departments.map((dept) => (
                            <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </CardContent>
                  <CardFooter className="justify-end gap-3 border-t border-border pt-5">
                    <Button type="button" variant="outline" onClick={() => router.back()} disabled={saving}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...
                        </>
                      ) : (
                        <>
                          <Save className="mr-2 h-4 w-4" /> Guardar
                        </>
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              </motion.div>
            </TabsContent>

            <TabsContent value="access" className="mt-0">
              <motion.div variants={itemVariants}>
                <Card>
                  <CardHeader>
                    <CardTitle>Configuración de Visibilidad</CardTitle>
                    <CardDescription>Controla quién puede ver este documento.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border bg-muted/40">
                      <div className="space-y-0.5">
                        <Label htmlFor="isPublic" className="text-base font-semibold text-foreground">Acceso Público</Label>
                        <p className="text-sm text-muted-foreground">Permitir acceso mediante QR sin inicio de sesión.</p>
                      </div>
                      <Checkbox
                        id="isPublic"
                        checked={isPublic}
                        onCheckedChange={(checked) => setIsPublic(checked === true)}
                        className="h-5 w-5"
                      />
                    </div>

                    {isPublic ? (
                      <div className="bg-accent/70 p-4 rounded-xl border border-primary/20 flex gap-3">
                        <CheckCircle2 className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                        <div>
                          <h4 className="font-semibold text-foreground">Acceso Público Habilitado</h4>
                          <p className="text-sm text-muted-foreground mt-1">
                            Cualquier persona con el enlace o código QR podrá ver este documento.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-muted/50 p-4 rounded-xl border border-border flex gap-3">
                        <Shield className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                        <div>
                          <h4 className="font-semibold text-foreground">Acceso Restringido</h4>
                          <p className="text-sm text-muted-foreground mt-1">
                            Solo usuarios autenticados del sistema pueden acceder.
                          </p>
                        </div>
                      </div>
                    )}
                  </CardContent>
                  <CardFooter className="justify-end gap-3 border-t border-border pt-5">
                    <Button type="button" variant="outline" onClick={() => router.back()} disabled={saving}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...
                        </>
                      ) : (
                        <>
                          <Save className="mr-2 h-4 w-4" /> Guardar
                        </>
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              </motion.div>
            </TabsContent>

            <TabsContent value="certification" className="mt-0">
              <motion.div variants={itemVariants}>
                <Card>
                  <CardHeader>
                    <CardTitle>Datos de Certificación</CardTitle>
                    <CardDescription>Configura este documento como certificado oficial.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border bg-muted/40">
                      <div className="space-y-0.5">
                        <Label htmlFor="isCertified" className="text-base font-semibold text-foreground">Es un Certificado</Label>
                        <p className="text-sm text-muted-foreground">Habilita campos especiales de verificación.</p>
                      </div>
                      <Checkbox
                        id="isCertified"
                        checked={isCertified}
                        onCheckedChange={(checked) => setIsCertified(checked === true)}
                        className="h-5 w-5"
                      />
                    </div>

                    {isCertified && (
                      <div className="space-y-5 pt-2">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div className="space-y-2">
                            <Label>Tipo</Label>
                            <Select value={certificationType} onValueChange={setCertificationType}>
                              <SelectTrigger className="h-11"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                              <SelectContent>
                                {["Calidad", "Ergonomía", "Originalidad", "Autenticidad", "Conformidad"].map(t => (
                                  <SelectItem key={t} value={`Certificado de ${t}`}>Certificado de {t}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Número de Certificado</Label>
                            <Input
                              value={certificateNumber}
                              onChange={(e) => setCertificateNumber(e.target.value)}
                              className="h-11 font-mono"
                              placeholder="Ej: CERT-2024-001"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div className="space-y-2">
                            <Label className="flex items-center gap-2"><Calendar className="h-4 w-4 text-muted-foreground" /> Emisión</Label>
                            <DatePickerImproved date={issuedDate} setDate={setIssuedDate} placeholder="Fecha de emisión" />
                          </div>
                          <div className="space-y-2">
                            <Label className="flex items-center gap-2"><Calendar className="h-4 w-4 text-muted-foreground" /> Expiración</Label>
                            <DatePickerImproved date={expiryDate} setDate={setExpiryDate} placeholder="Fecha de expiración" />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div className="space-y-2">
                            <Label className="flex items-center gap-2"><User className="h-4 w-4 text-muted-foreground" /> Emisor</Label>
                            <Input value={issuerName} onChange={(e) => setIssuerName(e.target.value)} className="h-11" placeholder="Nombre completo" />
                          </div>
                          <div className="space-y-2">
                            <Label>Cargo</Label>
                            <Input value={issuerPosition} onChange={(e) => setIssuerPosition(e.target.value)} className="h-11" placeholder="Ej: Director" />
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/30 p-3.5">
                          <Checkbox
                            id="verificationEnabled"
                            checked={verificationEnabled}
                            onCheckedChange={(checked) => setVerificationEnabled(checked === true)}
                          />
                          <Label htmlFor="verificationEnabled" className="cursor-pointer">
                            Permitir verificación pública mediante QR
                          </Label>
                        </div>
                      </div>
                    )}
                  </CardContent>
                  <CardFooter className="justify-end gap-3 border-t border-border pt-5">
                    <Button type="button" variant="outline" onClick={() => router.back()} disabled={saving}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...
                        </>
                      ) : (
                        <>
                          <Save className="mr-2 h-4 w-4" /> Guardar
                        </>
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              </motion.div>
            </TabsContent>
          </div>
        </Tabs>
      </form>
    </motion.div>
  )
}
