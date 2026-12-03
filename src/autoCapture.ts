// Compare downsampled RGB frames against the empty mat and one another.
export function frameDifference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  if (a.length !== b.length || a.length === 0) return 1
  let changed = 0
  for (let i = 0; i < a.length; i += 4) {
    if ((Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3 > 25) changed++
  }
  return changed / (a.length / 4)
}

export class AutoCapture {
  private readonly background: Uint8ClampedArray
  private previous: Uint8ClampedArray | null = null
  private stable = 0
  private emptyFrames = 0
  private armed = true
  constructor(background: Uint8ClampedArray) { this.background = background }

  sample(frame: Uint8ClampedArray, ready: boolean): boolean {
    const empty = frameDifference(frame, this.background) < 0.035
    this.emptyFrames = empty ? this.emptyFrames + 1 : 0
    if (!this.armed && ready && this.emptyFrames >= 3) this.armed = true
    const stable = this.previous !== null && frameDifference(frame, this.previous) < 0.015
    this.stable = !empty && stable ? this.stable + 1 : 0
    this.previous = frame.slice()
    if (ready && this.armed && this.stable >= 4) {
      this.armed = false
      this.stable = 0
      return true
    }
    return false
  }
}
