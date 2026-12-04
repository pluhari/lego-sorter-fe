import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { InventoryPart } from './inventoryApi'

const red = { id: 4, name: 'Red', rgb: 'C91A09', isTransparent: false }
const blue = { id: 1, name: 'Blue', rgb: '0055BF', isTransparent: false }
const first: InventoryPart = { id: 1, partNumber: '3001', colorId: 4, quantity: 10, location: 'A1', imageUrl: null }
const second: InventoryPart = { id: 2, partNumber: '3002', colorId: 1, quantity: 0, location: 'B1', imageUrl: null }

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url === '/api/catalog/colors' && !init?.method) {
      return Promise.resolve(json({ colors: [red, blue], lastUpdatedAt: '2026-11-30T12:00:00Z' }))
    }
    if (url.startsWith('/api/inventory?') && !init?.method) {
      return Promise.resolve(json([first, second]))
    }
    return Promise.reject(new Error(`Unexpected request: ${init?.method ?? 'GET'} ${url}`))
  })
  vi.stubGlobal('fetch', fetchMock)
})

async function openApp() {
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('button', { name: 'Edit 3001, entry 1' })
  await screen.findByRole('radio', { name: /Red · ID 4/ })
  return user
}

describe('inventory', () => {
  it('opens photo analysis while inventory and color catalog are still loading', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}))
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Analyze photo' }))
    expect(screen.getByRole('region', { name: 'Analyze photo' })).toBeInTheDocument()
    expect(screen.getByLabelText('Choose a JPEG')).toBeInTheDocument()
  })

  it('filters entries and shows out-of-stock status', async () => {
    const user = await openApp()
    expect(screen.getByText('pcs · Out of stock')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Search inventory' }), '3002')
    expect(screen.getByText('3002')).toBeInTheDocument()
    expect(screen.queryByText('3001')).not.toBeInTheDocument()
  })

  it('filters colors by name and allows selecting a result', async () => {
    const user = await openApp()
    await user.type(screen.getByRole('searchbox', { name: 'Find a color' }), 'blue')
    expect(screen.queryByRole('radio', { name: /Red · ID 4/ })).not.toBeInTheDocument()
    const option = screen.getByRole('radio', { name: /Blue · ID 1/ })
    await user.click(option)
    expect(option).toBeChecked()
  })

  it('keeps new entries unavailable until the catalog has been initialized', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) =>
      Promise.resolve(String(input) === '/api/catalog/colors'
        ? json({ colors: [], lastUpdatedAt: null })
        : json([first])),
    )
    render(<App />)
    expect(await screen.findByText('Color catalog has not been initialized.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add to inventory/ })).toBeDisabled()
  })

  it('creates an entry and adds the response to the table', async () => {
    const user = await openApp()
    const created = { ...first, id: 3, partNumber: '3010', quantity: 5, location: 'C1' }
    fetchMock.mockImplementationOnce(() => Promise.resolve(json(created, 201)))
    await user.type(screen.getByLabelText(/Part number/), '3010')
    await user.click(screen.getByRole('radio', { name: /Red · ID 4/ }))
    await user.type(screen.getByLabelText(/Total quantity/), '5')
    await user.type(screen.getByLabelText(/Location/), 'C1')
    await user.click(screen.getByRole('button', { name: /Add to inventory/ }))
    expect(await screen.findByRole('button', { name: 'Edit 3010, entry 3' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/inventory', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ partNumber: '3010', colorId: 4, quantity: 5, location: 'C1' }),
    }))
  })

  it('reports a failed creation without adding an entry', async () => {
    const user = await openApp()
    fetchMock.mockImplementationOnce(() => Promise.resolve(json({ title: 'Create failed.' }, 500)))
    await user.type(screen.getByLabelText(/Part number/), '3010')
    await user.click(screen.getByRole('radio', { name: /Red · ID 4/ }))
    await user.type(screen.getByLabelText(/Total quantity/), '5')
    await user.click(screen.getByRole('button', { name: /Add to inventory/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Create failed.')
    expect(screen.queryByRole('button', { name: /Edit 3010/ })).not.toBeInTheDocument()
  })

  it('updates the displayed quantity after a successful edit', async () => {
    const user = await openApp()
    fetchMock.mockImplementationOnce(() => Promise.resolve(json({ ...first, quantity: 15 })))
    await user.click(screen.getByRole('button', { name: 'Edit 3001, entry 1' }))
    const quantity = screen.getByLabelText(/Total quantity/)
    await user.clear(quantity)
    await user.type(quantity, '15')
    await user.click(screen.getByRole('button', { name: /Save changes/ }))
    expect(await screen.findByText('Inventory entry updated.')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /3001/ })).getByText('15')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/inventory/1', expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ quantity: 15, location: 'A1' }),
    }))
  })

  it('leaves the entry unchanged when an update fails', async () => {
    const user = await openApp()
    fetchMock.mockImplementationOnce(() => Promise.resolve(json({ title: 'Update failed.' }, 500)))
    await user.click(screen.getByRole('button', { name: 'Edit 3001, entry 1' }))
    await user.click(screen.getByRole('button', { name: /Save changes/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Update failed.')
    expect(within(screen.getByRole('row', { name: /3001/ })).getByText('10')).toBeInTheDocument()
    expect(screen.queryByText('Inventory entry updated.')).not.toBeInTheDocument()
  })

  it('does not send a delete request when confirmation is cancelled', async () => {
    const user = await openApp()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(screen.getByRole('button', { name: 'Delete 3001, entry 1' }))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(screen.getByText('3001')).toBeInTheDocument()
  })

  it('removes only the confirmed entry after a successful delete', async () => {
    const user = await openApp()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(null, { status: 204 })))
    await user.click(screen.getByRole('button', { name: 'Delete 3001, entry 1' }))
    expect(await screen.findByText('Inventory entry deleted.')).toBeInTheDocument()
    expect(screen.queryByText('3001')).not.toBeInTheDocument()
    expect(screen.getByText('3002')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/inventory/1', { method: 'DELETE' })
  })

  it('keeps the entry visible when deletion fails', async () => {
    const user = await openApp()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fetchMock.mockImplementationOnce(() => Promise.resolve(json({ title: 'Delete failed.' }, 500)))
    await user.click(screen.getByRole('button', { name: 'Delete 3001, entry 1' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed.')
    expect(screen.getByText('3001')).toBeInTheDocument()
  })
})
