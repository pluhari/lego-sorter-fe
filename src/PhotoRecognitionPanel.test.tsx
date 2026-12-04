import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PhotoRecognitionPanel } from './PhotoRecognitionPanel'

const jpeg = new File(['jpeg data'], 'normal.jpg', { type: 'image/jpeg' })
const macro = new File(['macro data'], 'macro.jpg', { type: 'image/jpeg' })
const results = [
  { name: 'First match', partNumber: null, colorId: null, imageUrl: null },
  { name: 'Second match', partNumber: '3001', colorId: 4, imageUrl: 'https://example.com/part.jpg' },
]
let fetchMock: ReturnType<typeof vi.fn>
let createUrl: ReturnType<typeof vi.fn>
let revokeUrl: ReturnType<typeof vi.fn>

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => {
  createUrl = vi.fn().mockReturnValueOnce('blob:first').mockReturnValue('blob:second')
  revokeUrl = vi.fn()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl }))
  fetchMock = vi.fn().mockResolvedValue(response({ candidates: results }))
  vi.stubGlobal('fetch', fetchMock)
})

describe('photo recognition', () => {
  it('uploads the original selected JPEG and displays ranked nullable results without inventory writes', async () => {
    const user = userEvent.setup()
    render(<PhotoRecognitionPanel onClose={vi.fn()} />)
    await user.upload(screen.getByLabelText('Choose a JPEG'), jpeg)
    const list = await screen.findByRole('list')
    const items = within(list).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('First match')
    expect(items[0]).toHaveTextContent('Part number unavailable')
    expect(items[1]).toHaveTextContent('Second match')
    expect(items[1]).toHaveTextContent('Part 3001 · Color ID 4')
    expect(screen.getByAltText('Selected photo: normal.jpg')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/recognitions')
    expect(options.method).toBe('POST')
    const uploaded = (options.body as FormData).getAll('images')
    expect(uploaded).toHaveLength(1)
    expect(uploaded[0]).toEqual(expect.objectContaining({ size: jpeg.size, type: 'image/jpeg' }))
  })

  it('accepts a dropped JPEG and shows an empty result', async () => {
    fetchMock.mockResolvedValue(response({ candidates: [] }))
    render(<PhotoRecognitionPanel onClose={vi.fn()} />)
    fireEvent.drop(screen.getByText(/Choose or drop one JPEG/).parentElement!, { dataTransfer: { files: [macro] } })
    expect(await screen.findByText('No matches found')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText('macro.jpg')).toBeInTheDocument()
  })

  it('rejects multiple, empty, unsupported and oversized files', () => {
    render(<PhotoRecognitionPanel onClose={vi.fn()} />)
    const drop = screen.getByText(/Choose or drop one JPEG/).parentElement!
    fireEvent.drop(drop, { dataTransfer: { files: [jpeg, macro] } })
    expect(screen.getByRole('alert')).toHaveTextContent('exactly one')
    fireEvent.drop(drop, { dataTransfer: { files: [new File(['x'], 'image.png', { type: 'image/png' })] } })
    expect(screen.getByRole('alert')).toHaveTextContent('nonempty JPEG')
    fireEvent.drop(drop, { dataTransfer: { files: [new File([], 'empty.jpg', { type: 'image/jpeg' })] } })
    expect(screen.getByRole('alert')).toHaveTextContent('nonempty JPEG')
    fireEvent.drop(drop, { dataTransfer: { files: [new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' })] } })
    expect(screen.getByRole('alert')).toHaveTextContent('Export a smaller JPEG')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('retries the same selected file after an API error', async () => {
    fetchMock.mockResolvedValueOnce(response({ title: 'Recognition unavailable' }, 503))
    const user = userEvent.setup()
    render(<PhotoRecognitionPanel onClose={vi.fn()} />)
    await user.upload(screen.getByLabelText('Choose a JPEG'), jpeg)
    expect(await screen.findByRole('alert')).toHaveTextContent('Recognition unavailable')
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('First match')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect((fetchMock.mock.calls[1][1] as RequestInit).body).toBeInstanceOf(FormData)
  })

  it('aborts and ignores a late result when a different file is selected', async () => {
    let resolveFirst: (response: Response) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve }))
    const user = userEvent.setup()
    render(<PhotoRecognitionPanel onClose={vi.fn()} />)
    const input = screen.getByLabelText('Choose a JPEG')
    await user.upload(input, jpeg)
    const signal = (fetchMock.mock.calls[0][1] as RequestInit).signal!
    await user.upload(input, macro)
    expect(signal.aborted).toBe(true)
    expect(revokeUrl).toHaveBeenCalledWith('blob:first')
    expect(await screen.findByText('First match')).toBeInTheDocument()
    await act(async () => { resolveFirst(response({ candidates: [{ ...results[0], name: 'Stale match' }] })) })
    expect(screen.queryByText('Stale match')).not.toBeInTheDocument()
    expect(screen.getByText('macro.jpg')).toBeInTheDocument()
  })

  it('aborts and releases the preview when closed during a request', async () => {
    let rejectRequest: (error: Error) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRequest = reject }))
    const user = userEvent.setup()
    const view = render(<PhotoRecognitionPanel onClose={() => view.unmount()} />)
    await user.upload(screen.getByLabelText('Choose a JPEG'), jpeg)
    const signal = (fetchMock.mock.calls[0][1] as RequestInit).signal!
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(signal.aborted).toBe(true)
    expect(revokeUrl).toHaveBeenCalledWith('blob:first')
    await act(async () => { rejectRequest(new Error('late error')) })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('accepts the same file again after a selection', async () => {
    const user = userEvent.setup()
    render(<PhotoRecognitionPanel onClose={vi.fn()} />)
    const input = screen.getByLabelText('Choose a JPEG')
    await user.upload(input, jpeg)
    await screen.findByText('First match')
    await user.upload(input, jpeg)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })
})
