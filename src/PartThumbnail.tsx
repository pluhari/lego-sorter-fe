import { useState } from 'react'
import { createPortal } from 'react-dom'

export function PartThumbnail({ imageUrl, partNumber }: { imageUrl: string | null, partNumber: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const [position, setPosition] = useState<{ left: number, top: number } | null>(null)
  const showImage = Boolean(imageUrl) && imageUrl !== failedUrl

  function showPreview(element: HTMLElement) {
    const rect = element.getBoundingClientRect()
    const size = Math.min(360, window.innerWidth - 24, window.innerHeight - 24)
    setPosition({
      left: Math.max(12, Math.min(rect.right + 12, window.innerWidth - size - 12)),
      top: Math.max(12, Math.min(rect.top, window.innerHeight - size - 12)),
    })
  }

  return (
    showImage && imageUrl
      ? <>
          <button className="part-thumbnail part-thumbnail-button" type="button" aria-label={`Preview part ${partNumber}`}
            onMouseEnter={(event) => showPreview(event.currentTarget)} onMouseLeave={() => setPosition(null)}
            onFocus={(event) => showPreview(event.currentTarget)} onBlur={() => setPosition(null)}
            onClick={(event) => showPreview(event.currentTarget)}
            onKeyDown={(event) => { if (event.key === 'Escape') setPosition(null) }}>
            <img src={imageUrl} alt="" width={48} height={48} loading="lazy" onError={() => { setFailedUrl(imageUrl); setPosition(null) }} />
          </button>
          {position && createPortal(
            <div className="part-preview" style={{ left: position.left, top: position.top }} aria-hidden="true">
              <img src={imageUrl} alt="" />
            </div>,
            document.body,
          )}
        </>
      : <span className="part-thumbnail" aria-hidden="true"><span className="part-thumbnail-placeholder">◇</span></span>
  )
}
