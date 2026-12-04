import { describe, expect, it } from 'vitest'
import { pickLocations } from './pickLocations'

describe('pickLocations', () => {
  it('groups bins, allocates largest named bins first, then unassigned stock', () => {
    expect(pickLocations([
      { entryId: 1, location: 'A1', quantity: 3 },
      { entryId: 2, location: 'A1', quantity: 2 },
      { entryId: 3, location: 'B2', quantity: 4 },
      { entryId: 4, location: null, quantity: 10 },
    ], 8)).toEqual([
      { location: 'A1', quantity: 5, take: 5 },
      { location: 'B2', quantity: 4, take: 3 },
      { location: null, quantity: 10, take: 0 },
    ])
  })

  it('uses unassigned pieces when named bins are insufficient', () => {
    expect(pickLocations([{ entryId: 1, location: 'A', quantity: 1 }, { entryId: 2, location: null, quantity: 3 }], 3))
      .toEqual([{ location: 'A', quantity: 1, take: 1 }, { location: null, quantity: 3, take: 2 }])
  })
})
