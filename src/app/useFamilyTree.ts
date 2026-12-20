import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  deletePerson,
  type DraftLinks,
  editPhotos,
  type EditResult,
  linkRelative,
  type PhotoEdit,
  type Relative,
  saveEdit,
} from '../data/edit'
import { buildGraph, type Graph } from '../data/graph'
import type { Store } from '../data/store'
import type { Person } from '../data/types'
import { serial } from '../lib/serial'

export type LoadStatus = 'loading' | 'failed' | 'ready'

/** A tree whose parent links go round in a circle cannot be drawn: it is shown as empty. */
function graphOf(people: Person[]): Graph {
  try {
    return buildGraph(people)
  } catch (error) {
    console.error(error)
    return buildGraph([])
  }
}

/**
 * The people in the family tree, loaded from the store, and the changes made to them.
 *
 * @param pauseReloads stops fetching what others changed (while a form is open, its starting point must hold)
 */
export function useFamilyTree(store: Store, { pauseReloads }: { pauseReloads: boolean }) {
  const [people, setPeople] = useState<Person[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [hasLocalChanges, setHasLocalChanges] = useState(() => store.hasLocalChanges())
  /** Counts loads and changes: the answer to a load that has since been overtaken is out of date, and dropped. */
  const latest = useRef(0)
  /** The people as last loaded or changed, ahead of the next render: changes made in a row build on each other. */
  const current = useRef<Person[] | null>(null)
  /** Changes to photos go one at a time, each from where the one before left the people. */
  const [inTurn] = useState(serial)

  const reload = useCallback(() => {
    const request = ++latest.current
    store.load().then(
      (loaded) => {
        if (request !== latest.current) return
        current.current = loaded
        setPeople(loaded)
        setFailed(false)
      },
      (error: unknown) => {
        if (request !== latest.current) return
        console.error(error)
        setFailed(true)
      },
    )
  }, [store])

  useEffect(reload, [reload])

  // Pick up what the rest of the family changed when coming back to the page.
  useEffect(() => {
    if (store.mode !== 'online' || pauseReloads) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [store, reload, pauseReloads])

  const graph = useMemo(() => graphOf(people ?? []), [people])

  const apply = async ({ people: next, changed }: EditResult, removedId?: string) => {
    await store.save(changed)
    if (removedId) await store.remove(removedId)
    latest.current++
    current.current = next
    setPeople(next)
    setHasLocalChanges(store.hasLocalChanges())
  }
  const loadedPeople = () => {
    if (!people) throw new Error('The family tree has not been loaded yet')
    return people
  }

  const status: LoadStatus = people ? 'ready' : failed ? 'failed' : 'loading'

  return {
    /** Everybody, or null until they have been loaded. */
    people,
    graph,
    status,
    /** Trial mode: this browser keeps changes the project's files do not have. */
    hasLocalChanges,

    /** Saves the person form: see `saveEdit`. */
    save: async (person: Person, photoEdits: PhotoEdit[], links: DraftLinks) =>
      apply(saveEdit(loadedPeople(), person, photoEdits, links)),
    /** Makes somebody already in the tree this relative of a person. */
    link: async (id: string, relative: Relative, otherId: string) => {
      const result = linkRelative(graph, id, relative, otherId)
      if (result) await apply(result)
    },
    remove: async (id: string) => apply(deletePerson(loadedPeople(), id), id),
    /** Changes who is in a photo and where, or its caption, at once (the photo viewer has no Save button). */
    editPhoto: (edit: PhotoEdit) =>
      inTurn(async () => {
        if (!current.current) throw new Error('The family tree has not been loaded yet')
        await apply(editPhotos(current.current, [edit]))
      }),
    discardLocalChanges: () => {
      store.discardLocalChanges()
      setHasLocalChanges(false)
      reload()
    },
  }
}
