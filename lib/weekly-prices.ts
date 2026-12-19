interface PricedOrder {
  product: string
  partNumber?: string | null
  unitPrice: number
}

export function weeklyPrices(orders: PricedOrder[]) {
  const groups: Record<string, {
    pn: string; name: string; count: number; sum: number; min: number; max: number
  }> = Object.create(null)
  for (const { product, partNumber, unitPrice } of orders) {
    const key = partNumber && partNumber !== "N/A" ? partNumber : product
    const group = groups[key] ??= { pn: key, name: product, count: 0, sum: 0, min: unitPrice, max: unitPrice }
    group.count++
    group.sum += unitPrice
    group.min = Math.min(group.min, unitPrice)
    group.max = Math.max(group.max, unitPrice)
    if (product.length > group.name.length) group.name = product
  }
  return Object.values(groups).map(({ sum, ...item }) => ({ ...item, avg: sum / item.count }))
    .sort((a, b) => b.count - a.count)
}
