import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { BuildableError, getBuildableSet, listBuildableSets } from './buildableSetsApi'
import type { SetDetail, SetPage, StockSource } from './buildableSetsApi'
import { loadColorCatalog } from './colorCatalogApi'
import type { CatalogColor } from './colorCatalogApi'
import { InventoryColor } from './InventoryColor'
import { PartThumbnail } from './PartThumbnail'
import { pickLocations } from './pickLocations'
import './BuildableSets.css'

const pageSize = 25
type LoadState = 'loading' | 'success' | 'error'

function SetImage({ url, name }: { url: string | null, name: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  return <div className="set-image">{url && url !== failedUrl
    ? <img src={url} alt={name} loading="lazy" onError={() => setFailedUrl(url)} />
    : <span aria-label="Set image unavailable" role="img">◇</span>}</div>
}

export function BuildableSets() {
  const [source, setSource] = useState<StockSource>('inventory')
  const [threshold, setThreshold] = useState(80)
  const [draft, setDraft] = useState('80')
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState<SetPage | null>(null)
  const [state, setState] = useState<LoadState>('loading')
  const [error, setError] = useState<BuildableError | null>(null)
  const [reload, setReload] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [detail, setDetail] = useState<SetDetail | null>(null)
  const [detailState, setDetailState] = useState<LoadState>('loading')
  const [detailError, setDetailError] = useState('')
  const [detailReload, setDetailReload] = useState(0)
  const [colors, setColors] = useState<CatalogColor[]>([])
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  const colorsById = new Map(colors.map((color) => [color.id, color]))

  useEffect(() => {
    const controller = new AbortController()
    listBuildableSets(source, threshold, offset, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setPage(result); setError(null); setState('success')
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return
      setError(reason instanceof BuildableError ? reason : new BuildableError('Could not load sets.'))
      setState('error')
    })
    return () => controller.abort()
  }, [source, threshold, offset, reload])

  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    getBuildableSet(selected, source, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setDetail(result); setDetailError(''); setDetailState('success')
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return
      setDetailError(reason instanceof Error ? reason.message : 'Could not load set details.')
      setDetailState('error')
    })
    return () => controller.abort()
  }, [selected, source, detailReload])

  useEffect(() => {
    const controller = new AbortController()
    loadColorCatalog(controller.signal).then((result) => {
      if (!controller.signal.aborted) setColors(result.colors)
    }).catch(() => { /* The numeric color IDs remain usable. */ })
    return () => controller.abort()
  }, [])

  function changeFilters(nextSource: StockSource, nextThreshold: number) {
    if (source === nextSource && threshold === nextThreshold && offset === 0) return
    setSelected(null); setDetail(null); setPage(null); setError(null); setState('loading')
    setOffset(0); setSource(nextSource); setThreshold(nextThreshold); setDraft(String(nextThreshold))
  }
  function applyThreshold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(draft)
    if (draft.trim() && Number.isInteger(value) && value >= 0 && value <= 100) changeFilters(source, value)
  }
  function changePage(next: number) {
    setSelected(null); setDetail(null); setPage(null); setError(null); setState('loading'); setOffset(next)
  }
  function openDetail(id: string, button: HTMLButtonElement) {
    returnFocus.current = button
    setDetail(null); setDetailError(''); setDetailState('loading'); setSelected(id)
    if (selected === id) setDetailReload((value) => value + 1)
  }
  function closeDetail() {
    setSelected(null); setDetail(null)
    returnFocus.current?.focus()
  }
  function retry() { setError(null); setState('loading'); setReload((value) => value + 1) }

  return <main className="buildable-page">
    <p className="eyebrow">YOUR COLLECTION / DISCOVER</p>
    <h1>Buildable <em>sets.</em></h1>
    <p className="buildable-intro">Explore sets using the pieces you have. Each result is evaluated independently against the same stock.</p>
    <section className="set-filters" aria-label="Set search filters">
      <fieldset><legend>Stock source</legend><label><input type="radio" name="source" checked={source === 'inventory'} onChange={() => changeFilters('inventory', threshold)} /> My inventory</label><label><input type="radio" name="source" checked={source === 'demo'} onChange={() => changeFilters('demo', threshold)} /> Demo inventory</label></fieldset>
      <form onSubmit={applyThreshold}><label htmlFor="coverage">Minimum coverage (%)</label><div><input id="coverage" type="number" min="0" max="100" step="1" value={draft} onChange={(event) => setDraft(event.target.value)} required /><button className="secondary-button" type="submit">Apply</button><button className="secondary-button" type="button" onClick={() => changeFilters(source, 100)}>100% only</button></div></form>
    </section>
    {state === 'loading' && <p className="set-status" role="status">Loading buildable sets…</p>}
    {state === 'error' && <div className="notice error" role="alert"><p>{error?.message}</p>
      {error?.code === 'catalog_not_ready' && <p>Ask the backend operator to import all_downloads.zip using the command in the backend README.</p>}
      {error?.code === 'demo_unavailable' && <button className="secondary-button" type="button" onClick={() => changeFilters('inventory', threshold)}>Use My inventory</button>}
      <button className="secondary-button" type="button" onClick={retry}>Retry</button>
    </div>}
    {state === 'success' && page && <>
      <p className="set-count" role="status">{page.total} matching sets</p>
      {page.items.length === 0 ? <div className="set-empty"><h2>No sets found</h2><p>Try a lower minimum coverage or another stock source.</p>{threshold > 0 && <button className="secondary-button" type="button" onClick={() => changeFilters(source, 0)}>Show all matches</button>}<button className="secondary-button" type="button" onClick={() => changeFilters(source === 'inventory' ? 'demo' : 'inventory', threshold)}>Try {source === 'inventory' ? 'Demo inventory' : 'My inventory'}</button></div>
        : <div className="set-grid">{page.items.map((item) => <article key={item.setNumber} className="set-card">
          <SetImage url={item.imageUrl} name={item.name} />
          <div className="set-card-content"><p className="set-number">{item.setNumber} · {item.year}</p><h2>{item.name}</h2><p className="set-coverage">{(item.missingPieces > 0 ? Math.min(item.coveragePercent, 99.99) : item.coveragePercent).toFixed(2)}%</p>
            <p>{item.missingPieces === 0 ? `Buildable · ${item.buildableCopies} ${item.buildableCopies === 1 ? 'copy' : 'copies'}` : `${item.matchedPieces} of ${item.requiredPieces} pieces · ${item.missingPieces} missing`}</p>
            <p className="set-copy">{item.matchedPieces} / {item.requiredPieces} pieces · {item.buildableCopies} buildable {item.buildableCopies === 1 ? 'copy' : 'copies'}</p>
            <button type="button" className="secondary-button" aria-label={`View details for ${item.name} ${item.setNumber}`} onClick={(event) => openDetail(item.setNumber, event.currentTarget)}>View details</button>
          </div></article>)}</div>}
      <div className="pagination"><span>Showing {page.items.length ? `${offset + 1}–${offset + page.items.length}` : '0'} of {page.total}</span><div><button type="button" disabled={offset === 0} onClick={() => changePage(Math.max(0, offset - pageSize))}>← Previous</button><button type="button" disabled={offset + pageSize >= page.total} onClick={() => changePage(offset + pageSize)}>Next →</button></div></div>
    </>}
    {selected && <section className="set-detail" aria-labelledby="detail-heading">
      <div className="set-detail-heading"><h2 id="detail-heading" tabIndex={-1} ref={(node) => { if (node) node.focus() }}>Set details · {selected}</h2><button className="secondary-button" type="button" onClick={closeDetail}>Close details</button></div>
      {detailState === 'loading' && <p role="status">Loading set details…</p>}
      {detailState === 'error' && <div role="alert"><p>{detailError}</p><button className="secondary-button" type="button" onClick={() => { setDetailState('loading'); setDetailReload((value) => value + 1) }}>Retry details</button></div>}
      {detailState === 'success' && detail && <div key={detail.set.setNumber + source}><h3>{detail.set.name}</h3><p>Parts for 1 copy</p>
        <details open={detail.set.matchedPieces > 0}><summary>Available parts · {detail.parts.reduce((sum, part) => sum + Math.min(part.requiredQuantity, part.ownedQuantity), 0)} pieces</summary>
          <div className="table-wrap"><table><thead><tr><th>PART NUMBER</th><th>COLOR</th><th>REQUIRED</th><th>TO COLLECT</th><th>LOCATIONS</th></tr></thead><tbody>{detail.parts.filter((part) => part.ownedQuantity > 0).map((part) => <tr key={`${part.partNumber}:${part.colorId}`}><td><div className="part-cell"><PartThumbnail imageUrl={part.imageUrl} partNumber={part.partNumber} /><strong>{part.partNumber}</strong></div></td><td><InventoryColor id={part.colorId} colorsById={colorsById} /></td><td>{part.requiredQuantity}</td><td>{Math.min(part.requiredQuantity, part.ownedQuantity)}</td><td>{pickLocations(part.locations, part.requiredQuantity).map((bin) => <div key={bin.location ?? '__unassigned__'}>{bin.location ?? 'No location recorded'}: {bin.take > 0 ? `take ${bin.take} of ${bin.quantity}` : `${bin.quantity} in stock`}</div>)}</td></tr>)}</tbody></table></div>
        </details>
        <details open={detail.set.missingPieces > 0}><summary>Missing parts · {detail.parts.reduce((sum, part) => sum + part.missingQuantity, 0)} pieces</summary>
          <div className="table-wrap"><table><thead><tr><th>PART NUMBER</th><th>COLOR</th><th>REQUIRED</th><th>OWNED</th><th>MISSING</th></tr></thead><tbody>{detail.parts.filter((part) => part.missingQuantity > 0).map((part) => <tr key={`${part.partNumber}:${part.colorId}`}><td><div className="part-cell"><PartThumbnail imageUrl={part.imageUrl} partNumber={part.partNumber} /><strong>{part.partNumber}</strong></div></td><td><InventoryColor id={part.colorId} colorsById={colorsById} /></td><td>{part.requiredQuantity}</td><td>{part.ownedQuantity}</td><td>{part.missingQuantity}</td></tr>)}</tbody></table></div>
        </details>
      </div>}
    </section>}
  </main>
}
