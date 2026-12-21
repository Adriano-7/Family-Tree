import { useEffect, useMemo, useRef, useState } from 'react'
import { parseDate } from '../../data/dates'
import { checkPerson, type PhotoEdit } from '../../data/edit'
import { type Graph, lineage } from '../../data/graph'
import { IMAGE_SIZES, needsSmallCopy, prepareImage } from '../../data/images'
import { emptyPerson, newPersonId } from '../../data/person'
import type { Store } from '../../data/store'
import type { Person } from '../../data/types'
import { errorMessage } from '../errors'
import { asset, formatDate } from '../format'
import { useEscapeKey, useLeaveWarning, usePreviewUrls } from '../hooks'
import { PeoplePicker } from '../PeoplePicker'
import { closeRelatives } from '../photo/suggest'
import { strings } from '../strings'
import { DeleteSection } from './DeleteSection'
import { DiscardQuestion } from './DiscardQuestion'
import { FamiliesField } from './FamiliesField'
import { TextAreaField, TextField } from './fields'
import {
  dateFrom,
  formToPerson,
  initialForm,
  keepUploads,
  NO_PICTURES,
  type PersonForm,
  photoEditsOf,
  photoKey,
  SELF,
  uploadPictures,
} from './form'
import { PhotoList } from './PhotoList'
import { PortraitField } from './PortraitField'

interface Props {
  graph: Graph
  store: Pick<Store, 'uploadImage'>
  /** The person being changed, or the starting point for a new one (with an empty id). */
  person: Person
  /** The family sides that already exist, offered as suggestions. */
  sideNames: string[]
  /** Also given the changes to photos other people keep that this person appears in. */
  onSave: (person: Person, photoEdits: PhotoEdit[]) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
}

/** What a date was taken for, in words, so that a day and a month swapped are noticed. A year says it by itself. */
const dateNote = (text: string) => {
  const date = parseDate(text)
  return date && date.length > 4 ? formatDate(date) : undefined
}

const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])

