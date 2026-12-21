import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { linkCandidates, type PhotoEdit, type Relative } from '../data/edit'
import { type Graph, parentsOf, partnershipEnd, siblings } from '../data/graph'
import { photosOf } from '../data/photos'
import type { Person } from '../data/types'
import { personHref } from './address'
import { AddRelative } from './AddRelative'
import { Avatar } from './Avatar'
import { renderBio } from './bio'
import { asset, lifeDates, lifeYears } from './format'
import { Gallery } from './Gallery'
import { useEscapeKey, useMediaQuery, WIDE_SCREEN } from './hooks'
import { CloseIcon, FamilyIcon, LineIcon, RelationIcon } from './icons'
import { strings } from './strings'
import { SHEET, useSheet } from './useSheet'

interface Props {
  graph: Graph
  person: Person
  /** The family sides this person belongs to. */
  sides: string[]
  onClose: () => void
  onEdit: () => void
  /** Starts a new person who will be this relative, with the name typed so far. */
  onAdd: (relative: Relative, name: string) => void
  /** Makes somebody already in the tree this relative. */
  onLink: (relative: Relative, id: string) => Promise<void>
  onShowSide: (name: string) => void
  /** Shows only this person's ancestors and descendants. */
  onShowLine: () => void
  /** Shows everybody connected to this person (a link that can be sent to them). */
  onShowFamily: () => void
  /** Starts choosing a second person, to see how the two are related. */
  onRelate: () => void
  /** Saves who is in a photo and where, straight from the photo viewer. */
  onEditPhoto: (edit: PhotoEdit) => Promise<void>
}

