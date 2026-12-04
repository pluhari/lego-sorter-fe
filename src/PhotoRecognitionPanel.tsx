import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { recognize } from './cameraApi'
import type { Candidate } from './cameraApi'
import { PartThumbnail } from './PartThumbnail'
import './PhotoRecognitionPanel.css'

const maxBytes = 4 * 1024 * 1024

export function PhotoRecognitionPanel({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [error, setError] = useState('')
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const request = useRef<AbortController | null>(null)
  const previewRef = useRef('')

  function release() {
    request.current?.abort()
    request.current = null
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = ''
  }

  useEffect(() => () => release(), [])

  async function analyze(selected: File) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setCandidates([])
    setError('')
    setStatus('loading')
    try {
      const results = await recognize([selected], controller.signal)
      if (controller.signal.aborted) return
      setCandidates(results)
      setStatus('success')
    } catch (reason: unknown) {
      if (controller.signal.aborted) return
      setError(reason instanceof Error ? reason.message : 'Recognition failed. Please try again.')
      setStatus('error')
    }
  }

  function selectFiles(files: FileList | File[]) {
    release()
    setFile(null)
    setPreview('')
    setCandidates([])
    setStatus('idle')
    if (files.length !== 1) {
      setError('Choose exactly one JPEG image.')
      return
    }
    const selected = files[0]
    if (selected.type.toLowerCase() !== 'image/jpeg' || selected.size === 0) {
      setError('Choose a nonempty JPEG image.')
      return
    }
    if (selected.size > maxBytes) {
      setError('The image exceeds 4 MiB. Export a smaller JPEG and try again.')
      return
    }
    setError('')
    setFile(selected)
    const url = URL.createObjectURL(selected)
    previewRef.current = url
    setPreview(url)
    void analyze(selected)
  }

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.currentTarget.files?.length) selectFiles(event.currentTarget.files)
    event.currentTarget.value = ''
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    selectFiles(event.dataTransfer.files)
  }

  return (
    <section className="photo-panel" aria-labelledby="photo-title">
      <div className="photo-heading"><h2 id="photo-title">Analyze photo</h2><button className="secondary-button" type="button" onClick={onClose}>Close</button></div>
      <div className="photo-drop" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
        <p id="photo-instructions">Choose or drop one JPEG, up to 4 MiB. Sent to Brickognize for recognition.</p>
        <label htmlFor="photo-file">Choose a JPEG</label>
        <input id="photo-file" type="file" accept="image/jpeg,.jpg,.jpeg" aria-describedby="photo-instructions" onChange={onChange} />
      </div>
      {error && <div className="notice error" role="alert">{error}{status === 'error' && file && <button className="secondary-button photo-retry" type="button" onClick={() => void analyze(file)}>Retry</button>}</div>}
      {file && preview && <div className="photo-results">
        <figure><img src={preview} alt={`Selected photo: ${file.name}`} /><figcaption>{file.name}</figcaption></figure>
        <div><h3>Recognition results</h3>
          {status === 'loading' && <p role="status">Analyzing photo…</p>}
          {status === 'success' && (candidates.length === 0 ? <p>No matches found</p> : <ol className="photo-candidates">{candidates.map((candidate, index) => <li key={index}><PartThumbnail imageUrl={candidate.imageUrl} partNumber={candidate.partNumber ?? candidate.name} /><span><strong>{candidate.name}</strong><small>{candidate.partNumber ? `Part ${candidate.partNumber}` : 'Part number unavailable'}{candidate.colorId === null ? '' : ` · Color ID ${candidate.colorId}`}</small></span></li>)}</ol>)}
        </div>
      </div>}
    </section>
  )
}
