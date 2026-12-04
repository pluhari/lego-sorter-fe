import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { BuildableSets } from './BuildableSets'

const lighthouse = { setNumber: '30023-1', name: 'Lighthouse', year: 2011, imageUrl: null, inventoryVersion: 1, requiredPieces: 25, matchedPieces: 25, missingPieces: 0, coveragePercent: 100, buildableCopies: 2 }
const bee = { setNumber: '30022-1', name: 'Bee', year: 2011, imageUrl: 'https://example.com/bee.jpg', inventoryVersion: 1, requiredPieces: 23, matchedPieces: 22, missingPieces: 1, coveragePercent: 95.65, buildableCopies: 0 }
const near = { ...bee, setNumber: 'near-1', name: 'Near complete', coveragePercent: 99.99 }
const deficit = { partNumber: '43337', colorId: 40, requiredQuantity: 2, ownedQuantity: 1, missingQuantity: 1 }
const beeParts = [{ ...deficit, imageUrl: null, locations: [{ entryId: 1, location: 'A1', quantity: 1 }] }, { partNumber: '85080', colorId: 4, requiredQuantity: 21, ownedQuantity: 21, missingQuantity: 0, imageUrl: null, locations: [{ entryId: 2, location: 'B2', quantity: 21 }] }]
const lighthouseParts = [{ partNumber: '85080', colorId: 4, requiredQuantity: 25, ownedQuantity: 50, missingQuantity: 0, imageUrl: null, locations: [{ entryId: 10, location: 'A1', quantity: 30 }, { entryId: 25, location: 'B2', quantity: 20 }] }]
function json(data: unknown, status = 200) { return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } }) }
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  history.replaceState(null, '', '/')
  fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input)
    if (url === '/api/catalog/colors') return Promise.resolve(json({ colors: [], lastUpdatedAt: null }))
    if (url.startsWith('/api/inventory?')) return Promise.resolve(json([]))
    if (url.startsWith('/api/buildable-sets?')) return Promise.resolve(json({ items: [lighthouse, bee, near], total: 3, offset: 0, limit: 25 }))
    if (url.startsWith('/api/buildable-sets/30022-1?')) return Promise.resolve(json({ set: bee, missingParts: [deficit], parts: beeParts }))
    if (url.startsWith('/api/buildable-sets/30023-1?')) return Promise.resolve(json({ set: lighthouse, missingParts: [], parts: lighthouseParts }))
    return Promise.reject(new Error(`Unexpected request ${url}`))
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => history.replaceState(null, '', '/'))

