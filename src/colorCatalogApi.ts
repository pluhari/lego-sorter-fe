export type CatalogColor = {
  id: number
  name: string
  rgb: string
  isTransparent: boolean
}

export type ColorCatalog = {
  colors: CatalogColor[]
  lastUpdatedAt: string | null
}

function isColor(value: unknown): value is CatalogColor {
  if (typeof value !== 'object' || value === null) return false
  const color = value as Record<string, unknown>
  return Number.isInteger(color.id) && typeof color.name === 'string'
    && typeof color.rgb === 'string' && /^[a-f\d]{6}$/i.test(color.rgb)
    && typeof color.isTransparent === 'boolean'
}

export async function loadColorCatalog(signal?: AbortSignal): Promise<ColorCatalog> {
  const response = await fetch('/api/catalog/colors', { signal })
  if (!response.ok) throw new Error('Could not load the color catalog.')
  const data: unknown = await response.json()
  if (typeof data !== 'object' || data === null || !('colors' in data) || !Array.isArray(data.colors)
      || !data.colors.every(isColor) || !('lastUpdatedAt' in data)
      || !(data.lastUpdatedAt === null || (typeof data.lastUpdatedAt === 'string' && !Number.isNaN(Date.parse(data.lastUpdatedAt))))) {
    throw new Error('The API returned an invalid color catalog.')
  }
  return { colors: data.colors, lastUpdatedAt: data.lastUpdatedAt }
}

export async function refreshColorCatalog(): Promise<void> {
  const response = await fetch('/api/catalog/colors/refresh', { method: 'POST' })
  if (!response.ok) {
    let message = 'Could not refresh the color catalog. The previous catalog remains available.'
    try {
      const problem: unknown = await response.json()
      if (typeof problem === 'object' && problem !== null && 'title' in problem && typeof problem.title === 'string') message = problem.title
    } catch {
      // Some errors do not include a response body.
    }
    throw new Error(message)
  }
}
