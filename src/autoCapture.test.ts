import { describe, expect, it } from 'vitest'
import { AutoCapture } from './autoCapture'

describe('automatic capture', () => {
  it('captures a stable part only once and rearms after it is removed and review ends', () => {
    const empty = new Uint8ClampedArray(400)
    const occupied = new Uint8ClampedArray(400).fill(100)
    const detector = new AutoCapture(empty)
    expect(Array.from({ length: 10 }, () => detector.sample(occupied, true)).filter(Boolean)).toHaveLength(1)
    for (let i = 0; i < 5; i++) expect(detector.sample(empty, false)).toBe(false)
    expect(Array.from({ length: 6 }, () => detector.sample(occupied, true)).filter(Boolean)).toHaveLength(0)
    for (let i = 0; i < 3; i++) detector.sample(empty, true)
    expect(Array.from({ length: 6 }, () => detector.sample(occupied, true)).filter(Boolean)).toHaveLength(1)
  })
})
