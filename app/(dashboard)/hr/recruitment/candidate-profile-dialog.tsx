"use client"

import { useState, useEffect } from "react"
import { Calendar as CalendarIcon, Mail, Phone, MapPin, FileText, ExternalLink, Clock, Briefcase } from "lucide-react"
import { format } from "date-fns"

import { Textarea } from "@/components/ui/textarea"

import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { supabase } from "@/lib/supabase"

import { toast } from "@/components/ui/use-toast"

interface CandidateProfileDialogProps {
    isOpen: boolean
    onOpenChange: (open: boolean) => void
    candidateId: string | null
    onCandidateUpdate?: () => void
}

type CandidateDetails = {
    id: string
    first_name: string
    last_name: string
    email: string | null
    phone: string | null
    avatar_url: string | null
    linkedin_url: string | null
    resume_url: string | null
    source: string | null
    notes: string | null // joined from applications
    stage: string | null
    applied_at: string | null
    job_title: string | null
    certiUrl?: string | null
}

export function CandidateProfileDialog({ isOpen, onOpenChange, candidateId, onCandidateUpdate }: CandidateProfileDialogProps) {
    const [candidate, setCandidate] = useState<CandidateDetails | null>(null)
    const [loading, setLoading] = useState(false)
    const [updating, setUpdating] = useState(false)

    useEffect(() => {
        if (isOpen && candidateId) {
            fetchCandidateDetails(candidateId)
        }
    }, [isOpen, candidateId])

    async function fetchCandidateDetails(id: string) {
        setLoading(true)
        // We need to fetch from job_applications to get the candidate info joined
        // The id passed here is actually the application_id (based on how the kanban is built), let's double check.
        // In RecuitmentPage, draggableId IS application_id.

        const { data, error } = await supabase
            .from('job_applications')
            .select(`
            id,
            stage,
            notes,
            applied_at,
            candidates!inner (
                id,
                first_name,
                last_name,
                email,
                phone,
                linkedin_url,
                resume_url,
                avatar_url,
                source
            ),
            job_postings!inner (
                title
            )
        `)
            .eq('id', id)
            .single()

        if (error) {
            console.error("Error fetching details:", error)
        } else if (data) {
            // Extract Certi URL logic
            let cleanNotes = data.notes || ''
            let extractedCertiUrl = null

            if (cleanNotes.includes('[CERTIFICADO ANTECEDENTES]:')) {
                const match = cleanNotes.match(/\[CERTIFICADO ANTECEDENTES\]: (\/api\/files\/candidates_cv\/[a-f0-9-]+\/[a-zA-Z0-9._-]+|https:\/\/[^\s]+)/);
                if (match) {
                    extractedCertiUrl = match[1]
                    // Remove the line from notes for display
                    cleanNotes = cleanNotes.replace(match[0], '').trim()
                }
            }

            setCandidate({
                id: data.candidates.id,
                first_name: data.candidates.first_name,
                last_name: data.candidates.last_name,
                email: data.candidates.email,
                phone: data.candidates.phone,
                avatar_url: data.candidates.avatar_url,
                linkedin_url: data.candidates.linkedin_url,
                resume_url: data.candidates.resume_url,
                source: data.candidates.source,
                notes: cleanNotes,
                stage: data.stage,
                applied_at: data.applied_at,
                // @ts-ignore
                job_title: data.job_postings?.title,
                certiUrl: extractedCertiUrl
            })
        }
        setLoading(false)
    }

    async function saveNotes() {
        if (!candidateId || !candidate) return
        setUpdating(true)
        try {
            // Re-append certiUrl if exists when saving to DB
            let notesToSave = candidate.notes || ''
            if (candidate.certiUrl) {
                notesToSave += `\n\n[CERTIFICADO ANTECEDENTES]: ${candidate.certiUrl}`
            }

            const { error } = await supabase
                .from('job_applications')
                .update({ notes: notesToSave })
                .eq('id', candidateId)

            if (error) throw error

            toast({
                title: "Notas actualizadas",
                description: "La información ha sido guardada correctamente."
            })

            if (onCandidateUpdate) {
                onCandidateUpdate()
            }

        } catch (error) {
            console.error(error)
            toast({
                title: "Error",
                description: "No se pudieron guardar las notas.",
                variant: 'destructive'
            })
        } finally {
            setUpdating(false)
        }
    }

    async function handleStageChange(newStage: string) {
        if (!candidateId) return
        setUpdating(true)
        try {
            const { error } = await supabase
                .from('job_applications')
                .update({ stage: newStage })
                .eq('id', candidateId)

            if (error) throw error

            // Update local state to reflect change immediately (optional)
            if (candidate) {
                setCandidate({ ...candidate, stage: newStage })
            }

            if (onCandidateUpdate) {
                onCandidateUpdate()
            }

            const stageLabels: Record<string, string> = {
                'screening': 'En Revisión (Screening)',
                'interview': 'Entrevista',
                'rejected': 'Rechazado',
                'applied': 'Aplicado'
            }

            toast({
                title: "Estado actualizado",
                description: `El candidato ha sido movido a: ${stageLabels[newStage] || newStage}`,
                variant: newStage === 'rejected' ? 'destructive' : 'default'
            })

        } catch (err) {
            console.error("Error updating stage:", err)
            toast({
                title: "Error",
                description: "No se pudo actualizar el estado del candidato.",
                variant: "destructive"
            })
        } finally {
            setUpdating(false)
        }
    }

    if (!isOpen) return null

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="atlas-drawer atlas-drawer-wide">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
                        <DialogTitle className="sr-only">Cargando perfil del candidato</DialogTitle>
                        <DialogDescription className="sr-only">Espere mientras se carga la información.</DialogDescription>
                        <span className="text-sm">Cargando perfil...</span>
                    </div>
                ) : candidate ? (
                    <>
                        <DialogHeader className="atlas-drawer-header">
                            <div className="flex items-start gap-4">
                                <Avatar className="h-16 w-16 sm:h-20 sm:w-20 border-2 border-border shrink-0">
                                    <AvatarImage src={candidate.avatar_url || ''} />
                                    <AvatarFallback className="text-xl bg-accent text-primary font-semibold">
                                        {candidate.first_name[0]}{candidate.last_name[0]}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0 space-y-1.5">
                                    <DialogTitle className="text-xl sm:text-2xl font-bold text-foreground break-words">
                                        {candidate.first_name} {candidate.last_name}
                                    </DialogTitle>
                                    <DialogDescription className="text-muted-foreground flex flex-wrap items-center gap-1.5">
                                        <Briefcase className="h-3.5 w-3.5 shrink-0" />
                                        Postulante para <span className="font-medium text-foreground">{candidate.job_title}</span>
                                    </DialogDescription>
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        <Badge variant="outline" className="gap-1 bg-muted/40 tabular-nums">
                                            <Clock className="h-3 w-3" />
                                            {candidate.applied_at ? new Date(candidate.applied_at).toLocaleDateString("es-PE") : 'N/A'}
                                        </Badge>
                                        <Badge
                                            variant="outline"
                                            className={`capitalize ${
                                                candidate.stage === 'applied' ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25' :
                                                candidate.stage === 'screening' ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25' :
                                                candidate.stage === 'interview' ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25' :
                                                candidate.stage === 'offer' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25' :
                                                candidate.stage === 'hired' ? 'bg-primary/10 text-primary border-primary/25' :
                                                candidate.stage === 'rejected' ? 'bg-destructive/10 text-destructive border-destructive/25' :
                                                'bg-muted text-muted-foreground border-border'
                                            }`}
                                        >
                                            {candidate.stage === 'rejected' ? 'Rechazado' : candidate.stage}
                                        </Badge>
                                    </div>
                                </div>
                            </div>
                        </DialogHeader>

                        <div className="atlas-drawer-body">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-5">
                                    <section>
                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-2">
                                            <Mail className="h-3.5 w-3.5" />
                                            Contacto
                                        </h4>
                                        <div className="space-y-2 text-sm">
                                            <div className="flex items-center gap-2.5 p-3 bg-muted/40 border border-border rounded-xl">
                                                <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
                                                <span className="text-foreground truncate">{candidate.email || 'No especificado'}</span>
                                            </div>
                                            <div className="flex items-center gap-2.5 p-3 bg-muted/40 border border-border rounded-xl">
                                                <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                                                <span className="text-foreground tabular-nums">{candidate.phone || 'No especificado'}</span>
                                            </div>
                                            {candidate.linkedin_url && (
                                                <a
                                                    href={candidate.linkedin_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex items-center gap-2.5 p-3 bg-accent/55 border border-primary/20 text-primary rounded-xl hover:bg-accent transition-colors font-medium"
                                                >
                                                    <ExternalLink className="h-4 w-4 shrink-0" />
                                                    Perfil de LinkedIn
                                                </a>
                                            )}
                                        </div>
                                    </section>

                                    <section>
                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-2">
                                            <FileText className="h-3.5 w-3.5" />
                                            Documentos
                                        </h4>
                                        <div className="space-y-2.5">
                                            {candidate.resume_url ? (
                                                <div className="p-3.5 border border-border rounded-xl bg-card flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="h-10 w-10 bg-destructive/10 rounded-lg flex items-center justify-center text-destructive shrink-0">
                                                            <FileText className="h-5 w-5" />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-sm text-foreground truncate">Curriculum Vitae</p>
                                                            <p className="text-xs text-muted-foreground">Documento Principal</p>
                                                        </div>
                                                    </div>
                                                    <Button size="sm" variant="outline" asChild className="shrink-0">
                                                        <a href={candidate.resume_url} target="_blank" rel="noopener noreferrer">
                                                            Ver
                                                        </a>
                                                    </Button>
                                                </div>
                                            ) : (
                                                <div className="text-sm text-muted-foreground rounded-xl border border-dashed border-border p-3.5">
                                                    No hay CV adjunto
                                                </div>
                                            )}

                                            {candidate.certiUrl && (
                                                <div className="p-3.5 border border-amber-500/25 rounded-xl bg-amber-500/10 flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="h-10 w-10 bg-card rounded-lg border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                                                            <FileText className="h-5 w-5" />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-sm text-foreground truncate">Certificado</p>
                                                            <p className="text-xs text-muted-foreground">Antecedentes</p>
                                                        </div>
                                                    </div>
                                                    <Button size="sm" variant="outline" asChild className="shrink-0 bg-card">
                                                        <a href={candidate.certiUrl} target="_blank" rel="noopener noreferrer">
                                                            Ver
                                                        </a>
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    </section>
                                </div>

                                <div className="space-y-3 flex flex-col">
                                    <section className="flex-1 flex flex-col">
                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-2">
                                            <FileText className="h-3.5 w-3.5" />
                                            Notas Internas
                                        </h4>
                                        <div className="flex-1 flex flex-col gap-2.5">
                                            <Textarea
                                                className="bg-muted/35 min-h-[200px] flex-1 resize-none p-3.5"
                                                placeholder="Escribe notas sobre el candidato, razones de rechazo o puntos clave..."
                                                value={candidate.notes || ''}
                                                onChange={(e) => setCandidate({ ...candidate, notes: e.target.value })}
                                            />
                                            <div className="flex justify-end">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={saveNotes}
                                                    disabled={updating}
                                                >
                                                    Guardar Notas
                                                </Button>
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            </div>
                        </div>

                        <DialogFooter className="atlas-drawer-footer flex-col-reverse sm:flex-row sm:justify-between gap-2 sm:space-x-0">
                            <Button variant="outline" onClick={() => onOpenChange(false)}>
                                Cerrar
                            </Button>
                            {candidate.stage !== 'rejected' && (
                                <div className="flex flex-wrap gap-2 justify-end">
                                    <Button
                                        variant="outline"
                                        className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                        onClick={() => handleStageChange('rejected')}
                                        disabled={updating}
                                    >
                                        Rechazar
                                    </Button>

                                    {candidate.stage === 'applied' && (
                                        <Button
                                            variant="outline"
                                            onClick={() => handleStageChange('screening')}
                                            disabled={updating}
                                        >
                                            Mover a Revisión
                                        </Button>
                                    )}
                                    <Button
                                        onClick={() => handleStageChange('interview')}
                                        disabled={updating}
                                    >
                                        Mover a Entrevista
                                    </Button>
                                </div>
                            )}
                        </DialogFooter>
                    </>
                ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                        <DialogTitle className="sr-only">Perfil no encontrado</DialogTitle>
                        <DialogDescription className="sr-only">No se encontró información del candidato.</DialogDescription>
                        <p className="text-sm">No se encontró información del candidato.</p>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}
