"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { motion } from "framer-motion"
// ... imports
import { publishedJobs, submitApplication } from "@/app/actions/upload-cv"
import {
    MapPin,
    Clock,
    DollarSign,
    Building2,
    ArrowLeft,
    CheckCircle2,
    Loader2,
    UploadCloud,
    FileText,
    Briefcase
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
    FormDescription
} from "@/components/ui/form"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import { Label } from "@/components/ui/label"

// --- Types ---

type JobDetail = {
    id: string
    title: string
    description: string
    location: string
    type: string
    salary_min: number | null
    salary_max: number | null
    departments: { name: string } | null
    companies: { name: string; logo_url: string | null } | null
}

// --- Form Schema ---

// Max file size 4 MB
const MAX_FILE_SIZE = 4 * 1024 * 1024;
const ACCEPTED_FILE_TYPES = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

const formSchema = z.object({
    first_name: z.string().min(2, "Nombre requerido"),
    last_name: z.string().min(2, "Apellido requerido"),
    email: z.string().email("Email inválido"),
    phone: z.string().min(6, "Teléfono requerido"),
    linkedin_url: z.string().url("URL inválida").optional().or(z.literal("")),
    salary_expectation: z.string().min(1, "Pretensión salarial requerida"),
    cover_letter: z.string().optional()
})