describe('buildable sets', () => {
  it('navigates from inventory, requests the default filters, and returns to inventory', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('link', { name: 'Buildable sets' }))
    expect(await screen.findByText('Lighthouse')).toBeInTheDocument()
    expect(window.location.hash).toBe('#/buildable-sets')
    expect(screen.getByRole('link', { name: 'Buildable sets' })).toHaveAttribute('aria-current', 'page')
    expect(fetchMock).toHaveBeenCalledWith('/api/buildable-sets?source=inventory&minCoverage=80&offset=0&limit=25', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    await user.click(screen.getByRole('link', { name: 'Inventory' }))
    expect(await screen.findByRole('heading', { name: /Inventory/ })).toBeInTheDocument()
  })

  it('displays complete and partial sets without rounding near 100%, and handles image failure', async () => {
    render(<BuildableSets />)
    expect(await screen.findByText('Buildable · 2 copies')).toBeInTheDocument()
    expect(screen.getAllByText('22 of 23 pieces · 1 missing')).toHaveLength(2)
    expect(screen.getByText('99.99%')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Set image unavailable' })).toBeInTheDocument()
    fireEvent.error(screen.getByRole('img', { name: 'Bee' }))
    expect(screen.getAllByRole('img', { name: 'Set image unavailable' })).toHaveLength(2)
  })

  it('loads missing parts on demand and returns focus when detail closes', async () => {
    const user = userEvent.setup()
    render(<BuildableSets />)
    const button = await screen.findByRole('button', { name: 'View details for Bee 30022-1' })
    await user.click(button)
    expect(await screen.findByText('Missing parts · 1 pieces')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/buildable-sets/30022-1?source=inventory', expect.anything())
    const section = screen.getByText('Missing parts · 1 pieces').closest('details')!
    const row = within(section).getByRole('row', { name: /43337/ })
    expect(within(row).getByText('ID 40')).toBeInTheDocument()
    expect(within(row).getByText('2')).toBeInTheDocument()
    expect(within(row).getAllByText('1')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Close details' }))
    expect(button).toHaveFocus()
  })

  it('shows an empty missing list for a complete set', async () => {
    const user = userEvent.setup()
    render(<BuildableSets />)
    await user.click(await screen.findByRole('button', { name: 'View details for Lighthouse 30023-1' }))
    expect(await screen.findByText('Missing parts · 0 pieces')).toBeInTheDocument()
    expect(screen.getByText('Available parts · 25 pieces')).toBeInTheDocument()
    expect(screen.getByText('A1: take 25 of 30')).toBeInTheDocument()
  })

  it('explains that an older backend must be updated when parts are absent', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/catalog/colors') return Promise.resolve(json({ colors: [], lastUpdatedAt: null }))
      if (url.startsWith('/api/buildable-sets/30023-1?')) return Promise.resolve(json({ set: lighthouse, missingParts: [] }))
      return Promise.resolve(json({ items: [lighthouse], total: 1, offset: 0, limit: 25 }))
    })
    const user = userEvent.setup()
    render(<BuildableSets />)
    await user.click(await screen.findByRole('button', { name: 'View details for Lighthouse 30023-1' }))
    expect(await screen.findByText(/Start the updated backend/)).toBeInTheDocument()
  })

  it('shows a fully absent part only in the missing section', async () => {
    const absent = { partNumber: 'missing-part', colorId: 40, requiredQuantity: 1, ownedQuantity: 0, missingQuantity: 1, imageUrl: null, locations: [] }
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/catalog/colors') return Promise.resolve(json({ colors: [], lastUpdatedAt: null }))
      if (url.startsWith('/api/buildable-sets/30022-1?')) return Promise.resolve(json({ set: bee, missingParts: [absent], parts: [absent] }))
      return Promise.resolve(json({ items: [bee], total: 1, offset: 0, limit: 25 }))
    })
    const user = userEvent.setup()
    render(<BuildableSets />)
    await user.click(await screen.findByRole('button', { name: 'View details for Bee 30022-1' }))
    const row = await screen.findByRole('row', { name: /missing-part/ })
    expect(row.closest('details')?.querySelector('summary')).toHaveTextContent('Missing parts · 1 pieces')
  })

  it('paginates on the server and resets the offset and detail for committed filters', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/catalog/colors') return Promise.resolve(json({ colors: [], lastUpdatedAt: null }))
      const offset = Number(new URL(url, 'http://localhost').searchParams.get('offset'))
      return Promise.resolve(json({ items: [bee], total: 30, offset, limit: 25 }))
    })
    const user = userEvent.setup()
    render(<BuildableSets />)
    await screen.findByText('Bee')
    await user.click(screen.getByRole('button', { name: 'Next →' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/buildable-sets?source=inventory&minCoverage=80&offset=25&limit=25', expect.anything()))
    await user.click(screen.getByRole('button', { name: '100% only' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/buildable-sets?source=inventory&minCoverage=100&offset=0&limit=25', expect.anything()))
    await user.click(screen.getByRole('radio', { name: 'Demo inventory' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/buildable-sets?source=demo&minCoverage=100&offset=0&limit=25', expect.anything()))
  })

  it('ignores stale responses when the source changes', async () => {
    let resolveOld: (result: Response) => void = () => {}
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/catalog/colors') return Promise.resolve(json({ colors: [], lastUpdatedAt: null }))
      if (url.includes('source=inventory')) return new Promise((resolve) => { resolveOld = resolve })
      return Promise.resolve(json({ items: [bee], total: 1, offset: 0, limit: 25 }))
    })
    const user = userEvent.setup()
    render(<BuildableSets />)
    await user.click(screen.getByRole('radio', { name: 'Demo inventory' }))
    expect(await screen.findByText('Bee')).toBeInTheDocument()
    await act(async () => resolveOld(json({ items: [lighthouse], total: 1, offset: 0, limit: 25 })))
    expect(screen.queryByText('Lighthouse')).not.toBeInTheDocument()
  })

  it('closes detail and ignores a late detail response when the threshold changes', async () => {
    let resolveDetail: (result: Response) => void = () => {}
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('/api/buildable-sets/30022-1?')) return new Promise((resolve) => { resolveDetail = resolve })
      if (url === '/api/catalog/colors') return Promise.resolve(json({ colors: [], lastUpdatedAt: null }))
      return Promise.resolve(json({ items: [lighthouse, bee], total: 2, offset: 0, limit: 25 }))
    })
    const user = userEvent.setup()
    render(<BuildableSets />)
    await user.click(await screen.findByRole('button', { name: 'View details for Bee 30022-1' }))
    await user.click(screen.getByRole('button', { name: '100% only' }))
    await act(async () => resolveDetail(json({ set: bee, missingParts: [deficit], parts: beeParts })))
    expect(screen.queryByText('43337')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close details' })).not.toBeInTheDocument()
  })

  it('distinguishes empty stock and catalog errors and retries the active source', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/catalog/colors') return Promise.reject(new Error('offline'))
      return Promise.resolve(json({ title: 'Catalog missing', code: 'catalog_not_ready' }, 503))
    })
    const user = userEvent.setup()
    render(<BuildableSets />)
    expect(await screen.findByText(/import all_downloads.zip/)).toBeInTheDocument()
    fetchMock.mockImplementation((input: RequestInfo | URL) => String(input) === '/api/catalog/colors'
      ? Promise.reject(new Error('offline'))
      : Promise.resolve(json({ items: [], total: 0, offset: 0, limit: 25 })))
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('No sets found')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try Demo inventory' })).toBeInTheDocument()
  })

  it('offers the inventory source when demo stock is unavailable', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/catalog/colors') return Promise.resolve(json({ colors: [], lastUpdatedAt: null }))
      if (url.includes('source=demo')) return Promise.resolve(json({ title: 'Demo unavailable', code: 'demo_unavailable' }, 503))
      return Promise.resolve(json({ items: [], total: 0, offset: 0, limit: 25 }))
    })
    const user = userEvent.setup()
    render(<BuildableSets />)
    await user.click(screen.getByRole('radio', { name: 'Demo inventory' }))
    await user.click(await screen.findByRole('button', { name: 'Use My inventory' }))
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith('/api/buildable-sets?source=inventory&minCoverage=80&offset=0&limit=25', expect.anything()))
  })
})
