export function movementAmount(row: {
  total_amount: number | null
  quantity: number
  movement_type: string
  entry_price: number | null
  exit_price: number | null
}) {
  if (row.total_amount != null) return row.total_amount
  const price = row.movement_type === "entrada" ? row.entry_price
    : row.movement_type === "salida" ? row.exit_price : null
  return price == null ? null : Number((price * row.quantity).toFixed(2))
}
