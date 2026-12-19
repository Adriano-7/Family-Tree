import { useEffect, useRef, useState } from 'react'
import { type PersonPhoto, peopleIn } from '../data/photos'
import { personHref } from './address'
import { asset } from './format'
import { preload } from './preload'
import { strings } from './strings'

export function Gallery({ images, nameOf }: { images: PersonPhoto[]; nameOf: (id: string) => string }) {
  const [index, setIndex] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const current = index === null ? null : images[index]

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (current && !d.open) d.showModal()
    if (!current && d.open) d.close()
  }, [current])

  const step = (by: number) => setIndex((i) => (i === null ? i : (i + by + images.length) % images.length))

  // With a photo open, the ones on either side are fetched, so the arrows show them at once.
  useEffect(() => {
    if (index === null || images.length < 2) return
    preload(images[(index + 1) % images.length].src)
    preload(images[(index - 1 + images.length) % images.length].src)
  }, [index, images])

  return (
    <>
      <ul className="gallery">
        {images.map((img, i) => (
          <li key={`${img.owner}:${img.src}`}>
            <button
              type="button"
              onClick={() => setIndex(i)}
              // About to be opened: the whole photo is fetched meanwhile (the grid shows its small copy).
              onPointerEnter={() => preload(img.src)}
              onFocus={() => preload(img.src)}
              aria-label={`${strings.openPhoto}: ${img.caption || i + 1}`}
            >
              <img src={asset(img.thumb ?? img.src)} alt={img.caption} width={img.width} height={img.height} loading="lazy" />
            </button>
            {img.caption && <p>{img.caption}</p>}
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className="lightbox"
        onClose={() => setIndex(null)}
        // A click on the dark space around the photo closes it.
        onClick={(e) => (e.target === e.currentTarget || (e.target as Element).tagName === 'FIGURE') && setIndex(null)}
        onKeyDown={(e) => {
          // Keep Escape from also closing the person panel behind the photo.
          if (e.key === 'Escape') e.stopPropagation()
          if (e.key === 'ArrowRight') step(1)
          if (e.key === 'ArrowLeft') step(-1)
        }}
      >
        {current && (
          <figure>
            <img src={asset(current.src)} alt={current.caption} width={current.width} height={current.height} />
            {peopleIn(current).length > 1 && (
              <p className="in-photo">
                {strings.inPhoto}:{' '}
                {peopleIn(current).map((id, i) => (
                  <span key={id}>
                    {i > 0 && ', '}
                    <a href={personHref(id)} onClick={() => setIndex(null)}>
                      {nameOf(id)}
                    </a>
                  </span>
                ))}
              </p>
            )}
            <figcaption>
              {images.length > 1 && (
                <button type="button" onClick={() => step(-1)} aria-label={strings.previousPhoto}>
                  ‹
                </button>
              )}
              <span>{current.caption}</span>
              {images.length > 1 && (
                <button type="button" onClick={() => step(1)} aria-label={strings.nextPhoto}>
                  ›
                </button>
              )}
              <button type="button" className="text" onClick={() => setIndex(null)}>
                {strings.close}
              </button>
            </figcaption>
          </figure>
        )}
      </dialog>
    </>
  )
}
