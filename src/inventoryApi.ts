export type InventoryPart = {
  id: number
  partNumber: string
  colorId: number
  quantity: number
  location: string | null
  imageUrl: string | null
}

export type NewPart = Omit<InventoryPart, 'id' | 'imageUrl'>
export type PartUpdate = Pick<InventoryPart, 'quantity'> & { location: string }

export function isPart(value: unknown): value is InventoryPart {
  if (typeof value !== 'object' || value === null) return false
  const part = value as Record<string, unknown>
  return Number.isInteger(part.id) && typeof part.partNumber === 'string'
    && Number.isInteger(part.colorId) && Number.isInteger(part.quantity)
    && (part.location === null || typeof part.location === 'string')
    && (part.imageUrl === null || typeof part.imageUrl === 'string')
}

async function request(path: string, options?: RequestInit): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(path, options)
  } catch {
    throw new Error('Could not reach the API. Check that the backend is running.')
  }
  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status}).`
    try {
      const problem: unknown = await response.json()
      if (typeof problem === 'object' && problem !== null && 'title' in problem && typeof problem.title === 'string') {
        message = problem.title
      }
    } catch {
      // The API may return an empty error response.
    }
    throw new Error(message)
  }
  if (response.status === 204) return undefined
  try {
    return await response.json()
  } catch {
    throw new Error('The API returned an invalid response.')
  }
}

export async function listParts(signal: AbortSignal): Promise<InventoryPart[]> {
  const parts: InventoryPart[] = []
  const limit = 100
  for (let offset = 0; ; offset += limit) {
    const data = await request(`/api/inventory?offset=${offset}&limit=${limit}`, { signal })
    if (!Array.isArray(data) || !data.every(isPart)) throw new Error('The API returned an invalid inventory list.')
    parts.push(...data)
    if (data.length < limit) return parts
  }
}

async function savePart(path: string, method: string, body: NewPart | PartUpdate): Promise<InventoryPart> {
  const data = await request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!isPart(data)) throw new Error('The API returned an invalid inventory item. Refresh the list before retrying.')
  return data
}

export const createPart = (part: NewPart) => savePart('/api/inventory', 'POST', part)
export const updatePart = (id: number, part: PartUpdate) => savePart(`/api/inventory/${id}`, 'PATCH', part)
export async function deletePart(id: number): Promise<void> {
  await request(`/api/inventory/${id}`, { method: 'DELETE' })
}
