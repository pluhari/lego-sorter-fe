import { useState } from 'react'
import type { CatalogColor } from './colorCatalogApi'

type Props = {
  value: string
  onChange: (value: string) => void
  disabled: boolean
  colors: CatalogColor[]
  idPrefix?: string
}

export function ColorPicker({ value, onChange, disabled, colors, idPrefix = 'color' }: Props) {
  const [query, setQuery] = useState('')
  const selected = colors.find((color) => String(color.id) === value)
  const matches = colors.filter((color) =>
    color.name.toLowerCase().includes(query.trim().toLowerCase()) ||
    String(color.id).includes(query.trim()),
  )

  return (
    <div className="color-picker">
      <label htmlFor={`${idPrefix}-search`}>Find a color</label>
      <input id={`${idPrefix}-search`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} placeholder="Start typing a color name or ID" disabled={disabled} aria-describedby={`${idPrefix}-count`} />
      <p id={`${idPrefix}-count`} className="field-hint" aria-live="polite">{matches.length} colors found</p>
      <fieldset className="color-options" disabled={disabled} aria-describedby={`${idPrefix}-hint`}>
        <legend>Color <span>REQUIRED</span></legend>
        <div className="color-list">
          {matches.length === 0 ? <p className="field-hint">No matching colors.</p> : matches.map((color) => (
            <label className="color-option" key={color.id}>
              <input type="radio" name={`${idPrefix}-id`} value={color.id} checked={value === String(color.id)} onChange={() => onChange(String(color.id))} />
              <span className="color-swatch" style={{ backgroundColor: `#${color.rgb}` }} aria-hidden="true" />
              <span>{color.name} <small>· ID {color.id}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      <p id={`${idPrefix}-hint`} className="field-hint" aria-live="polite">
        {selected ? <><span className="color-swatch" style={{ backgroundColor: `#${selected.rgb}` }} aria-hidden="true" /> {selected.name} · ID {selected.id}</> : value ? `Unknown color · ID ${value}` : matches.length ? 'Choose a color from the list.' : 'No matching colors.'}
      </p>
    </div>
  )
}
