import { getDeliveryStatusLabel } from "@/lib/role-capabilities"

export type ClientKind = "government" | "private"

export type OperationBlockKind =
  | "completed"
  | "cancelled"
  | "blocked_logistics"
  | "blocked_documentation"
  | "awaiting_payment"
  | "overdue_payment"

export interface ChecklistStep {
  id: string
  label: string
  completed: boolean
  blocking: boolean
  ownerArea: string
  detail: string
}

export interface OperationLifecycleInput {
  sale: {
    sale_status?: string | null
    ocam?: string | null
    exp_siaf?: string | null
    entity_ruc?: string | null
    client_type?: string | null
  }
  deliveries: Array<{
    delivery_status: string
    tracking_number?: string | null
  }>
  vouchers: Array<{
    file_name: string
    admin_confirmed: boolean
    accounting_confirmed: boolean
    status?: string | null
  }>
  collections: Array<{
    collection_status: string
    days_in_current_status?: number | null
    payment_deadline_days?: number | null
  }>
  attachmentsCount?: number
}

export interface OperationLifecycleEvaluation {
  clientKind: ClientKind
  clientKindLabel: string
  blockKind: OperationBlockKind
  blockLabel: string
  responsibleArea: string
  blockingReasons: string[]
  steps: ChecklistStep[]
  completedCount: number
  totalCount: number
  summaryAction: string
}

const PAID_COLLECTION_STATUSES = new Set(["paid", "pagado", "closed"])
const CANCELLED_SALE_STATUSES = new Set(["cancelled", "rechazada", "rejected"])

export function resolveClientKind(
  clientType?: string | null,
  hints?: { ocam?: string | null; expSiaf?: string | null; entityRuc?: string | null },
): ClientKind {
  const normalized = (clientType || "").trim().toLowerCase()
  if (normalized === "government" || normalized === "gobierno" || normalized === "publico") {
    return "government"
  }
  if (normalized === "private" || normalized === "privado") {
    return "private"
  }
  if (Boolean(hints?.ocam?.trim()) || Boolean(hints?.expSiaf?.trim())) {
    return "government"
  }
  return "private"
}

