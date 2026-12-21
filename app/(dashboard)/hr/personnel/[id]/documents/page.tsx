"use client"

import { CommercialPagination } from "@/components/commercial-pagination"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Users, Search, Filter, MoreHorizontal, Mail, Phone, Calendar as CalendarIcon, MapPin, Building2, User, CreditCard, FileText, Upload, Trash2, ExternalLink, ArrowLeft, Loader2 } from "lucide-react"
import { useEffect, useState, useRef, use } from "react"
import { supabase } from "@/lib/supabase"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { useToast } from "@/components/ui/use-toast"
import { useAuth } from "@/lib/auth-context"
import { motion, AnimatePresence } from "framer-motion"

const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: {
            staggerChildren: 0.05
        }
    }
}

const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
        y: 0,
        opacity: 1,
        transition: {
            type: "spring" as const,
            stiffness: 100,
            damping: 10
        }
    }
}
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"

type HrDocument = {
    id: string
    name: string
    document_type: string
    file_url: string
    created_at: string | null
}

type EmployeeProfile = {
    id: string
    full_name: string
    email: string
    avatar_url: string | null
    role: string
    departments?: {
        name: string
    } | null
    hr_employee_details?: {
        job_title: string | null
    } | null
}

const DOCUMENT_CATEGORIES = [
    { value: "cv", label: "CV" },
    { value: "contract", label: "Contrato" },
    { value: "id", label: "Identificación" },
    { value: "background_check", label: "Antecedentes" },
    { value: "loan", label: "Préstamo" },
    { value: "warning", label: "Amonestación" },
    { value: "certificate", label: "Certificado" },
    { value: "medical", label: "Médico" },
    { value: "other", label: "Otro" },
]

