import type { CatalogColor } from './colorCatalogApi'

export function InventoryColor({ id, colorsById }: { id: number, colorsById: ReadonlyMap<number, CatalogColor> }) {
  const color = colorsById.get(id)
  return (
    <span className="inventory-color">
      {color && <span className="color-swatch" style={{ backgroundColor: `#${color.rgb}` }} aria-hidden="true" />}
      <span>{color?.name ?? 'Unknown color'} <small>ID {id}</small></span>
    </span>
  )
}
