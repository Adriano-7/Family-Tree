import { strings } from '../strings'
import { FileButton } from './fields'

interface Props {
  /** Where to show the portrait from; null when there is none. */
  src: string | null
  onPick: (file: File) => void
  onRemove: () => void
}

/** The portrait: shown, changed or taken away. */
export function PortraitField({ src, onPick, onRemove }: Props) {
  return (
    <div className="field">
      <span className="label">{strings.fieldPortrait}</span>
      {src && <img className="portrait-preview" src={src} alt="" />}
      <div className="actions">
        <FileButton label={src ? strings.changePortrait : strings.choosePortrait} onFiles={([file]) => onPick(file)} />
        {src && (
          <button type="button" className="quiet" onClick={onRemove}>
            {strings.removePortrait}
          </button>
        )}
      </div>
    </div>
  )
}
