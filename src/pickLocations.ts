import type { PartLocation } from './buildableSetsApi'

export function pickLocations(locations: PartLocation[], required: number) {
  const grouped = new Map<string | null, number>()
  for (const item of locations) grouped.set(item.location, (grouped.get(item.location) ?? 0) + item.quantity)
  const bins = Array.from(grouped, ([location, quantity]) => ({ location, quantity }))
  bins.sort((a, b) => a.location === null ? (b.location === null ? 0 : 1)
    : b.location === null ? -1 : b.quantity - a.quantity || (a.location < b.location ? -1 : a.location > b.location ? 1 : 0))
  let remaining = required
  return bins.map((bin) => {
    const take = Math.min(remaining, bin.quantity)
    remaining -= take
    return { ...bin, take }
  })
}
