import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraPanel } from './CameraPanel'
import type { InventoryPart } from './inventoryApi'

const colors = [{ id: 4, name: 'Red', rgb: 'C91A09', isTransparent: false }]
const entry: InventoryPart = { id: 1, partNumber: '3001', colorId: 4, quantity: 3, location: 'A1', imageUrl: null }
const candidate = { name: 'Brick 2 x 4', partNumber: '3001', colorId: 4, imageUrl: null }
let fetchMock: ReturnType<typeof vi.fn>
let stop: ReturnType<typeof vi.fn>

beforeEach(() => {
  stop = vi.fn()
  vi.stubGlobal('isSecureContext', true)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] }) } })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, value: 640 })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, value: 480 })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['image'], { type: 'image/jpeg' })))
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }))
  fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [candidate] }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})

async function open(parts = [entry], onSaved = vi.fn()) {
  const user = userEvent.setup()
  const view = render(<CameraPanel parts={parts} colors={colors} onSaved={onSaved} onClose={vi.fn()} />)
  await user.click(screen.getByRole('button', { name: 'Start camera' }))
  await user.click(await screen.findByRole('button', { name: 'Capture' }))
  await screen.findByText('Recognition results')
  return { user, view, onSaved }
}

describe('camera entry', () => {
  it('captures, allows correction and saves the selected existing entry', async () => {
    const onSaved = vi.fn()
    const { user, view } = await open([entry], onSaved)
    const part = screen.getByLabelText('Part number')
    await user.clear(part)
    await user.type(part, '3001')
    const count = screen.getByLabelText('Quantity to add')
    await user.clear(count)
    await user.type(count, '2')
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...entry, quantity: 5 }), { status: 200 }))
    await user.click(screen.getByRole('button', { name: 'Approve and add' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ quantity: 5 })))
    const options = fetchMock.mock.calls[1][1] as RequestInit
    expect(JSON.parse(String(options.body))).toEqual(expect.objectContaining({ entryId: 1, partNumber: '3001', colorId: 4, quantity: 2, location: null }))
    view.unmount()
    expect(stop).toHaveBeenCalled()
  })

  it('uploads both photos together for a second view', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Capture second view' }))
    await user.click(screen.getByRole('button', { name: 'Capture second view' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const form = (fetchMock.mock.calls[1][1] as RequestInit).body as FormData
    expect(form.getAll('images')).toHaveLength(2)
  })

  it('lets the user correct an empty recognition result', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [] }), { status: 200 }))
    await open()
    expect(screen.getByText('No candidates available. Enter the part details below.')).toBeInTheDocument()
    expect(screen.getByLabelText('Part number')).toHaveValue('')
  })

  it('requires a choice when multiple matching locations exist', async () => {
    const { user } = await open([entry, { ...entry, id: 2, location: 'B2' }])
    await user.click(screen.getByRole('button', { name: 'Approve and add' }))
    expect(screen.getByRole('alert')).toHaveTextContent('destination')
    await user.click(screen.getByRole('radio', { name: /Entry #2/ }))
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...entry, id: 2, location: 'B2' }), { status: 200 }))
    await user.click(screen.getByRole('button', { name: 'Approve and add' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)).entryId).toBe(2)
  })

  it('retries an uncertain receipt using the same operation ID and blocks duplicate submissions', async () => {
    const { user } = await open()
    let rejectSave: (reason: Error) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectSave = reject }))
    const form = screen.getByRole('button', { name: 'Approve and add' }).closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    rejectSave(new Error('Network failed'))
    await screen.findByRole('button', { name: 'Retry same operation' })
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(entry), { status: 200 }))
    await user.click(screen.getByRole('button', { name: 'Retry same operation' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    const first = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body))
    const retry = JSON.parse(String((fetchMock.mock.calls[2][1] as RequestInit).body))
    expect(retry).toEqual(first)
  })

  it('aborts recognition on cancellation and ignores its late result', async () => {
    let resolveRecognition: (response: Response) => void = () => {}
    fetchMock.mockImplementation(() => new Promise((resolve) => { resolveRecognition = resolve }))
    const user = userEvent.setup()
    render(<CameraPanel parts={[entry]} colors={colors} onSaved={vi.fn()} onClose={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Start camera' }))
    await user.click(screen.getByRole('button', { name: 'Capture' }))
    const signal = (fetchMock.mock.calls[0][1] as RequestInit).signal!
    await user.click(screen.getByRole('button', { name: 'Cancel and start a new part' }))
    expect(signal.aborted).toBe(true)
    resolveRecognition(new Response(JSON.stringify({ candidates: [candidate] }), { status: 200 }))
    await waitFor(() => expect(screen.queryByText('Recognition results')).not.toBeInTheDocument())
    expect(within(screen.getByRole('region', { name: 'Camera entry' })).getByRole('button', { name: 'Capture' })).toBeInTheDocument()
  })
})