export default function EmployeeDocumentsPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params)
    const { user } = useAuth()
    const router = useRouter()
    const { toast } = useToast()
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [employee, setEmployee] = useState<EmployeeProfile | null>(null)
    const [documents, setDocuments] = useState<HrDocument[]>([])
    const [isLoading, setIsLoading] = useState(true)

    // Upload Modal State
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)
    const [isUploading, setIsUploading] = useState(false)
    const [selectedFile, setSelectedFile] = useState<File | null>(null)
    const [documentName, setDocumentName] = useState("")
    const [documentCategory, setDocumentCategory] = useState("")

    const [deletingId, setDeletingId] = useState<string | null>(null)

    const [page, setPage] = useState(1)
    const [total, setTotal] = useState(0)
    const [revision, setRevision] = useState(0)
    const [failed, setFailed] = useState(false)
    const [loadingFiles, setLoadingFiles] = useState(true)
    const userId = user?.id
    const [canManage, setCanManage] = useState(false)

    useEffect(() => {
        const controller = new AbortController()
        setPage(1)
        setEmployee(null)
        setCanManage(false)
        supabase.rpc("atlas_manage_personnel_files", { employee: id }).abortSignal(controller.signal).then(({ data, error }) => {
            if (controller.signal.aborted) return
            if (error || (!data && userId !== id)) setFailed(true)
            else setCanManage(data === true)
        })
        setIsLoading(true)
        setFailed(false)
        supabase.from("profiles").select(`
            id, full_name, email, avatar_url, role,
            departments!profiles_department_id_fkey(name),
            hr_employee_details(job_title)
        `).eq("id", id).abortSignal(controller.signal).single().then(({ data, error }) => {
            if (controller.signal.aborted) return
            if (error || !data) setFailed(true)
            else setEmployee({
                ...data,
                departments: Array.isArray(data.departments) ? data.departments[0] : data.departments,
                hr_employee_details: Array.isArray(data.hr_employee_details) ? data.hr_employee_details[0] : data.hr_employee_details,
            } as EmployeeProfile)
            setIsLoading(false)
        })
        return () => controller.abort()
    }, [id, userId])

    useEffect(() => {
        const controller = new AbortController()
        setLoadingFiles(true)
        const start = (page - 1) * 25
        supabase.from("hr_documents")
            .select("id,name,document_type,file_url,created_at", { count: "exact" })
            .eq("profile_id", id)
            .order("created_at", { ascending: false }).order("id", { ascending: false })
            .range(start, start + 24).abortSignal(controller.signal).then(({ data, count, error }) => {
                if (controller.signal.aborted) return
                if (error || count == null) {
                    setFailed(true)
                } else if (page > 1 && start >= count) {
                    setPage(Math.max(1, Math.ceil(count / 25)))
                    return
                } else {
                    setTotal(count)
                    setDocuments(data ?? [])
                }
                setLoadingFiles(false)
            })
        return () => controller.abort()
    }, [id, userId, page, revision])

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            setSelectedFile(file)
            if (!documentName) {
                // Remove extension for default name
                const nameWithoutExt = file.name.split('.').slice(0, -1).join('.')
                setDocumentName(nameWithoutExt)
            }
        }
    }

    const resetUploadForm = () => {
        setSelectedFile(null)
        setDocumentName("")
        setDocumentCategory("")
        if (fileInputRef.current) fileInputRef.current.value = ""
    }

    async function handleUploadSubmit() {
        if (!canManage || !selectedFile || !employee || employee.id !== id || !documentName || !documentCategory) {
            toast({
                title: "Faltan datos",
                description: "Por favor complete todos los campos (Archivo, Nombre, Categoría).",
                variant: "destructive"
            })
            return
        }

        setIsUploading(true)
        try {
            const fileExt = selectedFile.name.split('.').pop()
            const filePath = `${employee.id}/${Date.now()}.${fileExt}`

            const { error: uploadError } = await supabase.storage
                .from('hr-documents')
                .upload(filePath, selectedFile)

            if (uploadError) throw uploadError

            const { error: dbError } = await supabase
                .from("hr_documents")
                .insert({
                    profile_id: employee.id,
                    name: documentName,
                    document_type: documentCategory, // Using category as type
                    file_url: filePath,
                    created_by: user?.id
                })

            if (dbError) {
                await supabase.storage.from("hr-documents").remove([filePath])
                throw dbError
            }

            toast({ title: "Documento subido correctamente" })
            setIsUploadModalOpen(false)
            resetUploadForm()
            setPage(1)
            setRevision(n => n + 1)

        } catch (error: any) {
            console.error("Upload error:", error)
            toast({
                title: "Error",
                description: "No se pudo subir el documento.",
                variant: "destructive"
            })
        } finally {
            setIsUploading(false)
        }
    }

    async function handleDeleteDocument(docId: string, filePath: string) {
        if (!canManage || deletingId || !filePath.startsWith(id + "/")) return
        setDeletingId(docId)
        try {
            const { data: deleted, error } = await supabase.from("hr_documents")
                .delete().eq("profile_id", id).eq("id", docId).eq("file_url", filePath)
                .select("*").single()
            if (error || !deleted) throw error

            const { data, error: storageError } = await supabase.storage.from("hr-documents").remove([filePath])
            if (storageError || !data?.length) {
                const { error: restoreError } = await supabase.from("hr_documents").insert(deleted)
                if (restoreError) {
                    setRevision(n => n + 1)
                    toast({ title: "No se pudo restaurar la ficha. Revise el archivo en Personal.", variant: "destructive" })
                    return
                }
                throw storageError ?? new Error("Archivo no eliminado")
            }

            toast({ description: "Documento eliminado." })
            setRevision(n => n + 1)

        } catch (error) {
            console.error("Delete error:", error)
            toast({
                title: "Error",
                description: "No se pudo eliminar el documento.",
                variant: "destructive"
            })
        } finally {
            setDeletingId(null)
        }
    }

    async function handleViewDocument(filePath: string) {
        try {
            const { data, error } = await supabase.storage
                .from('hr-documents')
                .createSignedUrl(filePath, 3600)

            if (error) throw error
            window.open(data.signedUrl, '_blank')
        } catch (error) {
            toast({
                title: "Error",
                description: "No se pudo abrir el documento.",
                variant: "destructive"
            })
        }
    }

    const getCategoryLabel = (value: string) => {
        return DOCUMENT_CATEGORIES.find(c => c.value === value)?.label || value
    }

    const getCategoryColor = (value: string) => {
        const colors: Record<string, string> = {
            cv: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
            contract: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20",
            id: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/20",
            background_check: "bg-muted text-foreground border-border",
            medical: "bg-destructive/10 text-destructive border-destructive/20",
            loan: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
            warning: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
            certificate: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20",
            default: "bg-muted text-muted-foreground border-border"
        }
        return colors[value] || colors.default
    }

    if (failed) {
        return (
            <Card className="mx-auto max-w-lg">
                <CardHeader className="text-center">
                    <h1 className="atlas-heading">Error al cargar expediente</h1>
                    <CardDescription>No se pudo cargar el expediente del empleado. Verifica tu conexión e inténtalo de nuevo.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap justify-center gap-3">
                    <Button variant="outline" onClick={() => router.back()}>
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Volver
                    </Button>
                    <Button onClick={() => window.location.reload()}>Reintentar</Button>
                </CardContent>
            </Card>
        )
    }

    if (isLoading || loadingFiles) {
        return (
            <Card className="mx-auto max-w-md">
                <CardContent className="flex min-h-[30vh] flex-col items-center justify-center py-12 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="mt-4 text-sm text-muted-foreground">Cargando expediente...</p>
                </CardContent>
            </Card>
        )
    }

    if (!employee) {
        return (
            <Card className="mx-auto max-w-lg">
                <CardHeader className="text-center">
                    <h1 className="atlas-heading">Empleado no encontrado</h1>
                    <CardDescription>El perfil solicitado no existe o no tienes permisos para verlo.</CardDescription>
                </CardHeader>
                <CardContent className="flex justify-center">
                    <Button variant="outline" onClick={() => router.back()}>
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Volver
                    </Button>
                </CardContent>
            </Card>
        )
    }

    return (
        <motion.div
            className="atlas-application atlas-dossier"
            initial="hidden"
            animate="visible"
            variants={containerVariants}
        >
            <motion.aside variants={itemVariants} className="space-y-5">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.back()}
                    className="w-fit text-muted-foreground hover:text-foreground -ml-2"
                >
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Volver a Personal
                </Button>

                <div className="flex items-start gap-3.5">
                    <Avatar className="h-14 w-14 border-2 border-background shadow-sm shrink-0">
                        <AvatarImage src={employee.avatar_url || ""} alt={employee.full_name} className="object-cover" />
                        <AvatarFallback className="bg-primary/15 text-primary font-bold">
                            {employee.full_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Expediente de Personal
                        </p>
                        <h1 className="atlas-heading text-foreground mt-0.5">{employee.full_name}</h1>
                        <Badge variant="outline" className="mt-2 bg-card/80 text-primary border-primary/25">
                            {employee.hr_employee_details?.job_title || employee.role}
                        </Badge>
                    </div>
                </div>

                <dl className="space-y-2.5 border-t border-border/60 pt-4 text-sm">
                    {employee.departments?.name && (
                        <div className="flex items-center gap-2.5 text-muted-foreground">
                            <Building2 className="h-4 w-4 shrink-0 text-primary/70" />
                            <dd className="truncate text-foreground font-medium">{employee.departments.name}</dd>
                        </div>
                    )}
                    {employee.email && (
                        <div className="flex items-center gap-2.5 text-muted-foreground">
                            <Mail className="h-4 w-4 shrink-0 text-primary/70" />
                            <dd className="truncate text-foreground">{employee.email}</dd>
                        </div>
                    )}
                    <div className="flex items-center gap-2.5 text-muted-foreground">
                        <FileText className="h-4 w-4 shrink-0 text-primary/70" />
                        <dd className="text-foreground tabular-nums font-medium">
                            {total} {total === 1 ? "archivo registrado" : "archivos registrados"}
                        </dd>
                    </div>
                </dl>

                {canManage && (
                    <Dialog open={isUploadModalOpen} onOpenChange={(open) => {
                        if (!open) resetUploadForm()
                        setIsUploadModalOpen(open)
                    }}>
                        <DialogTrigger asChild>
                            <Button className="w-full">
                                <Upload className="h-4 w-4 mr-2" />
                                Subir Nuevo Documento
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="atlas-dialog sm:max-w-md">
                            <DialogHeader className="atlas-dialog-header">
                                <DialogTitle>Subir Documento</DialogTitle>
                                <DialogDescription>
                                    Añade un nuevo archivo al expediente digital de {employee.full_name}.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="atlas-dialog-body space-y-5">
                                <div className="space-y-2">
                                    <Label htmlFor="file">Archivo</Label>
                                    <div
                                        className="border-2 border-dashed border-border rounded-xl p-6 bg-muted/30 hover:bg-muted/60 transition-colors cursor-pointer text-center"
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        <Input
                                            id="file"
                                            type="file"
                                            ref={fileInputRef}
                                            onChange={handleFileSelect}
                                            className="hidden"
                                        />
                                        <div className="flex flex-col items-center gap-2">
                                            <div className="p-3 bg-primary/10 rounded-full">
                                                <Upload className="h-5 w-5 text-primary" />
                                            </div>
                                            <div className="text-sm font-medium text-foreground break-all">
                                                {selectedFile ? selectedFile.name : "Clic para seleccionar archivo"}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {selectedFile ? `${(selectedFile.size / 1024 / 1024).toFixed(2)} MB` : "PDF, Word, Excel o Imágenes"}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="name">Nombre del Documento</Label>
                                    <Input
                                        id="name"
                                        value={documentName}
                                        onChange={(e) => setDocumentName(e.target.value)}
                                        placeholder="Ej. Contrato Laboral 2024"
                                        className="h-10"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="category">Categoría</Label>
                                    <Select value={documentCategory} onValueChange={setDocumentCategory}>
                                        <SelectTrigger className="h-10">
                                            <SelectValue placeholder="Selecciona el tipo de documento" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {DOCUMENT_CATEGORIES.map((category) => (
                                                <SelectItem key={category.value} value={category.value}>
                                                    {category.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <DialogFooter className="atlas-dialog-footer gap-2">
                                <Button variant="outline" onClick={() => setIsUploadModalOpen(false)}>Cancelar</Button>
                                <Button onClick={handleUploadSubmit} disabled={isUploading || !selectedFile || !documentName || !documentCategory}>
                                    {isUploading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                                    Subir Archivo
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                )}
            </motion.aside>

            <motion.div variants={itemVariants}>
                <Card className="overflow-hidden">
                    <CardHeader className="border-b border-border pb-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-lg font-semibold">Expediente Digital</CardTitle>
                                <CardDescription>
                                    Gestión y almacenamiento de documentos laborales
                                </CardDescription>
                            </div>
                            <Badge variant="secondary" className="px-3 py-1 text-xs tabular-nums">
                                {total} {total === 1 ? "Archivo" : "Archivos"}
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <AnimatePresence mode="wait">
                            {documents.length === 0 ? (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.98 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className="flex flex-col items-center justify-center py-16 px-6 text-center text-muted-foreground"
                                >
                                    <div className="h-16 w-16 bg-muted rounded-2xl flex items-center justify-center mb-4">
                                        <FileText className="h-8 w-8 opacity-40" />
                                    </div>
                                    <p className="font-semibold text-foreground">Sin documentos registrados</p>
                                    <p className="text-sm mt-1">Sube el primer documento para iniciar el expediente digital.</p>
                                </motion.div>
                            ) : (
                                <div className="atlas-table overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow className="hover:bg-transparent">
                                                <TableHead className="w-[42%] pl-6">Documento</TableHead>
                                                <TableHead>Categoría</TableHead>
                                                <TableHead>Fecha de Carga</TableHead>
                                                <TableHead className="text-right pr-6">Acciones</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {documents.map((doc) => (
                                                <TableRow key={doc.id} className="group">
                                                    <TableCell className="pl-6">
                                                        <div className="flex items-center gap-3.5 min-w-0">
                                                            <div className={`h-10 w-10 shrink-0 rounded-xl border flex items-center justify-center ${getCategoryColor(doc.document_type)}`}>
                                                                <FileText className="h-4 w-4" />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="font-medium text-sm text-foreground truncate group-hover:text-primary transition-colors">
                                                                    {doc.name}
                                                                </p>
                                                                <p className="text-xs font-mono text-muted-foreground">
                                                                    {(doc.file_url.split('.').pop() || 'file').toUpperCase()}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant="outline" className={`font-medium ${getCategoryColor(doc.document_type)}`}>
                                                            {getCategoryLabel(doc.document_type)}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-muted-foreground text-sm tabular-nums whitespace-nowrap">
                                                        <div className="flex items-center gap-2">
                                                            <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
                                                            {format(new Date(doc.created_at || new Date().toISOString()), "PPP", { locale: es })}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-right pr-6">
                                                        <div className="flex justify-end gap-1">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                onClick={() => handleViewDocument(doc.file_url)}
                                                                className="h-8 w-8 text-muted-foreground hover:bg-accent hover:text-primary"
                                                                title="Ver Documento"
                                                                aria-label={`Ver ${doc.name}`}
                                                            >
                                                                <ExternalLink className="h-4 w-4" />
                                                            </Button>

                                                            {canManage && (
                                                                <AlertDialog>
                                                                    <AlertDialogTrigger asChild>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                                            title="Eliminar"
                                                                            aria-label={`Eliminar ${doc.name}`}
                                                                            disabled={!!deletingId}
                                                                        >
                                                                            <Trash2 className="h-4 w-4" />
                                                                        </Button>
                                                                    </AlertDialogTrigger>
                                                                    <AlertDialogContent>
                                                                        <AlertDialogHeader>
                                                                            <AlertDialogTitle>¿Está seguro de eliminar?</AlertDialogTitle>
                                                                            <AlertDialogDescription>
                                                                                Eliminará permanentemente el archivo &quot;{doc.name}&quot;. Esta acción no se puede deshacer.
                                                                            </AlertDialogDescription>
                                                                        </AlertDialogHeader>
                                                                        <AlertDialogFooter>
                                                                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                                                            <AlertDialogAction
                                                                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                                                onClick={() => handleDeleteDocument(doc.id, doc.file_url)}
                                                                            >
                                                                                Eliminar Archivo
                                                                            </AlertDialogAction>
                                                                        </AlertDialogFooter>
                                                                    </AlertDialogContent>
                                                                </AlertDialog>
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </AnimatePresence>
                        <div className="border-t border-border px-6 py-4">
                            <CommercialPagination page={page} total={total} onChange={setPage} label="archivos" />
                        </div>
                    </CardContent>
                </Card>
            </motion.div>
        </motion.div>
    )
}
