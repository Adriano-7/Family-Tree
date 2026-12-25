import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { type Draft, draftRelative, type PhotoEdit, type Relative } from '../data/edit'
import type { Filter } from '../data/graph'
import { createStore } from '../data/store'
import type { Person } from '../data/types'
import type { CameraRequest } from '../scene/Constellation'
import { PersonEditor } from '../ui/editor/PersonEditor'
import { useMediaQuery, useSelectedPerson, WIDE_SCREEN } from '../ui/hooks'
import { FamilyContext } from '../ui/family'
import { PersonPanel } from '../ui/PersonPanel'
import { strings } from '../ui/strings'
import { Welcome } from '../ui/Welcome'
import { Dock } from './Dock'
import { useLabels } from './labels'
import { Masthead } from './Masthead'
import { usePhotoOrder } from './photoOrder'
import { useStart } from './start'
import { useFamilyTree } from './useFamilyTree'
import { useTreeView } from './useTreeView'
import { deriveView, type ViewState, withDistance, withSides } from './view'
import { useWelcome } from './welcome'

const store = createStore()
const EVERYBODY: string[] = []
// The sky of stars (three.js) is most of the code: it downloads while the people load.
const scene = import('../scene/Constellation')
const Constellation = lazy(() => scene)

export default function App() {
  const [selectedId, select] = useSelectedPerson()
  /** The person form, when it is open. */
  const [editing, setEditing] = useState<Draft | null>(null)
  const tree = useFamilyTree(store, { pauseReloads: editing !== null })
  const { graph } = tree
  const selected = selectedId ? graph.byId.get(selectedId) : undefined
  const start = useStart(graph)
  const view = useTreeView(graph, tree.people !== null, selected?.id ?? null, start.home)
  // The faces wait for the stars they are drawn on: on a slow connection they would only delay them.
  const [sceneLoaded, setSceneLoaded] = useState(false)
  useEffect(() => void scene.then(() => setSceneLoaded(true)), [])
  usePhotoOrder(graph, view.layout.positions, view.startIds, selected?.id ?? null, sceneLoaded)
  const [labels, setLabels] = useLabels()
  const [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null)
  const wide = useMediaQuery(WIDE_SCREEN)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  useEffect(() => {
    document.title = selected ? `${selected.name} – ${strings.title}` : strings.title
  }, [selected])

  // What the tree should stay clear of: the controls below and, on a narrow screen, the title above.
  const masthead = useRef<HTMLElement>(null)
  const dock = useRef<HTMLElement>(null)
  const inset = useCallback(() => {
    const top = window.matchMedia(WIDE_SCREEN).matches ? 0 : (masthead.current?.getBoundingClientRect().bottom ?? 0)
    const bar = dock.current?.getBoundingClientRect()
    return { top, bottom: bar ? window.innerHeight - bar.top : 0 }
  }, [])

  /** Somebody was clicked or found: open them, or make them the second of the two being compared. */
  const pick = (id: string) => {
    if (editing) return
    if (view.relatingFrom && view.relatingFrom !== id) view.showFocus({ kind: 'relation', from: view.relatingFrom, to: id })
    else select(id)
  }

  /** A filter that hides the open person closes them, so the choice is not undone. */
  const showFiltered = (next: ViewState) => {
    if (selected && !editing && deriveView(graph, next).visible?.has(selected.id) === false) select(null)
    view.show(next)
  }
  const chooseSides = (names: string[]) => showFiltered(withSides(view.state, names))
  const chooseDistance = (within: Filter['within']) => showFiltered(withDistance(view.state, within))

  /** @param homeId who the tree starts at, when it is somebody only just chosen */
  const lookAt = (target: CameraRequest['target'], homeId?: string) => {
    if (!editing) select(null)
    if (target === 'home') view.showHome(homeId)
    else view.showWholeTree()
    setCameraRequest((last) => ({ target, seq: (last?.seq ?? 0) + 1 }))
  }

  const startAdding = (relative?: Relative, name?: string) => setEditing(draftRelative(graph, selected, relative, name))

  const save = async (person: Person, photoEdits: PhotoEdit[]) => {
    await tree.save(person, photoEdits, editing ?? {})
    setEditing(null)
    select(person.id)
  }

  const remove = async (id: string) => {
    await tree.remove(id)
    setEditing(null)
    select(null)
  }

  const total = graph.people.length
  const welcome = useWelcome(total > 0 && !start.chosen)

  return (
    <FamilyContext value={graph}>
      <div className={selected || editing ? 'app with-panel' : 'app'}>
        {total > 0 && (
          <Suspense fallback={null}>
            <Constellation
              graph={view.shown}
              layout={view.layout}
              generation={graph.generation}
              generationCount={graph.generationCount}
              selectedId={editing ? editing.person.id || null : (selected?.id ?? null)}
              onSelect={pick}
              // Beside the tree the panel is in nobody's way; over it, a tap on the empty sky puts it away.
              onMiss={() => {
                if (!wide && !editing && selected) select(null)
              }}
              startIds={view.startIds}
              aroundId={view.center?.person.id ?? null}
              // Somebody looking for a second person begins around the first: everybody at once is too small to tell apart.
              changeIds={view.relatingFrom ? view.startIds : EVERYBODY}
              viewKey={view.key}
              cameraRequest={cameraRequest}
              inset={inset}
              labels={labels}
              reducedMotion={reducedMotion}
              panelBeside={wide && (!!selected || !!editing)}
              panelBelow={!wide}
            />
          </Suspense>
        )}

        <Masthead
          ref={masthead}
          graph={graph}
          view={view}
          status={tree.status}
          onPick={pick}
          onSides={chooseSides}
          onShowEveryone={() => lookAt('everyone')}
          hasLocalChanges={tree.hasLocalChanges}
          onDiscardLocalChanges={() => {
            tree.discardLocalChanges()
            setEditing(null)
          }}
          onHelp={welcome.ask}
        />

        {tree.people !== null && (
          <Dock
            ref={dock}
            home={graph.byId.get(start.home)}
            center={view.center}
            hasPeople={total > 0}
            within={view.filter.within}
            onWithin={chooseDistance}
            labels={labels}
            onLabels={setLabels}
            onHome={() => lookAt('home')}
            onWholeTree={() => lookAt('everyone')}
            onAdd={() => startAdding()}
            addDisabled={editing !== null}
          />
        )}

        {editing ? (
          <PersonEditor
            key={editing.person.id || 'new'}
            graph={graph}
            store={store}
            person={editing.person}
            sideNames={view.sides.map((side) => side.name)}
            onSave={save}
            onCancel={() => setEditing(null)}
            onDelete={editing.person.id ? () => remove(editing.person.id) : undefined}
          />
        ) : (
          selected && (
            <PersonPanel
              graph={graph}
              person={selected}
              sides={view.sides.filter((side) => side.line.has(selected.id)).map((side) => side.name)}
              onClose={() => select(null)}
              onEdit={() => setEditing({ person: selected })}
              onAdd={startAdding}
              onLink={(relative, otherId) => tree.link(selected.id, relative, otherId)}
              onShowSide={(name) => {
                chooseSides([name])
                // On a narrow screen the panel covers much of the tree: close it so the change can be seen.
                if (!wide) select(null)
              }}
              // The panel closes, so the camera takes in the whole view (and, on a phone, it can be seen at all).
              onShowLine={() => {
                view.showFocus({ kind: 'line', id: selected.id })
                select(null)
              }}
              onShowFamily={() => {
                view.showFocus({ kind: 'family', id: selected.id })
                select(null)
              }}
              onRelate={() => {
                view.startRelating(selected.id)
                select(null)
              }}
              onEditPhoto={tree.editPhoto}
              startsHere={selected.id !== start.home ? false : start.chosen ? 'chosen' : 'usually'}
              onStart={() => start.choose(selected.id)}
            />
          )
        )}

        {tree.people !== null && selectedId && !selected && !editing && (
          <p className="notice" role="status">
            {strings.notFound}
          </p>
        )}

        {welcome.open && (
          <Welcome
            people={graph.people}
            onStart={(id) => {
              start.choose(id)
              lookAt('home', id)
            }}
            onClose={welcome.close}
          />
        )}
      </div>
    </FamilyContext>
  )
}
