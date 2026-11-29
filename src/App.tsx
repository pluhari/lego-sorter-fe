import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createPart, listParts, updatePart } from './inventoryApi'
import type { InventoryPart } from './inventoryApi'
import './App.css'

const pageSize = 50
const maxInt = 2147483647

function App() {
  const [parts, setParts] = useState<InventoryPart[]>([])
  const [offset, setOffset] = useState(0)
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
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    listParts(offset, controller.signal).then((items) => {
      setParts(items)
      setLoadError('')
      setLoading(false)
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setLoadError(error instanceof Error ? error.message : 'Could not load inventory.')
      setLoading(false)
    })
    return () => controller.abort()
  }, [offset, reload])

  function refresh() {
    setLoading(true)
    setLoadError('')
    setReload((value) => value + 1)
  }

  function changePage(nextOffset: number) {
    setLoading(true)
    setLoadError('')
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
    setSaving(true)
    setSaveError('')
    setMessage('')
    try {
      if (editing) {
        await updatePart(editing.id, { quantity: count, location: location.trim() })
        setMessage('Inventory entry updated.')
      } else {
        await createPart({ partNumber: partNumber.trim(), colorId: color, quantity: count, location: location.trim() || null })
        setMessage('Inventory entry added.')
      }
      resetForm()
      refresh()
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

        <div className="workspace">
          <section className="inventory" aria-labelledby="inventory-title">
            <div className="section-heading"><div><p className="eyebrow">THE COLLECTION</p><h2 id="inventory-title">Inventory <span className="heading-dot">.</span></h2></div><button className="text-button" type="button" onClick={refresh} disabled={loading}>↻ <span>Refresh</span></button></div>
            <div className="list-meta"><span>YOUR PARTS</span><span>PAGE {Math.floor(offset / pageSize) + 1}</span></div>
            {message && <p className="notice success" role="status">{message}</p>}
            {loading ? <div className="empty-state" role="status">Loading your inventory…</div> : loadError ? <div className="empty-state" role="alert"><p>{loadError}</p><button className="secondary-button" type="button" onClick={refresh}>Try again</button></div> : parts.length === 0 ? <div className="empty-state"><span className="empty-icon" aria-hidden="true">✳</span><h3>{offset === 0 ? 'Your collection starts here' : 'No entries on this page'}</h3><p>{offset === 0 ? 'Add your first part using the form to start building your inventory.' : 'Go back to see earlier entries.'}</p></div> :
              <div className="table-wrap"><table><thead><tr><th>PART NUMBER</th><th>COLOR ID</th><th>QUANTITY</th><th>LOCATION</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{parts.map((part) => <tr key={part.id}><td><strong>{part.partNumber}</strong><small>Entry #{part.id}</small></td><td>{part.colorId}</td><td><span className="quantity-pill">{part.quantity} <small>pcs</small></span></td><td>{part.location || <span className="muted">—</span>}</td><td><button className="edit-button" type="button" onClick={() => edit(part)} aria-label={`Edit ${part.partNumber}, entry ${part.id}`}>Edit <span aria-hidden="true">↗</span></button></td></tr>)}</tbody></table></div>}
            <div className="pagination"><span>Showing {parts.length ? `${offset + 1}–${offset + parts.length}` : '0'} entries</span><div><button type="button" onClick={() => changePage(Math.max(0, offset - pageSize))} disabled={offset === 0 || loading}>← Previous</button><button type="button" onClick={() => changePage(offset + pageSize)} disabled={parts.length < pageSize || loading}>Next →</button></div></div>
          </section>

          <aside className="form-card" aria-labelledby="form-title">
            <div className="form-top"><span className="form-icon" aria-hidden="true">{editing ? '✎' : '+'}</span><span>INVENTORY / {editing ? 'EDIT' : 'NEW ENTRY'}</span></div>
            <h2 id="form-title">{editing ? 'Edit entry' : 'Add a part'}</h2>
            <p className="form-description">{editing ? 'Update the total quantity or storage location for this entry.' : 'Found a few more pieces? Give them a home in your inventory.'}</p>
            <form onSubmit={submit}>
              <label htmlFor="partNumber">Part number <span>REQUIRED</span></label>
              <input id="partNumber" placeholder="e.g. 3001" value={partNumber} onChange={(e) => setPartNumber(e.target.value)} maxLength={100} required disabled={!!editing || saving} />
              <label htmlFor="colorId">Color ID <span>REQUIRED</span></label>
              <input id="colorId" type="number" min="0" max={maxInt} step="1" placeholder="e.g. 4" value={colorId} onChange={(e) => setColorId(e.target.value)} required disabled={!!editing || saving} />
              <p className="field-hint">Enter a Rebrickable color ID.</p>
              <label htmlFor="quantity">Total quantity <span>REQUIRED</span></label>
              <input id="quantity" type="number" min="0" max={maxInt} step="1" placeholder="e.g. 17" value={quantity} onChange={(e) => setQuantity(e.target.value)} required disabled={saving} />
              {editing && <p className="field-hint">This sets the total; it does not add to it.</p>}
              <label htmlFor="location">Location <span>OPTIONAL</span></label>
              <input id="location" placeholder="e.g. A3" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={100} disabled={saving} />
              {saveError && <p className="notice error" role="alert">{saveError}</p>}
              <button className="primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : editing ? 'Save changes' : 'Add to inventory'} <span aria-hidden="true">→</span></button>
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

export default App
