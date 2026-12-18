// Mantener el cierre histórico explícito. El cambio de calendario no cierra pedidos pendientes.
export function fiscalYear(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Lima", year: "numeric" }).format(now)
}

export function fiscalYears(current = fiscalYear()) {
  return Array.from({ length: Math.max(1, Number(current) - 2025 + 1) }, (_, i) => String(Number(current) - i))
}

export function isClosedYear(year: string) {
  return Number(year) <= 2025
}

export function hasPendingDelivery(sale: {
  sale_status: string | null
  deliveries: { delivery_status: string }[]
}) {
  if (sale.sale_status === "rechazada") return false
  if (!sale.deliveries.length) return sale.sale_status !== "firmado"
  return sale.deliveries.some(({ delivery_status }) =>
    !["delivered", "signed_guide", "cancelled"].includes(delivery_status))
}