/** Everything about one person: dates, story, photos, relatives, and ways to change them. */
export function PersonPanel({
  graph,
  person,
  sides,
  onClose,
  onEdit,
  onAdd,
  onLink,
  onShowSide,
  onShowLine,
  onShowFamily,
  onRelate,
  onEditPhoto,
}: Props) {
  const panel = useRef<HTMLElement>(null)
  const id = person.id

  // Beside the tree on a wide screen; on a narrow one, a sheet that leaves some of the tree in sight.
  const sheet = !useMediaQuery(WIDE_SCREEN)
  const toggleSheet = useSheet(panel, sheet, id, onClose)

  // Each person opens with the keyboard in the panel (and at the top: see useSheet).
  useEffect(
    () => {
      panel.current?.focus({ preventScroll: true })
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- runs again for every newly opened person
    [id],
  )
  useEscapeKey(onClose)

  const story = useMemo(() => (person.bio ? renderBio(person.bio) : ''), [person.bio])
  const photos = useMemo(() => photosOf(graph.people, id), [graph.people, id])
  const dates = lifeDates(person)
  const partners = graph.spouses.get(id) ?? []
  const godparents = person.godparents.filter((g) => graph.byId.has(g))
  const godchildren = graph.godchildren.get(id) ?? []
  const partnerNote = (partner: string) => {
    const end = partnershipEnd(graph, id, partner)
    if (end === 'separated') return strings.separatedNote
    // Said of whoever lives on: under the partner's name when they are the one still alive.
    return end === 'widowed' && !graph.byId.get(partner)?.died ? strings.widowedNote : null
  }

  return (
    <aside
      ref={panel}
      className="panel person"
      tabIndex={-1}
      aria-labelledby="person-name"
      style={{ '--sheet': `${SHEET * 100}%` } as CSSProperties}
    >
      {sheet && <div className="sheet-space" />}
      <div className="sheet">
        {sheet && <button type="button" className="grab" aria-label={strings.resizeSheet} onClick={toggleSheet} />}
        <button type="button" className="close" aria-label={strings.close} onClick={onClose}>
          {sheet ? <CloseIcon /> : strings.close}
        </button>
        <header>
          {/* A new one for each portrait: the last person's does not stay on show while this one loads. */}
          {person.portrait && <Portrait key={person.portrait} src={person.portrait} thumb={person.thumb} small={sheet} />}
          <div className="person-names">
            <h2 id="person-name">{person.name}</h2>
            {person.nickname && <p className="known-as">{strings.knownAs(person.nickname)}</p>}
            {(dates || person.birthplace) && (
              <p className="dates">
                {[dates, person.birthplace && strings.bornIn(person.birthplace)].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
        </header>
        <div className="panel-body">
          {sides.length > 0 && (
            <div className="chips person-sides" role="group" aria-label={strings.sides}>
              {sides.map((name) => (
                <button key={name} type="button" className="chip" title={strings.showSide(name)} onClick={() => onShowSide(name)}>
                  {name}
                </button>
              ))}
            </div>
          )}
          <section className="person-views" aria-labelledby="person-views">
            <h3 id="person-views">{strings.showInTree}</h3>
            <div>
              <button type="button" title={strings.showFamilyHelp} onClick={onShowFamily}>
                <FamilyIcon />
                {strings.showFamily}
              </button>
              <button type="button" title={strings.showLineHelp} onClick={onShowLine}>
                <LineIcon />
                {strings.showLine}
              </button>
              <button type="button" title={strings.showRelationHelp} onClick={onRelate}>
                <RelationIcon />
                {strings.showRelation}
              </button>
            </div>
          </section>
          {story && <div className="story" dangerouslySetInnerHTML={{ __html: story }} />}
          {/* Always there, so a photo stays open when its last person is taken out of it. Starts afresh for each person. */}
          <Gallery key={`photos:${id}`} images={photos} graph={graph} onEditPhoto={onEditPhoto} />
          <Relatives graph={graph} title={strings.parents} ids={person.parents} />
          <Relatives
            graph={graph}
            title={partners.length > 1 ? strings.partners : strings.partner}
            ids={partners}
            note={partnerNote}
          />
          <Relatives graph={graph} title={strings.children} ids={graph.children.get(id) ?? []} />
          <Relatives graph={graph} title={strings.siblings} ids={siblings(graph, id)} />
          <Relatives graph={graph} title={godparents.length > 1 ? strings.godparents : strings.godparent} ids={godparents} />
          <Relatives graph={graph} title={godchildren.length > 1 ? strings.godchildren : strings.godchild} ids={godchildren} />
          <EditActions key={id} graph={graph} person={person} onEdit={onEdit} onAdd={onAdd} onLink={onLink} />
        </div>
      </div>
    </aside>
  )
}

/** The portrait, across the panel; or `small`, beside the name, until it is tapped. */
function Portrait({ src, thumb, small }: { src: string; thumb: string | null; small: boolean }) {
  const [large, setLarge] = useState(false)
  const style = thumb ? ({ '--thumb': `url("${asset(thumb)}")` } as CSSProperties) : undefined
  const picture = <img src={asset(src)} alt="" />
  if (!small) {
    return (
      <div className="portrait" style={style}>
        {picture}
      </div>
    )
  }
  return (
    <button
      type="button"
      className={large ? 'portrait' : 'portrait small'}
      style={style}
      aria-label={strings.enlargePortrait}
      aria-pressed={large}
      onClick={() => setLarge(!large)}
    >
      {picture}
    </button>
  )
}

interface RelativesProps {
  graph: Graph
  title: string
  ids: string[]
  /** A word about a person, after their years. */
  note?: (id: string) => string | null
}

/** A titled list of relatives, each a link that opens them. Nothing when there is nobody. */
function Relatives({ graph, title, ids, note }: RelativesProps) {
  const people = ids.map((id) => graph.byId.get(id)).filter((p) => p !== undefined)
  if (!people.length) return null
  return (
    <section className="relatives">
      <h3>{title}</h3>
      <ul>
        {people.map((p) => (
          <li key={p.id}>
            <a href={personHref(p.id)}>
              <Avatar person={p} />
              <span>
                {p.name}
                <small>{[lifeYears(p), note?.(p.id)].filter(Boolean).join(' · ')}</small>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The order the "add a relative" buttons come in. */
const RELATIVES: Relative[] = ['child', 'partner', 'parent', 'sibling', 'godparent', 'godchild']

type EditActionsProps = Pick<Props, 'graph' | 'person' | 'onEdit' | 'onAdd' | 'onLink'>

/** Edit the person, or add a relative: somebody already in the tree, or somebody new. Starts afresh for each person. */
function EditActions({ graph, person, onEdit, onAdd, onLink }: EditActionsProps) {
  const [adding, setAdding] = useState<Relative | null>(null)
  const candidates = useMemo(() => (adding ? linkCandidates(graph, person.id, adding) : []), [graph, person.id, adding])

  if (adding) {
    return (
      <AddRelative
        key={adding}
        relative={adding}
        candidates={candidates}
        onLink={async (id) => {
          await onLink(adding, id)
          setAdding(null)
        }}
        onCreate={(name) => onAdd(adding, name)}
        onCancel={() => setAdding(null)}
      />
    )
  }

  const parentCount = parentsOf(graph, person.id).length
  const offered = RELATIVES.filter((r) => (r === 'parent' ? parentCount < 2 : r === 'sibling' ? parentCount > 0 : true))
  return (
    <div className="edit-actions">
      <button type="button" className="button" onClick={onEdit}>
        {strings.edit}
      </button>
      {offered.map((relative) => (
        <button key={relative} type="button" className="quiet" onClick={() => setAdding(relative)}>
          {strings.addRelative[relative]}
        </button>
      ))}
    </div>
  )
}
