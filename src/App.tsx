import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createPart, deletePart, listParts, updatePart } from './inventoryApi'
import type { InventoryPart } from './inventoryApi'
import { searchInventory } from './inventorySearch'
import { ColorPicker } from './ColorPicker'
import { InventoryColor } from './InventoryColor'
import { PartThumbnail } from './PartThumbnail'
import { CameraPanel } from './CameraPanel'
import { PhotoRecognitionPanel } from './PhotoRecognitionPanel'
import { BuildableSets } from './BuildableSets'
import { loadColorCatalog, refreshColorCatalog } from './colorCatalogApi'
import type { ColorCatalog } from './colorCatalogApi'
import './App.css'

const pageSize = 50
const maxInt = 2147483647

function InventoryApp() {
  const [parts, setParts] = useState<InventoryPart[]>([])
  const [offset, setOffset] = useState(0)
  const [query, setQuery] = useState('')
  const [reload, setReload] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState<InventoryPart | null>(null)
  const [partNumber, setPartNumber] = useState('')
  const [colorId, setColorId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [location, setLocation] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [catalog, setCatalog] = useState<ColorCatalog | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogRefreshing, setCatalogRefreshing] = useState(false)
  const [catalogError, setCatalogError] = useState('')
  const [catalogReload, setCatalogReload] = useState(0)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    listParts(controller.signal).then((items) => {
      setParts(items)
      setLoadError('')
      setLoading(false)
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setLoadError(error instanceof Error ? error.message : 'Could not load inventory.')
      setLoading(false)
    })
    return () => controller.abort()
  }, [reload])

  useEffect(() => {
    const controller = new AbortController()
    loadColorCatalog(controller.signal).then((result) => {
      setCatalog(result)
      setCatalogError('')
      setCatalogLoading(false)
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setCatalogError(error instanceof Error ? error.message : 'Could not load the color catalog.')
      setCatalogLoading(false)
    })
    return () => controller.abort()
  }, [catalogReload])

  async function refreshCatalog() {
    setCatalogRefreshing(true)
    setCatalogError('')
    try {
      await refreshColorCatalog()
      const result = await loadColorCatalog()
      setCatalog(result)
    } catch (error: unknown) {
      setCatalogError(error instanceof Error ? error.message : 'Could not refresh the color catalog.')
    } finally {
      setCatalogRefreshing(false)
    }
  }

  const colors = catalog?.colors ?? []
  const colorsById = new Map(colors.map((color) => [color.id, color]))
  const matches = searchInventory(parts, query)
  const visibleParts = matches.slice(offset, offset + pageSize)

  function refresh() {
    setOffset(0)
    setLoading(true)
    setLoadError('')
    setReload((value) => value + 1)
  }

  function changePage(nextOffset: number) {
    setOffset(nextOffset)
  }

  function resetForm() {
    setEditing(null)
    setPartNumber('')
    setColorId('')
    setQuantity('')
    setLocation('')
    setSaveError('')
  }

  function edit(part: InventoryPart) {
    setEditing(part)
    setPartNumber(part.partNumber)
    setColorId(String(part.colorId))
    setQuantity(String(part.quantity))
    setLocation(part.location ?? '')
    setSaveError('')
    setMessage('')
    document.getElementById('quantity')?.focus()
  }

  async function remove(part: InventoryPart) {
    const colorName = colorsById.get(part.colorId)?.name ?? `color ID ${part.colorId}`
    if (!window.confirm(`Delete entry #${part.id}: part ${part.partNumber}, ${colorName}, ${part.quantity} pcs? This cannot be undone.`)) return
    setDeletingId(part.id)
    setDeleteError('')
    setMessage('')
    try {
      await deletePart(part.id)
      setParts((current) => current.filter((item) => item.id !== part.id))
      if (editing?.id === part.id) resetForm()
      if (visibleParts.length === 1 && offset > 0) setOffset(Math.max(0, offset - pageSize))
      setMessage('Inventory entry deleted.')
    } catch (error: unknown) {
      setDeleteError(error instanceof Error ? error.message : 'Could not delete the entry.')
    } finally {
      setDeletingId(null)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const count = Number(quantity)
    const color = Number(colorId)
    if (!partNumber.trim() || colorId.trim() === '' || quantity.trim() === '' ||
        !Number.isInteger(color) || color < 0 || color > maxInt ||
        !Number.isInteger(count) || count < 0 || count > maxInt) {
      setSaveError('Enter a part number and valid non-negative whole numbers for color ID and quantity.')
      return
    }
    if (!editing && !colorsById.has(color)) {
      setSaveError('Select a color from the current catalog.')
      return
    }
    setSaving(true)
    setSaveError('')
    setMessage('')
    try {
      if (editing) {
        const updated = await updatePart(editing.id, { quantity: count, location: location.trim() })
        setParts((current) => current.map((part) => part.id === updated.id ? updated : part))
        setOffset(0)
        setMessage('Inventory entry updated.')
      } else {
        const created = await createPart({ partNumber: partNumber.trim(), colorId: color, quantity: count, location: location.trim() || null })
        setParts((current) => [...current, created])
        setMessage('Inventory entry added.')
      }
      resetForm()
    } catch (error: unknown) {
      setSaveError(error instanceof Error ? error.message : 'Could not save the entry.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span><span>BRICK<span className="brand-light"> / </span>KEEPER</span></div>
        <span className="topbar-label">YOUR LEGO INVENTORY</span>
      </header>
      <main>
        <div className="page-heading">
          <div><p className="eyebrow"><span /> YOUR COLLECTION</p><h1>Every brick has<br /><em>its place.</em></h1><p className="intro">A little more order, one brick at a time. Keep track of your parts and where to find them.</p></div>
          <div className="heading-detail" aria-hidden="true"><span>01 / INVENTORY</span><div className="brick-art"><i /><i /><i /><i /></div></div>
        </div>

        {!cameraOpen && <button className="secondary-button camera-open" type="button" disabled={loading || saving || deletingId !== null} onClick={() => setCameraOpen(true)}>Camera entry</button>}
        {!photoOpen && <button className="secondary-button photo-open" type="button" onClick={() => setPhotoOpen(true)}>Analyze photo</button>}
        {cameraOpen && <CameraPanel parts={parts} colors={colors} onClose={() => setCameraOpen(false)} onSaved={(saved) => { setParts((current) => current.some((part) => part.id === saved.id) ? current.map((part) => part.id === saved.id ? saved : part) : [...current, saved]); setMessage('Inventory entry updated from camera.'); setOffset(0) }} />}
        {photoOpen && <PhotoRecognitionPanel onClose={() => setPhotoOpen(false)} />}
        <div className="workspace">
          <section className="inventory" aria-labelledby="inventory-title">
            <div className="section-heading"><div><p className="eyebrow">THE COLLECTION</p><h2 id="inventory-title">Inventory <span className="heading-dot">.</span></h2></div><button className="text-button" type="button" onClick={refresh} disabled={loading || saving || deletingId !== null}>↻ <span>Refresh</span></button></div>
            <div className="search-field">
              <label htmlFor="inventory-search">Search inventory</label>
              <input id="inventory-search" type="search" placeholder="Part number, color ID or location" value={query} disabled={deletingId !== null} onChange={(event) => { setQuery(event.target.value); setOffset(0) }} />
            </div>
            <div className="list-meta"><span>YOUR PARTS</span><span>PAGE {Math.floor(offset / pageSize) + 1}</span></div>
            {message && <p className="notice success" role="status">{message}</p>}
            {deleteError && <p className="notice error" role="alert">{deleteError}</p>}
            {loading ? <div className="empty-state" role="status">Loading your inventory…</div> : loadError ? <div className="empty-state" role="alert"><p>{loadError}</p><button className="secondary-button" type="button" onClick={refresh}>Try again</button></div> : matches.length === 0 ? <div className="empty-state"><span className="empty-icon" aria-hidden="true">✳</span><h3>{query.trim() ? 'No matching parts' : 'Your collection starts here'}</h3><p>{query.trim() ? 'Try another part number, color ID or location.' : 'Add your first part using the form to start building your inventory.'}</p></div> :
              <div className="table-wrap"><table><thead><tr><th>PART NUMBER</th><th>COLOR</th><th>QUANTITY</th><th>LOCATION</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{visibleParts.map((part) => <tr key={part.id}><td><div className="part-cell"><PartThumbnail imageUrl={part.imageUrl} partNumber={part.partNumber} /><span><strong>{part.partNumber}</strong><small>Entry #{part.id}</small></span></div></td><td><InventoryColor id={part.colorId} colorsById={colorsById} /></td><td><span className={part.quantity === 0 ? 'quantity-pill out-of-stock' : 'quantity-pill'}>{part.quantity} <small>pcs{part.quantity === 0 && ' · Out of stock'}</small></span></td><td>{part.location || <span className="muted">—</span>}</td><td><div className="row-actions"><button className="edit-button" type="button" disabled={saving || deletingId !== null} onClick={() => edit(part)} aria-label={`Edit ${part.partNumber}, entry ${part.id}`}>Edit <span aria-hidden="true">↗</span></button><button className="delete-button" type="button" disabled={saving || deletingId !== null} onClick={() => remove(part)} aria-label={deletingId === part.id ? `Deleting ${part.partNumber}, entry ${part.id}` : `Delete ${part.partNumber}, entry ${part.id}`} title={deletingId === part.id ? 'Deleting…' : 'Delete entry'}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></svg></button></div></td></tr>)}</tbody></table></div>}
            <div className="pagination"><span aria-live="polite">{!loading && !loadError ? `Showing ${visibleParts.length ? `${offset + 1}–${offset + visibleParts.length}` : '0'} of ${matches.length} entries` : ''}</span><div><button type="button" onClick={() => changePage(Math.max(0, offset - pageSize))} disabled={offset === 0 || loading || !!loadError || deletingId !== null}>← Previous</button><button type="button" onClick={() => changePage(offset + pageSize)} disabled={offset + pageSize >= matches.length || loading || !!loadError || deletingId !== null}>Next →</button></div></div>
          </section>

          <aside className="form-card" aria-labelledby="form-title">
            <div className="form-top"><span className="form-icon" aria-hidden="true">{editing ? '✎' : '+'}</span><span>INVENTORY / {editing ? 'EDIT' : 'NEW ENTRY'}</span></div>
            <h2 id="form-title">{editing ? 'Edit entry' : 'Add a part'}</h2>
            <p className="form-description">{editing ? 'Update the total quantity or storage location for this entry.' : 'Found a few more pieces? Give them a home in your inventory.'}</p>
            <form onSubmit={submit}>
              <label htmlFor="partNumber">Part number <span>REQUIRED</span></label>
              <input id="partNumber" placeholder="e.g. 3001" value={partNumber} onChange={(e) => setPartNumber(e.target.value)} maxLength={100} required disabled={!!editing || saving} />
              <div className="catalog-status">
                <p>{catalogLoading ? 'Loading color catalog…' : !catalog ? 'Color catalog is unavailable.' : catalog.lastUpdatedAt ? `Color catalog updated ${new Date(catalog.lastUpdatedAt).toLocaleString()}` : 'Color catalog has not been initialized.'}</p>
                <button className="secondary-button" type="button" onClick={refreshCatalog} disabled={catalogLoading || catalogRefreshing || saving}>{catalogRefreshing ? 'Refreshing…' : 'Refresh catalog'}</button>
                {catalogError && <p className="notice error" role="alert">{catalogError}{!catalog && <button className="text-button" type="button" onClick={() => { setCatalogLoading(true); setCatalogReload((value) => value + 1) }}> Retry loading</button>}</p>}
              </div>
              <ColorPicker value={colorId} onChange={setColorId} colors={colors} disabled={!!editing || saving || catalogLoading || catalogRefreshing || !catalog?.lastUpdatedAt || colors.length === 0} />
              <label htmlFor="quantity">Total quantity <span>REQUIRED</span></label>
              <input id="quantity" type="number" min="0" max={maxInt} step="1" placeholder="e.g. 17" value={quantity} onChange={(e) => setQuantity(e.target.value)} required disabled={saving} />
              {editing && <p className="field-hint">This sets the total; it does not add to it.</p>}
              <label htmlFor="location">Location <span>OPTIONAL</span></label>
              <input id="location" placeholder="e.g. A3" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={100} disabled={saving} />
              {saveError && <p className="notice error" role="alert">{saveError}</p>}
              <button className="primary-button" disabled={saving || deletingId !== null || loading || !!loadError || (!editing && (catalogLoading || catalogRefreshing || !catalog?.lastUpdatedAt || colors.length === 0))} type="submit">{saving ? 'Saving…' : editing ? 'Save changes' : 'Add to inventory'} <span aria-hidden="true">→</span></button>
              {editing && <button className="cancel-button" type="button" onClick={resetForm} disabled={saving}>Cancel editing</button>}
            </form>
            <p className="form-footer"><span>✳</span> Small pieces. Big possibilities.</p>
          </aside>
        </div>
      </main>
      <footer><span>BRICKKEEPER <span className="footer-dot">●</span> YOUR COLLECTION, ORGANIZED</span><span>MADE FOR THE LOVE OF BUILDING</span></footer>
    </div>
  )
}

function App() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  const buildable = hash === '#/buildable-sets'
  return <>
    <nav className="main-nav" aria-label="Main navigation">
      <a href="#/" aria-current={!buildable ? 'page' : undefined}>Inventory</a>
      <a href="#/buildable-sets" aria-current={buildable ? 'page' : undefined}>Buildable sets</a>
    </nav>
    {buildable ? <BuildableSets /> : <InventoryApp />}
  </>
}

export default App
