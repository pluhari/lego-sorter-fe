export type StockSource = 'inventory' | 'demo'
export type SetMatch = {
  setNumber: string; name: string; year: number; imageUrl: string | null
  inventoryVersion: number; requiredPieces: number; matchedPieces: number
  missingPieces: number; coveragePercent: number; buildableCopies: number
}
export type MissingPart = { partNumber: string; colorId: number; requiredQuantity: number; ownedQuantity: number; missingQuantity: number }
export type SetPage = { items: SetMatch[]; total: number; offset: number; limit: number }
export type PartLocation = { entryId: number; location: string | null; quantity: number }
export type SetPart = { partNumber: string; colorId: number; requiredQuantity: number; ownedQuantity: number; missingQuantity: number; imageUrl: string | null; locations: PartLocation[] }
export type SetDetail = { set: SetMatch; missingParts: MissingPart[]; parts: SetPart[] }

export class BuildableError extends Error {
  code: string | null
  constructor(message: string, code: string | null = null) { super(message); this.code = code }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}
function isSet(value: unknown): value is SetMatch {
  if (!isRecord(value)) return false
  return typeof value.setNumber === 'string' && typeof value.name === 'string'
    && (value.imageUrl === null || typeof value.imageUrl === 'string')
    && nonnegative(value.year) && nonnegative(value.inventoryVersion) && nonnegative(value.requiredPieces)
    && nonnegative(value.matchedPieces) && nonnegative(value.missingPieces) && nonnegative(value.buildableCopies)
    && typeof value.coveragePercent === 'number' && Number.isFinite(value.coveragePercent)
    && value.coveragePercent >= 0 && value.coveragePercent <= 100
}
function isMissing(value: unknown): value is MissingPart {
  return isRecord(value) && typeof value.partNumber === 'string' && nonnegative(value.colorId)
    && nonnegative(value.requiredQuantity) && nonnegative(value.ownedQuantity)
    && nonnegative(value.missingQuantity) && value.missingQuantity > 0
}
function isSetPart(value: unknown): value is SetPart {
  return isRecord(value) && typeof value.partNumber === 'string' && nonnegative(value.colorId)
    && nonnegative(value.requiredQuantity) && value.requiredQuantity > 0 && nonnegative(value.ownedQuantity)
    && nonnegative(value.missingQuantity) && (value.imageUrl === null || typeof value.imageUrl === 'string')
    && Array.isArray(value.locations) && value.locations.every((location: unknown) =>
      isRecord(location) && nonnegative(location.entryId) && (location.location === null || typeof location.location === 'string')
      && nonnegative(location.quantity) && location.quantity > 0)
}
async function get(path: string, signal: AbortSignal): Promise<unknown> {
  let response: Response
  try { response = await fetch(path, { signal }) }
  catch { throw new BuildableError('Could not reach the API. Check that the backend is running.') }
  if (!response.ok) {
    let title = `Request failed (HTTP ${response.status}).`
    let code: string | null = null
    try {
      const problem: unknown = await response.json()
      if (isRecord(problem)) {
        if (typeof problem.title === 'string') title = problem.title
        if (response.status === 503 && typeof problem.code === 'string') code = problem.code
      }
    } catch { /* The response may not contain ProblemDetails. */ }
    throw new BuildableError(title, code)
  }
  try { return await response.json() }
  catch { throw new BuildableError('The API returned an invalid response.') }
}
export async function listBuildableSets(source: StockSource, threshold: number, offset: number, signal: AbortSignal): Promise<SetPage> {
  const query = new URLSearchParams({ source, minCoverage: String(threshold), offset: String(offset), limit: '25' })
  const data = await get(`/api/buildable-sets?${query}`, signal)
  if (!isRecord(data) || !Array.isArray(data.items) || !data.items.every(isSet)
    || !nonnegative(data.total) || !nonnegative(data.offset) || !nonnegative(data.limit) || data.limit < 1 || data.limit > 100) {
    throw new BuildableError('The API returned an invalid set list.')
  }
  return { items: data.items, total: data.total, offset: data.offset, limit: data.limit }
}
export async function getBuildableSet(setNumber: string, source: StockSource, signal: AbortSignal): Promise<SetDetail> {
  const data = await get(`/api/buildable-sets/${encodeURIComponent(setNumber)}?source=${source}`, signal)
  if (isRecord(data) && !('parts' in data)) throw new BuildableError('The backend does not provide the parts list. Start the updated backend and retry.')
  if (!isRecord(data) || !isSet(data.set) || !Array.isArray(data.missingParts) || !data.missingParts.every(isMissing)) {
    throw new BuildableError('The API returned invalid set details.')
  }
  if (!Array.isArray(data.parts) || !data.parts.every(isSetPart)) throw new BuildableError('The API returned invalid set details.')
  return { set: data.set, missingParts: data.missingParts, parts: data.parts }
}