export default function JobDetailPage() {
    const params = useParams()
    const router = useRouter()
    const [job, setJob] = useState<JobDetail | null>(null)
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [success, setSuccess] = useState(false)
    const [resumeFile, setResumeFile] = useState<File | null>(null)
    const [certiFile, setCertiFile] = useState<File | null>(null)

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            first_name: "",
            last_name: "",
            email: "",
            phone: "",
            linkedin_url: "",
            salary_expectation: "",
            cover_letter: ""
        }
    })

    useEffect(() => {
        if (params.id) {
            fetchJob(params.id as string)
        }
    }, [params.id])

    async function fetchJob(id: string) {
        setLoading(true)
        try {
            const [vacancy] = await publishedJobs(id)
            setJob((vacancy as JobDetail) || null)
        } catch {
            toast({ title: "No se pudo consultar la vacante", variant: "destructive" })
        } finally {
            setLoading(false)
        }
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            if (file.size > MAX_FILE_SIZE) {
                toast({ title: "Archivo muy pesado", description: "El archivo debe pesar menos de 4 MB", variant: "destructive" })
                return
            }
            if (!ACCEPTED_FILE_TYPES.includes(file.type)) {
                toast({ title: "Formato no soportado", description: "Solo se aceptan PDF o Word", variant: "destructive" })
                return
            }
            setResumeFile(file)
        }
    }

    const handleCertiFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            if (file.size > MAX_FILE_SIZE) {
                toast({ title: "Archivo muy pesado", description: "El archivo debe pesar menos de 4 MB", variant: "destructive" })
                return
            }
            // Accepted types for Certi might be broader (images etc), but stick to documents/pdf for now or same as CV + images
            const EXTENDED_TYPES = [...ACCEPTED_FILE_TYPES, "image/jpeg", "image/png"]
            if (!EXTENDED_TYPES.includes(file.type)) {
                toast({ title: "Formato no soportado", description: "Solo PDF, Word o Imágenes (JPEG, PNG)", variant: "destructive" })
                return
            }
            setCertiFile(file)
        }
    }

    async function onSubmit(values: z.infer<typeof formSchema>) {
        if (!job) return

        if (!resumeFile) {
            toast({ title: "CV Requerido", description: "Por favor adjunta tu CV para continuar.", variant: "destructive" })
            return
        }

        setSubmitting(true)

        try {
            if (resumeFile.size + (certiFile?.size || 0) > MAX_FILE_SIZE) {
                throw new Error("El CV y el certificado juntos no pueden superar 4 MB.")
            }
            const payload = new FormData()
            for (const [key, value] of Object.entries(values)) payload.set(key, value || "")
            payload.set("cv", resumeFile)
            if (certiFile) payload.set("certificate", certiFile)
            const result = await submitApplication(job.id, payload)
            if (result.error) throw new Error(result.error)
            setSuccess(true)
            toast({
                title: "Aplicación enviada",
                description: "Hemos recibido tu postulación correctamente.",
            })
            window.scrollTo({ top: 0, behavior: 'smooth' });

        } catch (error: any) {
            console.error("Error applying:", error)
            toast({
                title: "Error",
                description: "Ocurrió un problema al enviar tu aplicación. " + (error.message || ""),
                variant: "destructive"
            })
        } finally {
            setSubmitting(false)
        }
    }

    if (loading) {
        return (
            <div className="atlas-verification py-10 px-4 sm:px-6">
                <div className="max-w-6xl mx-auto space-y-6">
                    <Skeleton className="h-6 w-32" />
                    <Skeleton className="h-36 w-full rounded-2xl" />
                    <div className="grid lg:grid-cols-12 gap-8">
                        <Skeleton className="lg:col-span-7 h-96 rounded-2xl" />
                        <Skeleton className="lg:col-span-5 h-96 rounded-2xl" />
                    </div>
                </div>
            </div>
        )
    }

    if (!job) {
        return (
            <div className="atlas-verification py-12 px-4 sm:px-6">
                <Card className="max-w-md mx-auto text-center">
                    <CardHeader>
                        <CardTitle>Vacante no encontrada</CardTitle>
                        <CardDescription>La posición solicitada no está disponible o ya fue cerrada.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button asChild variant="outline">
                            <Link href="/public/jobs">
                                <ArrowLeft className="h-4 w-4 mr-2" />
                                Volver al listado
                            </Link>
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    if (success) {
        return (
            <div className="atlas-verification py-12 px-4 sm:px-6">
                <Card className="max-w-lg mx-auto text-center p-6 sm:p-8">
                    <div className="flex justify-center mb-5">
                        <div className="h-20 w-20 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center">
                            <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
                        </div>
                    </div>
                    <CardTitle className="text-2xl sm:text-3xl font-bold mb-2 text-foreground">¡Aplicación Enviada!</CardTitle>
                    <CardDescription className="text-base text-muted-foreground">
                        Gracias por postular al puesto de <strong className="text-foreground">{job.title}</strong>.
                    </CardDescription>
                    <p className="text-sm text-muted-foreground mt-4 mb-6">
                        Hemos recibido tu CV y pretensiones salariales. Nuestro equipo de Talento revisará tu perfil y te contactaremos prontamente.
                    </p>
                    <Button asChild size="lg" className="w-full">
                        <Link href="/public/jobs">Ver más vacantes</Link>
                    </Button>
                </Card>
            </div>
        )
    }

    return (
        <div className="atlas-verification pb-12">
            {/* Costa Public Hero */}
            <motion.section
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="border-b border-border bg-accent/45"
            >
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
                    <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground hover:text-foreground">
                        <Link href="/public/jobs">
                            <ArrowLeft className="h-4 w-4 mr-2" />
                            Volver a vacantes
                        </Link>
                    </Button>

                    <div className="flex flex-col md:flex-row md:items-start gap-5 sm:gap-6">
                        <Avatar className="h-20 w-20 border border-border rounded-2xl bg-card shrink-0">
                            <AvatarImage src={job.companies?.logo_url || ''} alt={job.companies?.name} className="object-contain p-2" />
                            <AvatarFallback className="bg-primary/10 text-primary text-xl font-bold rounded-2xl">
                                {job.companies?.name ? job.companies.name.substring(0, 2).toUpperCase() : <Building2 className="h-8 w-8" />}
                            </AvatarFallback>
                        </Avatar>

                        <div className="space-y-3 flex-1 min-w-0">
                            <div>
                                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                                    {job.title}
                                </h1>
                                <p className="text-base sm:text-lg text-primary font-semibold mt-1">{job.companies?.name}</p>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <Badge variant="secondary" className="px-3 py-1 text-xs font-medium">
                                    {job.departments?.name || 'General'}
                                </Badge>
                                <Badge variant="outline" className="bg-card px-3 py-1 text-xs gap-1.5">
                                    <Clock className="h-3.5 w-3.5 text-muted-foreground" /> {job.type}
                                </Badge>
                                <Badge variant="outline" className="bg-card px-3 py-1 text-xs gap-1.5">
                                    <MapPin className="h-3.5 w-3.5 text-muted-foreground" /> {job.location}
                                </Badge>
                                {job.salary_min && (
                                    <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 px-3 py-1 text-xs gap-1.5 tabular-nums">
                                        <DollarSign className="h-3.5 w-3.5" /> S/ {job.salary_min} - {job.salary_max}
                                    </Badge>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </motion.section>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
                <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                    {/* Left: Job Description */}
                    <div className="lg:col-span-7 xl:col-span-8 space-y-6">
                        <Card>
                            <CardHeader className="border-b border-border">
                                <CardTitle className="flex items-center gap-2.5 text-xl">
                                    <span className="p-2 rounded-xl bg-accent text-primary shrink-0">
                                        <Briefcase className="h-5 w-5" />
                                    </span>
                                    Descripción del Puesto
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-5 sm:p-8">
                                <div className="prose prose-slate dark:prose-invert max-w-none text-foreground/90 leading-relaxed whitespace-pre-wrap break-words">
                                    {job.description}
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-muted/35">
                            <CardContent className="p-5 flex flex-col sm:flex-row gap-3 justify-between items-start sm:items-center text-sm text-muted-foreground">
                                <span>¿Conoces a alguien ideal para este puesto?</span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        navigator.clipboard.writeText(window.location.href)
                                        toast({ title: "Enlace copiado", description: "El enlace ha sido copiado al portapapeles." })
                                    }}
                                >
                                    Copiar Enlace para Compartir
                                </Button>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Right: Application Form */}
                    <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-8">
                        <Card className="overflow-hidden">
                            <CardHeader className="border-b border-border bg-accent/40 p-5 sm:p-6">
                                <CardTitle className="text-xl">Aplica Ahora</CardTitle>
                                <CardDescription>
                                    Completa el formulario para iniciar tu proceso de selección.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-5 sm:p-6">
                                <Form {...form}>
                                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <FormField
                                                control={form.control}
                                                name="first_name"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Nombre</FormLabel>
                                                        <FormControl>
                                                            <Input placeholder="Tu nombre" {...field} className="h-10" />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            <FormField
                                                control={form.control}
                                                name="last_name"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Apellido</FormLabel>
                                                        <FormControl>
                                                            <Input placeholder="Tu apellido" {...field} className="h-10" />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>

                                        <FormField
                                            control={form.control}
                                            name="email"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Email</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="ejemplo@correo.com" {...field} className="h-10" />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="phone"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Teléfono</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="+51 999 999 999" {...field} className="h-10" />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <FormField
                                            control={form.control}
                                            name="salary_expectation"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Pretensión Salarial (S/)</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="Ej. 3500" {...field} className="h-10 tabular-nums" />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <div className="space-y-4 pt-1">
                                            <div className="space-y-2">
                                                <Label htmlFor="cv-upload">CV (Obligatorio)</Label>
                                                <div
                                                    className={`border-2 border-dashed rounded-xl p-5 flex flex-col items-center justify-center text-center transition-colors cursor-pointer relative min-h-[126px] ${
                                                        resumeFile
                                                            ? "border-emerald-500/40 bg-emerald-500/10"
                                                            : "border-border bg-muted/40 hover:bg-muted/70"
                                                    }`}
                                                >
                                                    <Input
                                                        id="cv-upload"
                                                        type="file"
                                                        accept=".pdf,.doc,.docx"
                                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                        onChange={handleFileChange}
                                                    />
                                                    <div
                                                        className={`h-11 w-11 rounded-full flex items-center justify-center mb-2.5 ${
                                                            resumeFile
                                                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                                                : "bg-accent text-primary"
                                                        }`}
                                                    >
                                                        {resumeFile ? <CheckCircle2 className="h-5 w-5" /> : <UploadCloud className="h-5 w-5" />}
                                                    </div>
                                                    {resumeFile ? (
                                                        <div className="text-sm font-medium text-foreground flex flex-col items-center gap-0.5">
                                                            <span className="truncate max-w-[210px] text-xs font-semibold">{resumeFile.name}</span>
                                                            <span className="text-xs text-muted-foreground">Clic para cambiar</span>
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <span className="text-sm font-semibold text-foreground">Sube tu CV aquí</span>
                                                            <span className="text-xs text-muted-foreground mt-0.5">PDF o Word (máx. 4 MB total)</span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <Label htmlFor="certi-upload">Certificado (Opcional)</Label>
                                                <div
                                                    className={`border-2 border-dashed rounded-xl p-3.5 flex items-center gap-3 transition-colors cursor-pointer relative ${
                                                        certiFile
                                                            ? "border-amber-500/40 bg-amber-500/10"
                                                            : "border-border bg-muted/40 hover:bg-muted/70"
                                                    }`}
                                                >
                                                    <Input
                                                        id="certi-upload"
                                                        type="file"
                                                        accept=".pdf,.doc,.docx,.jpg,.png"
                                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                        onChange={handleCertiFileChange}
                                                    />
                                                    <div
                                                        className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center ${
                                                            certiFile
                                                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                                                : "bg-card border border-border text-muted-foreground"
                                                        }`}
                                                    >
                                                        <FileText className="h-4 w-4" />
                                                    </div>
                                                    <div className="flex-1 min-w-0 text-left">
                                                        {certiFile ? (
                                                            <div className="text-sm font-medium text-foreground truncate">{certiFile.name}</div>
                                                        ) : (
                                                            <>
                                                                <div className="text-sm font-medium text-foreground">CertiJoven / Adulto</div>
                                                                <div className="text-xs text-muted-foreground">Opcional</div>
                                                            </>
                                                        )}
                                                    </div>
                                                    {!certiFile && <UploadCloud className="h-4 w-4 text-muted-foreground shrink-0" />}
                                                </div>
                                            </div>
                                        </div>

                                        <FormField
                                            control={form.control}
                                            name="linkedin_url"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>LinkedIn (Opcional)</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="https://linkedin.com/in/..." {...field} className="h-10" />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        <Button type="submit" className="w-full h-11 font-semibold" disabled={submitting}>
                                            {submitting ? (
                                                <>
                                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                    Procesando...
                                                </>
                                            ) : (
                                                "Enviar Postulación"
                                            )}
                                        </Button>

                                        <p className="text-xs text-center text-muted-foreground leading-relaxed px-2">
                                            Al enviar este formulario aceptas nuestra política de privacidad y el tratamiento de tus datos personales para procesos de selección.
                                        </p>
                                    </form>
                                </Form>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </div>
    )
}

