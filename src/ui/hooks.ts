import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { personHref, readPersonId } from './address'

/** A wide screen has room for the person panel beside the tree. Keep in step with the stylesheet. */
export const WIDE_SCREEN = '(min-width: 900px)'

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

function subscribeToLocation(notify: () => void) {
  window.addEventListener('hashchange', notify)
  window.addEventListener('popstate', notify)
  return () => {
    window.removeEventListener('hashchange', notify)
    window.removeEventListener('popstate', notify)
  }
}

/** The person who is open lives in the address (#/p/maria-silva), so it can be shared and Back closes it. */
export function useSelectedPerson() {
  const selectedId = useSyncExternalStore(subscribeToLocation, () => readPersonId(window.location.hash))
  const select = useCallback((id: string | null) => {
    if (id) window.location.hash = personHref(id).slice(1)
    else if (window.location.hash) {
      history.pushState(null, '', window.location.pathname + window.location.search)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
  }, [])
  return [selectedId, select] as const
}

/**
 * State that lasts between visits, kept in this browser under `key`. `revive` turns what was
 * stored (which may be nothing, or something an older version wrote) into a value.
 */
export function useStoredState<T>(key: string, revive: (stored: unknown) => T) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return revive(raw === null ? undefined : JSON.parse(raw))
    } catch {
      return revive(undefined)
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Without storage the choice lasts for this visit.
    }
  }, [key, value])
  return [value, setValue] as const
}

/**
 * Calls `onEscape` when Escape is pressed. Widgets that use Escape themselves (a list of
 * suggestions, the photo viewer) stop the key from going further, so it closes one thing at a time.
 */
export function useEscapeKey(onEscape: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      onEscape()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onEscape, enabled])
}

/** While `enabled`, the browser asks before the page is closed or reloaded. */
export function useLeaveWarning(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [enabled])
}

/** Makes `blob:` addresses to preview pictures before they are uploaded, and frees them all when the component goes. */
export function usePreviewUrls(): (blob: Blob) => string {
  const made = useRef<string[]>([])
  useEffect(() => {
    const urls = made.current
    return () => {
      for (const url of urls.splice(0)) URL.revokeObjectURL(url)
    }
  }, [])
  return useCallback((blob: Blob) => {
    const url = URL.createObjectURL(blob)
    made.current.push(url)
    return url
  }, [])
}