export function evaluateOperationLifecycle(
  input: OperationLifecycleInput,
): OperationLifecycleEvaluation {
  const clientKind = resolveClientKind(input.sale.client_type, {
    ocam: input.sale.ocam,
    expSiaf: input.sale.exp_siaf,
    entityRuc: input.sale.entity_ruc,
  })
  const clientKindLabel = clientKind === "government" ? "Entidad Pública" : "Cliente Privado"

  const saleStatus = (input.sale.sale_status || "").toLowerCase()
  const activeDeliveries = input.deliveries.filter((d) => d.delivery_status !== "cancelled")
  const hasDelivery = activeDeliveries.length > 0
  const hasDeliveredOrSigned = activeDeliveries.some(
    (d) => d.delivery_status === "delivered" || d.delivery_status === "signed_guide",
  )
  const hasSignedGuide = activeDeliveries.some((d) => d.delivery_status === "signed_guide")
  const hasTrackingRef = activeDeliveries.some((d) => Boolean(d.tracking_number?.trim()))
  const attachmentsCount = input.attachmentsCount ?? 0

  const hasOrderRefs = Boolean(input.sale.ocam?.trim()) || Boolean(input.sale.exp_siaf?.trim())
  const hasVoucher = input.vouchers.length > 0
  const confirmedVoucher = input.vouchers.some((v) => v.admin_confirmed && v.accounting_confirmed)
  const pendingVoucher = input.vouchers.find((v) => !v.admin_confirmed || !v.accounting_confirmed)

  const collectionPaid = input.collections.some((c) =>
    PAID_COLLECTION_STATUSES.has((c.collection_status || "").toLowerCase()),
  )
  const openCollection = input.collections.find(
    (c) =>
      !PAID_COLLECTION_STATUSES.has((c.collection_status || "").toLowerCase()) &&
      (c.collection_status || "").toLowerCase() !== "cancelled",
  )

  let voucherDetail = "Falta cargar factura o comprobante vinculado."
  let voucherOwner = "Administración / Contabilidad"
  if (confirmedVoucher) {
    voucherDetail = "Comprobante confirmado por Administración y Contabilidad."
  } else if (pendingVoucher) {
    const missing: string[] = []
    if (!pendingVoucher.admin_confirmed) missing.push("Administración")
    if (!pendingVoucher.accounting_confirmed) missing.push("Contabilidad")
    voucherDetail = `Pendiente confirmación de ${pendingVoucher.file_name} por: ${missing.join(" y ")}.`
    voucherOwner = missing.join(" / ")
  }

  let collectionDetail = "Aún no se registra cierre de cobro en cartera."
  if (collectionPaid) {
    collectionDetail = "Pago conciliado / cobranza cerrada."
  } else if (openCollection) {
    const days = openCollection.days_in_current_status ?? 0
    const deadline = openCollection.payment_deadline_days
    collectionDetail = deadline
      ? `Estado: ${openCollection.collection_status} (${days}/${deadline} días).`
      : `Estado: ${openCollection.collection_status} (${days} días en estado actual).`
  }

  const steps: ChecklistStep[] =
    clientKind === "government"
      ? [
          {
            id: "order_refs",
            label: "OCAM y/o Expediente SIAF registrados",
            completed: hasOrderRefs,
            blocking: !hasOrderRefs,
            ownerArea: "Comercial / Acuerdos Marco",
            detail: hasOrderRefs
              ? [input.sale.ocam ? `OCAM: ${input.sale.ocam}` : null, input.sale.exp_siaf ? `SIAF: ${input.sale.exp_siaf}` : null]
                  .filter(Boolean)
                  .join(" · ")
              : "Registrar OCAM o SIAF para habilitar el expediente público.",
          },
          {
            id: "delivery_dispatched",
            label: "Entrega registrada y despachada",
            completed: hasDelivery,
            blocking: !hasDelivery,
            ownerArea: "Logística / Almacén",
            detail: hasDelivery
              ? `Estado actual: ${getDeliveryStatusLabel(activeDeliveries[0].delivery_status)}.`
              : "Crear entrega en el tablero Kanban para iniciar el despacho.",
          },
          {
            id: "signed_guide",
            label: "Guía firmada y sustento",
            completed: hasSignedGuide,
            blocking: !hasSignedGuide,
            ownerArea: "Logística / Almacén",
            detail: hasSignedGuide
              ? hasTrackingRef || attachmentsCount > 0
                ? `Guía firmada${hasTrackingRef ? ` (${activeDeliveries.find((d) => d.tracking_number)?.tracking_number})` : ""}${attachmentsCount > 0 ? ` · ${attachmentsCount} adjunto(s)` : ""}.`
                : "Guía marcada como firmada; recomendable adjuntar escaneo o número de guía."
              : hasDeliveredOrSigned
                ? "Entregado físicamente; falta confirmar guía firmada para liberar cobranza."
                : "Pendiente completar entrega y firma de guía.",
          },
          {
            id: "voucher_confirmed",
            label: "Comprobante confirmado (Admin + Contabilidad)",
            completed: confirmedVoucher,
            blocking: !confirmedVoucher,
            ownerArea: voucherOwner,
            detail: voucherDetail,
          },
          {
            id: "collection_closed",
            label: "Cobranza cerrada / pagada",
            completed: collectionPaid,
            blocking: !collectionPaid,
            ownerArea: "Cobranzas",
            detail: collectionDetail,
          },
        ]
      : [
          {
            id: "order_confirmed",
            label: "Pedido registrado y vigente",
            completed: !CANCELLED_SALE_STATUSES.has(saleStatus),
            blocking: CANCELLED_SALE_STATUSES.has(saleStatus),
            ownerArea: "Comercial",
            detail: CANCELLED_SALE_STATUSES.has(saleStatus)
              ? "Pedido cancelado o rechazado."
              : "Pedido activo en cartera comercial.",
          },
          {
            id: "delivery_completed",
            label: "Entrega realizada",
            completed: hasDeliveredOrSigned,
            blocking: !hasDeliveredOrSigned,
            ownerArea: "Logística / Almacén",
            detail: hasDeliveredOrSigned
              ? `Estado actual: ${getDeliveryStatusLabel(activeDeliveries.find((d) => d.delivery_status === "delivered" || d.delivery_status === "signed_guide")?.delivery_status)}.`
              : hasDelivery
                ? `En curso: ${getDeliveryStatusLabel(activeDeliveries[0].delivery_status)}.`
                : "Registrar entrega en el tablero Kanban.",
          },
          {
            id: "voucher_confirmed",
            label: "Comprobante confirmado (Admin + Contabilidad)",
            completed: confirmedVoucher,
            blocking: !confirmedVoucher,
            ownerArea: voucherOwner,
            detail: voucherDetail,
          },
          {
            id: "collection_closed",
            label: "Pago conciliado / cobranza cerrada",
            completed: collectionPaid,
            blocking: !collectionPaid,
            ownerArea: "Cobranzas",
            detail: collectionDetail,
          },
        ]

  const completedCount = steps.filter((s) => s.completed).length
  const totalCount = steps.length

  if (CANCELLED_SALE_STATUSES.has(saleStatus)) {
    return {
      clientKind,
      clientKindLabel,
      blockKind: "cancelled",
      blockLabel: "Operación Cancelada",
      responsibleArea: "Sin responsable",
      blockingReasons: [],
      steps,
      completedCount,
      totalCount,
      summaryAction: "Operación cerrada como cancelada o rechazada. No requiere acciones pendientes.",
    }
  }

  if (collectionPaid || completedCount === totalCount) {
    return {
      clientKind,
      clientKindLabel,
      blockKind: "completed",
      blockLabel: "Operación Completa",
      responsibleArea: "Ninguna",
      blockingReasons: [],
      steps,
      completedCount,
      totalCount,
      summaryAction: "Operación completa: entrega confirmada, comprobante validado y cobranza cerrada.",
    }
  }

  const blockingReasons: string[] = []
  const docMissingRefs = clientKind === "government" && !hasOrderRefs
  const docMissingSignedGuide = clientKind === "government" && hasDeliveredOrSigned && !hasSignedGuide
  const docMissingVoucher = !hasVoucher
  const docPendingConfirmation = hasVoucher && !confirmedVoucher

  if (!hasDelivery) {
    blockingReasons.push("No se ha registrado entrega en el tablero Kanban.")
    return {
      clientKind,
      clientKindLabel,
      blockKind: "blocked_logistics",
      blockLabel: "En Despacho",
      responsibleArea: "Logística / Almacén",
      blockingReasons,
      steps,
      completedCount,
      totalCount,
      summaryAction: "Registrar la entrega o guía en el tablero Kanban para iniciar el despacho.",
    }
  }

  if (!hasDeliveredOrSigned) {
    blockingReasons.push(`Entrega en estado ${getDeliveryStatusLabel(activeDeliveries[0].delivery_status)}.`)
    return {
      clientKind,
      clientKindLabel,
      blockKind: "blocked_logistics",
      blockLabel: "En Despacho",
      responsibleArea: "Logística / Almacén",
      blockingReasons,
      steps,
      completedCount,
      totalCount,
      summaryAction: `Avanzar entrega (${getDeliveryStatusLabel(activeDeliveries[0].delivery_status)}) hasta completar despacho.`,
    }
  }

  if (docMissingRefs || docMissingSignedGuide || docMissingVoucher || docPendingConfirmation) {
    let responsibleArea = "Administración / Contabilidad"
    if (docMissingRefs) {
      blockingReasons.push("Falta OCAM y/o Expediente SIAF para cliente público.")
      responsibleArea = "Comercial / Acuerdos Marco"
    }
    if (docMissingSignedGuide) {
      blockingReasons.push("Falta guía firmada para habilitar el cobro.")
      if (!docMissingRefs) responsibleArea = "Logística / Almacén"
    }
    if (docMissingVoucher) {
      blockingReasons.push("Falta cargar comprobante o factura vinculada.")
      if (!docMissingRefs && !docMissingSignedGuide) responsibleArea = "Administración / Contabilidad"
    }
    if (docPendingConfirmation && pendingVoucher) {
      blockingReasons.push(voucherDetail)
      if (!docMissingRefs && !docMissingSignedGuide) responsibleArea = voucherOwner
    }

    return {
      clientKind,
      clientKindLabel,
      blockKind: "blocked_documentation",
      blockLabel: "Bloqueo Documental",
      responsibleArea,
      blockingReasons,
      steps,
      completedCount,
      totalCount,
      summaryAction: blockingReasons[0],
    }
  }

  // Documentación completa: ahora evaluar estado real de deuda/cobranza
  const statusLower = (openCollection?.collection_status || "").toLowerCase()
  const days = openCollection?.days_in_current_status ?? 0
  const deadline = openCollection?.payment_deadline_days ?? null
  const isOverdue =
    statusLower === "rojo" || (deadline !== null && deadline > 0 && days > deadline)

  if (isOverdue) {
    const reason =
      deadline !== null && days > deadline
        ? `Plazo excedido (${days} de ${deadline} días) con documentación completa.`
        : `Cobranza en estado rojo (${days} días) con documentación completa.`
    return {
      clientKind,
      clientKindLabel,
      blockKind: "overdue_payment",
      blockLabel: "Deuda Vencida",
      responsibleArea: "Cobranzas",
      blockingReasons: [reason],
      steps,
      completedCount,
      totalCount,
      summaryAction: `Gestionar cobro vencido en Cobranzas (${reason})`,
    }
  }

  return {
    clientKind,
    clientKindLabel,
    blockKind: "awaiting_payment",
    blockLabel: "En Plazo de Cobro",
    responsibleArea: "Cobranzas",
    blockingReasons: [],
    steps,
    completedCount,
    totalCount,
    summaryAction: openCollection
      ? `Dar seguimiento a cobranza (estado: ${openCollection.collection_status}, ${days} días en el estado actual).`
      : "Verificar seguimiento en Cobranzas para la operación documentada.",
  }
}
