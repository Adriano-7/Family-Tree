import type { Ref } from 'react'
import { type Graph, pairKey } from '../data/graph'
import { SideFilter } from '../ui/Filters'
import { callName } from '../ui/format'
import { kinshipName } from '../ui/kinship'
import { Search } from '../ui/Search'
import { strings } from '../ui/strings'
import type { LoadStatus } from './useFamilyTree'
import type { TreeView } from './useTreeView'

interface Props {
  ref: Ref<HTMLElement>
  graph: Graph
  view: TreeView
  status: LoadStatus
  onPick: (id: string) => void
  onSides: (names: string[]) => void
  /** Brings back everybody the view leaves out. */
  onShowEveryone: () => void
  /** Trial mode: this browser keeps changes of its own, which can be thrown away. */
  hasLocalChanges: boolean
  onDiscardLocalChanges: () => void
}

/** The title with the count of people, the search, the sides of the family and what is on show. */
export function Masthead({
  ref,
  graph,
  view,
  status,
  onPick,
  onSides,
  onShowEveryone,
  hasLocalChanges,
  onDiscardLocalChanges,
}: Props) {
  const total = graph.people.length
  const shown = view.shown.people.length
  return (
    <header className="masthead" ref={ref}>
      <div className="title">
        <h1>{strings.title}</h1>
        {total > 0 && (
          <span className="count" aria-live="polite">
            {shown < total ? strings.shownOf(shown, total) : strings.people(total)}
          </span>
        )}
        {/* Not while choosing a second person: it would give up the choice. */}
        {shown < total && !view.relatingFrom && (
          <button type="button" className="quiet" onClick={onShowEveryone}>
            {strings.showEveryone}
          </button>
        )}
      </div>
      {total === 0 && <p>{status === 'ready' ? strings.empty : status === 'failed' ? strings.loadFailed : strings.loading}</p>}
      {total > 0 && (
        <>
          <Search people={view.searchable} onSelect={onPick} />
          <SideFilter sides={view.choosableSides} chosen={view.filter.sides} onChange={onSides} />
        </>
      )}
      {(view.focus || view.relatingFrom) && <FocusBanner graph={graph} view={view} />}
      {hasLocalChanges && (
        <p className="trial">
          {strings.trialNotice}
          <button type="button" className="quiet" onClick={onDiscardLocalChanges}>
            {strings.trialReset}
          </button>
        </p>
      )}
    </header>
  )
}

/** A closer look in progress: whose line or family, or which two people and how they are related. */
function FocusBanner({ graph, view }: { graph: Graph; view: TreeView }) {
  const { focus, relatingFrom, relation } = view
  const name = (id: string) => {
    const p = graph.byId.get(id)
    return p ? callName(p) : ''
  }

  let title = ''
  let detail: string | null = null
  if (relatingFrom) title = `${name(relatingFrom)} ↔ ${strings.relationPick}`
  else if (focus?.kind === 'relation') {
    title = `${name(focus.from)} ↔ ${name(focus.to)}`
    const kin =
      relation?.partners && graph.separated.has(pairKey(focus.from, focus.to))
        ? strings.exPartner
        : relation && kinshipName(relation)
    detail = !relation ? strings.relationNone : kin ? strings.relationIs(name(focus.to), kin, name(focus.from)) : ''
  } else if (focus) title = focus.kind === 'family' ? strings.familyOf(name(focus.id)) : strings.lineOf(name(focus.id))

  return (
    <div className="focus" role="status">
      <span>
        {title}
        {detail !== null && <small>{detail}</small>}
      </span>
      <button type="button" aria-label={strings.clearFocus} title={strings.clearFocus} onClick={view.clearFocus}>
        ×
      </button>
    </div>
  )
}
