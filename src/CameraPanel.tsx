import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ColorPicker } from './ColorPicker'
import { PartThumbnail } from './PartThumbnail'
import { AutoCapture } from './autoCapture'
import { ApiError, recognize, submitReceipt } from './cameraApi'
import type { Candidate, Receipt } from './cameraApi'
import type { CatalogColor } from './colorCatalogApi'
import type { InventoryPart } from './inventoryApi'
import './CameraPanel.css'

type Props = {
  parts: InventoryPart[]
  colors: CatalogColor[]
  onSaved: (part: InventoryPart) => void
  onClose: () => void
}
type Stage = 'live' | 'recognizing' | 'review' | 'saving' | 'uncertain'
const maxImageBytes = 4 * 1024 * 1024

export function CameraPanel({ parts, colors, onSaved, onClose }: Props) {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [starting, setStarting] = useState(false)
  const [stage, setStage] = useState<Stage>('live')
  const [photos, setPhotos] = useState<Blob[]>([])
  const [urls, setUrls] = useState<string[]>([])
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [partNumber, setPartNumber] = useState('')
  const [colorId, setColorId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [target, setTarget] = useState('')
  const [location, setLocation] = useState('')
  const [error, setError] = useState('')
  const [auto, setAuto] = useState(false)
  const [calibrated, setCalibrated] = useState(false)
  const [secondView, setSecondView] = useState(false)
  const [pendingReceipt, setPendingReceipt] = useState<Receipt | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const alive = useRef(true)
  const recognition = useRef<AbortController | null>(null)
  const captureBusy = useRef(false)
  const saveBusy = useRef(false)
  const detector = useRef<AutoCapture | null>(null)
  const photosRef = useRef<Blob[]>([])
  const urlsRef = useRef<string[]>([])
  const generation = useRef(0)
  const matches = parts.filter((part) => part.partNumber.toLowerCase() === partNumber.trim().toLowerCase() && String(part.colorId) === colorId)
  const chosenTarget = target || (matches.length === 1 ? String(matches[0].id) : '')

  function releaseResources() {
    generation.current++
    recognition.current?.abort()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    urlsRef.current = []
  }

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      releaseResources()
    }
  }, [])
  useEffect(() => {
    if (video.current) video.current.srcObject = stream
  }, [stream])

  async function startCamera() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera access requires a secure connection (localhost or HTTPS) and a supported browser.')
      return
    }
    setStarting(true)
    setError('')
    try {
      const acquired = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      if (!alive.current) { acquired.getTracks().forEach((track) => track.stop()); return }
      streamRef.current = acquired
      setStream(acquired)
    } catch (reason: unknown) {
      const name = reason instanceof DOMException ? reason.name : ''
      setError(name === 'NotAllowedError' ? 'Camera permission was denied. Allow access in your browser or use manual entry.' : 'Could not open a camera. Check that it is connected and available, or use manual entry.')
    } finally { if (alive.current) setStarting(false) }
  }

  function frame(): Uint8ClampedArray | null {
    const source = video.current
    if (!source || !source.videoWidth || !source.videoHeight) return null
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 48
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    context.drawImage(source, 0, 0, 64, 48)
    return context.getImageData(0, 0, 64, 48).data
  }

  function calibrate() {
    const background = frame()
    if (!background) { setError('Wait for the camera image before calibrating.'); return }
    detector.current = new AutoCapture(background)
    setCalibrated(true)
    setAuto(true)
    setError('')
  }

  function reset() {
    generation.current++
    recognition.current?.abort()
    captureBusy.current = false
    photosRef.current = []
    setPhotos([])
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    urlsRef.current = []
    setUrls([])
    setCandidates([])
    setPartNumber('')
    setColorId('')
    setQuantity('1')
    setTarget('')
    setLocation('')
    setSecondView(false)
    setPendingReceipt(null)
    setError('')
    setStage('live')
  }

  async function capture() {
    const source = video.current
    if (captureBusy.current || !source || !source.videoWidth || !source.videoHeight || stage !== 'live') return
    captureBusy.current = true
    const currentGeneration = generation.current
    try {
      const canvas = document.createElement('canvas')
      canvas.width = source.videoWidth
      canvas.height = source.videoHeight
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not capture the camera image.')
      context.drawImage(source, 0, 0)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
      if (!alive.current || currentGeneration !== generation.current) return
      if (!blob || blob.type !== 'image/jpeg') throw new Error('Could not create a JPEG image.')
      if (blob.size > maxImageBytes) throw new Error('The image exceeds 4 MiB. Reduce the camera resolution and try again.')
      const next = secondView ? [photosRef.current[0], blob] : [blob]
      photosRef.current = next
      setPhotos(next)
      const newUrls = next.map((photo) => URL.createObjectURL(photo))
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url))
      urlsRef.current = newUrls
      setUrls(newUrls)
      setSecondView(false)
      setStage('recognizing')
      setError('')
      recognition.current?.abort()
      const controller = new AbortController()
      recognition.current = controller
      try {
        const result = await recognize(next, controller.signal)
        if (!alive.current || controller.signal.aborted || currentGeneration !== generation.current) return
        setCandidates(result)
        setPartNumber(result[0]?.partNumber ?? '')
        setColorId(result[0]?.colorId == null ? '' : String(result[0].colorId))
        setTarget('')
        setStage('review')
      } catch (reason: unknown) {
        if (!alive.current || controller.signal.aborted || currentGeneration !== generation.current) return
        setError(reason instanceof Error ? reason.message : 'Recognition failed.')
        setCandidates([])
        setStage('review')
      }
    } catch (reason: unknown) {
      if (alive.current) setError(reason instanceof Error ? reason.message : 'Could not capture the image.')
    } finally { if (currentGeneration === generation.current) captureBusy.current = false }
  }

  useEffect(() => {
    if (!auto || !stream || stage !== 'live' || secondView) return
    const timer = window.setInterval(() => {
      const sample = frame()
      if (sample && detector.current?.sample(sample, true)) void capture()
    }, 250)
    return () => window.clearInterval(timer)
  })

  async function save(receipt: Receipt) {
    if (saveBusy.current) return
    saveBusy.current = true
    setPendingReceipt(receipt)
    setStage('saving')
    setError('')
    try {
      const saved = await submitReceipt(receipt)
      if (!alive.current) return
      onSaved(saved)
      reset()
    } catch (reason: unknown) {
      if (!alive.current) return
      setError(reason instanceof Error ? reason.message : 'Could not save the receipt.')
      if (!(reason instanceof ApiError) || reason.uncertain) setStage('uncertain')
      else { setPendingReceipt(null); setStage('review') }
    } finally { saveBusy.current = false }
  }

  function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (stage !== 'review' || saveBusy.current) return
    const amount = Number(quantity)
    const color = Number(colorId)
    const part = partNumber.trim()
    if (!part || part.length > 100 || colorId === '' || !colors.some((item) => item.id === color)
      || !Number.isInteger(amount) || amount < 1 || amount > 2147483647 || !chosenTarget) {
      setError('Choose a valid part, catalog color, positive quantity and destination.')
      return
    }
    if (chosenTarget !== 'new' && !matches.some((item) => String(item.id) === chosenTarget)) {
      setError('Select a matching inventory entry.')
      return
    }
    void save({ operationId: crypto.randomUUID(), entryId: chosenTarget === 'new' ? null : Number(chosenTarget), partNumber: part, colorId: color, quantity: amount, location: chosenTarget === 'new' ? location.trim() || null : null })
  }

  function handleKeys(event: React.KeyboardEvent<HTMLElement>) {
    const element = event.target as HTMLElement
    if (element.matches('input, textarea, select, button') || element.isContentEditable) return
    if (event.code === 'Space' && stage === 'live' && stream) { event.preventDefault(); void capture() }
  }

  return (
    <section className="camera-panel" aria-labelledby="camera-title" onKeyDown={handleKeys} tabIndex={0}>
      <div className="camera-heading"><div><p className="eyebrow">INVENTORY / CAMERA</p><h2 id="camera-title">Camera entry</h2></div><button type="button" className="secondary-button" onClick={onClose} disabled={stage === 'saving' || stage === 'uncertain'}>Close</button></div>
      <p className="camera-help">Photograph one part, check the result, then add it to your inventory.</p>
      {!stream && <button type="button" className="secondary-button" onClick={startCamera} disabled={starting}>{starting ? 'Opening camera…' : 'Start camera'}</button>}
      {stream && <div className="camera-view"><video ref={video} autoPlay playsInline muted aria-label="Live camera view" /><span className="camera-frame" aria-hidden="true" /></div>}
      {stream && stage === 'live' && <div className="camera-actions">
        <button type="button" className="secondary-button" onClick={() => void capture()}>Capture{secondView ? ' second view' : ''}</button>
        <span>Shortcut: focus this panel and press Space</span>
        {!secondView && <><button type="button" className="secondary-button" onClick={calibrate}>Calibrate empty mat</button><label><input type="checkbox" checked={auto} disabled={!calibrated} onChange={(event) => setAuto(event.target.checked)} /> Automatic capture</label></>}
      </div>}
      {auto && stage === 'live' && !secondView && <p className="field-hint">Place a part on the calibrated mat and hold it still. Remove it before the next capture.</p>}
      {urls.length > 0 && <div className="captured-photos">{urls.map((url, index) => <img key={url} src={url} alt={`Captured view ${index + 1}`} />)}</div>}
      {stage === 'recognizing' && <><p role="status">Recognizing…</p><button type="button" className="secondary-button" onClick={reset}>Cancel and start a new part</button></>}
      {error && <p className="notice error" role="alert">{error}</p>}
      {(stage === 'review' || stage === 'saving' || stage === 'uncertain') && <>
        <h3>Recognition results</h3>
        {candidates.length === 0 ? <p>No candidates available. Enter the part details below.</p> : <div className="candidate-list">{candidates.map((candidate, index) => <div key={index} className="candidate"><PartThumbnail imageUrl={candidate.imageUrl} partNumber={candidate.partNumber ?? candidate.name} /><button type="button" disabled={stage !== 'review'} onClick={() => { setPartNumber(candidate.partNumber ?? ''); setColorId(candidate.colorId == null ? '' : String(candidate.colorId)); setTarget('') }}>{candidate.name}<small>{candidate.partNumber ?? 'Unknown part'} · {candidate.colorId == null ? 'Unknown color' : `Color ID ${candidate.colorId}`}</small></button></div>)}</div>}
        <form className="camera-form" onSubmit={approve}>
          <label htmlFor="camera-part">Part number</label><input id="camera-part" value={partNumber} maxLength={100} disabled={stage !== 'review'} onChange={(event) => { setPartNumber(event.target.value); setTarget('') }} required />
          <ColorPicker idPrefix="camera-color" colors={colors} value={colorId} disabled={stage !== 'review'} onChange={(value) => { setColorId(value); setTarget('') }} />
          <fieldset disabled={stage !== 'review'}><legend>Destination</legend>
            {matches.map((item) => <label key={item.id}><input type="radio" name="camera-target" checked={chosenTarget === String(item.id)} onChange={() => setTarget(String(item.id))} /> Entry #{item.id} · {item.quantity} pcs · {item.location || 'No location'}</label>)}
            <label><input type="radio" name="camera-target" checked={chosenTarget === 'new'} onChange={() => setTarget('new')} /> New entry</label>
          </fieldset>
          {chosenTarget === 'new' && <><label htmlFor="camera-location">Location (optional)</label><input id="camera-location" value={location} maxLength={100} disabled={stage !== 'review'} onChange={(event) => setLocation(event.target.value)} /></>}
          <label htmlFor="camera-quantity">Quantity to add</label><input id="camera-quantity" type="number" min="1" max="2147483647" step="1" value={quantity} disabled={stage !== 'review'} onChange={(event) => setQuantity(event.target.value)} required />
          <button type="submit" className="primary-button" disabled={stage !== 'review'}>{stage === 'saving' ? 'Saving…' : 'Approve and add'}</button>
        </form>
        {stage === 'uncertain' && pendingReceipt && <div><p>The save result is uncertain. Retry this same operation before starting another.</p><button type="button" className="secondary-button" onClick={() => void save(pendingReceipt)}>Retry same operation</button></div>}
        {stage === 'review' && <div className="camera-actions"><button type="button" className="secondary-button" onClick={() => { setSecondView(true); setStage('live'); setError('') }} disabled={photos.length !== 1 || !stream}>Capture second view</button><button type="button" className="secondary-button" onClick={reset}>New part</button><span>Shortcut: Enter submits the form</span></div>}
      </>}
    </section>
  )
}
