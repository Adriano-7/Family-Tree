import { useId } from 'react'
import { tidyFamilyNames } from '../../data/person'
import { strings } from '../strings'

interface Props {
  families: string[]
  /** A name being typed, not yet added. */
  draft: string
  /** The sides that already exist, offered as suggestions. */
  known: string[]
  onChange: (families: string[], draft: string) => void
}

/** The sides of the family that start with this person, as tags; Enter or a comma adds what was typed. */
export function FamiliesField({ families, draft, known, onChange }: Props) {
  const inputId = useId()
  const suggestionsId = useId()
  return (
    <div className="field picker">
      <label htmlFor={inputId}>{strings.fieldFamilies}</label>
      {families.length > 0 && (
        <ul className="chosen">
          {families.map((name) => (
            <li key={name}>
              {name}
              <button
                type="button"
                aria-label={strings.pickerRemove(name)}
                onClick={() =>
                  onChange(
                    families.filter((f) => f !== name),
                    draft,
                  )
                }
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={inputId}
        list={suggestionsId}
        autoComplete="off"
        placeholder={strings.familiesPlaceholder}
        value={draft}
        onChange={(e) => onChange(families, e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ',') return
          e.preventDefault()
          onChange(tidyFamilyNames([...families, draft]), '')
        }}
      />
      <datalist id={suggestionsId}>
        {known
          .filter((name) => !families.includes(name))
          .map((name) => (
            <option key={name} value={name} />
          ))}
      </datalist>
      <p className="help">{strings.fieldFamiliesHelp}</p>
    </div>
  )
}