/** The form to add a person or change one, with their links, story and photos. */
export function PersonEditor({ graph, store, person, sideNames, onSave, onCancel, onDelete }: Props) {
  const isNew = !person.id
  const [form, setForm] = useState(() => initialForm(graph, person))
  const [changed, setChanged] = useState(false)
  /** Asking whether to throw the changes away. */
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const preview = usePreviewUrls()
  const nameInput = useRef<HTMLInputElement>(null)

  useEffect(() => nameInput.current?.focus(), [])
  // Work is never thrown away without asking, whether by Cancel, Escape or closing the page.
  const leave = () => (changed ? setLeaving(true) : onCancel())
  useEscapeKey(leave, !busy && !leaving)
  useLeaveWarning(changed || busy)

  const update = (change: Partial<PersonForm> | ((current: PersonForm) => Partial<PersonForm>)) => {
    setForm((current) => ({ ...current, ...(typeof change === 'function' ? change(current) : change) }))
    setChanged(true)
  }

  /** Runs something that can fail, and says why it did. On success the form closes, so it stays busy. */
  const attempt = async (action: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const save = () =>
    attempt(async () => {
      const id = person.id || newPersonId(form.name, graph.byId.keys())
      // Checked before anything is uploaded, so a typing mistake leaves no pictures behind that nothing uses.
      checkPerson(graph.people, formToPerson(form, id, NO_PICTURES))
      const uploaded = await uploadPictures(form, person, (kind, blob) => store.uploadImage(id, kind, blob))
      // Kept, so that trying again after a failure does not upload them twice.
      setForm((current) => keepUploads(current, form, uploaded.form))
      await onSave(formToPerson(uploaded.form, id, uploaded.pictures), photoEditsOf(uploaded.form, id))
    })

  const pickPortrait = async (file: File) => {
    setError('')
    try {
      const [thumb, full] = await Promise.all([prepareImage(file, IMAGE_SIZES.thumb), prepareImage(file, IMAGE_SIZES.portrait)])
      update({ portrait: { kind: 'new', thumb: thumb.blob, full: full.blob, preview: preview(full.blob) } })
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const addPhotos = async (files: File[]) => {
    setError('')
    try {
      const prepared = await Promise.all(
        files.map(async (file) => {
          const full = await prepareImage(file, IMAGE_SIZES.photo)
          return { ...full, small: needsSmallCopy(full) ? (await prepareImage(file, IMAGE_SIZES.photoThumb)).blob : null }
        }),
      )
      const added = prepared.map(({ blob, width, height, small }) => ({
        key: photoKey(),
        image: blob,
        thumb: small,
        preview: preview(small ?? blob),
        view: preview(blob),
        caption: '',
        width,
        height,
        with: [],
        faces: {},
      }))
      update((current) => ({ photos: [...current.photos, ...added] }))
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  // Nobody can be their own parent, nor the parent of one of their ancestors or descendants.
  const parentCandidates = useMemo(() => {
    if (isNew) return graph.people
    const line = lineage(graph, person.id).line
    return graph.people.filter((p) => form.parents.includes(p.id) || (p.id !== person.id && !line.has(p.id)))
  }, [graph, person.id, isNew, form.parents])
  const others = useMemo(() => graph.people.filter((p) => p.id !== person.id), [graph, person.id])

  const { portrait } = form
  const portraitSrc =
    portrait.kind === 'new' ? portrait.preview : portrait.kind === 'remove' || !person.portrait ? null : asset(person.portrait)

  // The person, as the form describes them now, for naming them in photos.
  const self = useMemo(
    () => ({
      ...emptyPerson(),
      id: SELF,
      name: form.name.trim() || strings.thisPerson,
      born: dateFrom(form.born),
      died: dateFrom(form.died),
      thumb: portrait.kind === 'new' ? portrait.preview : portrait.kind === 'remove' ? null : person.thumb,
    }),
    [form.name, form.born, form.died, portrait, person.thumb],
  )
  const relativesOf = (owner: string) =>
    owner !== SELF ? closeRelatives(graph, owner) : isNew ? [...form.partners, ...form.parents] : closeRelatives(graph, person.id)

  return (
    <aside className="panel editor" aria-labelledby="editor-title">
      <form
        className="panel-body"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <h2 id="editor-title">{isNew ? strings.newPerson : strings.editing(person.name)}</h2>

        <TextField
          ref={nameInput}
          label={strings.fieldName}
          value={form.name}
          onChange={(name) => update({ name })}
          autoComplete="off"
        />
        <TextField
          label={strings.fieldNickname}
          value={form.nickname}
          onChange={(nickname) => update({ nickname })}
          autoComplete="off"
        />
        <p className="help">{strings.fieldNicknameHelp}</p>

        <div className="field-row">
          <TextField
            label={strings.fieldBorn}
            value={form.born}
            onChange={(born) => update({ born })}
            note={dateNote(form.born)}
            placeholder="12/04/1938"
            autoComplete="off"
          />
          <TextField
            label={strings.fieldDied}
            value={form.died}
            onChange={(died) => update({ died })}
            note={dateNote(form.died)}
            autoComplete="off"
          />
        </div>
        <p className="help">{strings.fieldDateHelp}</p>

        <TextField label={strings.fieldBirthplace} value={form.birthplace} onChange={(birthplace) => update({ birthplace })} />

        <PeoplePicker
          label={strings.fieldParents}
          candidates={parentCandidates}
          value={form.parents}
          onChange={(parents) => update({ parents })}
          max={2}
        />
        <PeoplePicker
          label={strings.fieldPartners}
          candidates={others}
          value={form.partners}
          onChange={(partners) => update({ partners })}
          tagExtra={(id) => (
            <button
              type="button"
              className="tag-toggle"
              aria-pressed={form.separated.includes(id)}
              title={strings.separatedHelp}
              onClick={() => update((current) => ({ separated: toggle(current.separated, id) }))}
            >
              {strings.separatedTag}
            </button>
          )}
        />
        <PeoplePicker
          label={strings.fieldGodparents}
          candidates={others}
          value={form.godparents}
          onChange={(godparents) => update({ godparents })}
        />

        <FamiliesField
          families={form.families}
          draft={form.familyDraft}
          known={sideNames}
          onChange={(families, familyDraft) => update({ families, familyDraft })}
        />

        <TextAreaField
          label={strings.fieldStory}
          rows={7}
          value={form.bio}
          onChange={(bio) => update({ bio })}
          placeholder={strings.fieldStoryHelp}
        />

        <PortraitField
          src={portraitSrc}
          onPick={(file) => void pickPortrait(file)}
          onRemove={() => update({ portrait: { kind: 'remove' } })}
        />

        <PhotoList
          photos={form.photos}
          shared={form.shared}
          candidates={others}
          self={self}
          selfId={person.id}
          relativesOf={relativesOf}
          onPhotos={(change) => update((current) => ({ photos: change(current.photos) }))}
          onShared={(change) => update((current) => ({ shared: change(current.shared) }))}
          onAdd={(files) => void addPhotos(files)}
        />

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {leaving ? (
          <DiscardQuestion onDiscard={onCancel} onKeep={() => setLeaving(false)} />
        ) : (
          <div className="actions save-bar">
            <button type="submit" className="primary" disabled={busy}>
              {busy ? strings.saving : strings.save}
            </button>
            <button type="button" className="button" onClick={leave} disabled={busy}>
              {strings.cancel}
            </button>
          </div>
        )}

        {onDelete && <DeleteSection name={person.name} busy={busy} onConfirm={() => void attempt(onDelete)} />}
      </form>
    </aside>
  )
}
