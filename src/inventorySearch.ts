import type { InventoryPart } from './inventoryApi'

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFKC').replace(/(\d)\s*[x×]\s*(?=\d)/g, '$1x').trim()
}

export function searchInventory(parts: InventoryPart[], query: string): InventoryPart[] {
  const normalized = normalize(query)
  if (!normalized) return parts
  const terms = normalized.split(/\s+/)
  return parts.filter((part) => {
    const fields = [part.partNumber, String(part.colorId), part.location ?? ''].map(normalize)
    return terms.every((term) => fields.some((field) => field.includes(term)))
  }).sort((a, b) => Number(normalize(b.partNumber) === normalized) - Number(normalize(a.partNumber) === normalized))
}
