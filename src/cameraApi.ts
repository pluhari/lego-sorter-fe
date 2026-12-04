import { isPart } from './inventoryApi'
import type { InventoryPart } from './inventoryApi'

export type Candidate = { name: string, partNumber: string | null, colorId: number | null, imageUrl: string | null }
export type Receipt = { operationId: string, entryId: number | null, partNumber: string, colorId: number, quantity: number, location: string | null }

export class ApiError extends Error {
  readonly uncertain: boolean
  constructor(message: string, uncertain: boolean) { super(message); this.uncertain = uncertain }
}

async function post(url: string, options: RequestInit): Promise<unknown> {
  let response: Response
  try { response = await fetch(url, options) }
  catch { throw new ApiError('The request could not be completed. Check your connection.', true) }
  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status}).`
    try {
      const body: unknown = await response.json()
      if (typeof body === 'object' && body !== null && 'title' in body && typeof body.title === 'string') message = body.title
    } catch { /* Response may be empty. */ }
    throw new ApiError(message, response.status >= 500 || response.status === 408 || response.status === 429)
  }
  try { return await response.json() }
  catch { throw new ApiError('The server returned an invalid response.', true) }
}

export async function recognize(images: Blob[], signal: AbortSignal): Promise<Candidate[]> {
  const form = new FormData()
  images.forEach((image, index) => form.append('images', image, `view-${index + 1}.jpg`))
  const data = await post('/api/recognitions', { method: 'POST', body: form, signal })
  if (typeof data !== 'object' || data === null || !('candidates' in data) || !Array.isArray(data.candidates)
    || !data.candidates.every((candidate: unknown) => {
      if (typeof candidate !== 'object' || candidate === null) return false
      const c = candidate as Record<string, unknown>
      return typeof c.name === 'string' && (c.partNumber === null || typeof c.partNumber === 'string')
        && (c.colorId === null || (Number.isInteger(c.colorId) && Number(c.colorId) >= 0))
        && (c.imageUrl === null || typeof c.imageUrl === 'string')
    })) throw new ApiError('The server returned invalid recognition results.', false)
  return data.candidates as Candidate[]
}

export async function submitReceipt(receipt: Receipt): Promise<InventoryPart> {
  const data = await post('/api/inventory/receipts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(receipt), signal: AbortSignal.timeout(30000),
  })
  if (!isPart(data)) throw new ApiError('The server returned an invalid receipt response. Retry the same operation.', true)
  return data
}
