import { describe, expect, it } from 'vitest'
import { searchInventory } from './inventorySearch'
import type { InventoryPart } from './inventoryApi'

const parts: InventoryPart[] = [
  { id: 1, partNumber: '30010', colorId: 4, quantity: 3, location: 'A1', imageUrl: null },
  { id: 2, partNumber: '3001', colorId: 4, quantity: 0, location: 'B2', imageUrl: null },
  { id: 3, partNumber: '2x4', colorId: 15, quantity: 2, location: null, imageUrl: null },
]

describe('searchInventory', () => {
  it('returns all entries when the query is blank', () => {
    expect(searchInventory(parts, '  ')).toEqual(parts)
  })

  it('ranks an exact part number above partial matches', () => {
    expect(searchInventory(parts, '3001').map((part) => part.id)).toEqual([2, 1])
  })

  it('matches all terms across part number, color ID and location', () => {
    expect(searchInventory(parts, '3001 4 b2').map((part) => part.id)).toEqual([2])
    expect(searchInventory(parts, '3001 15')).toEqual([])
  })

  it('normalizes dimension notation and ignores case', () => {
    expect(searchInventory(parts, '2 × 4').map((part) => part.id)).toEqual([3])
    expect(searchInventory(parts, 'a1').map((part) => part.id)).toEqual([1])
  })
})
