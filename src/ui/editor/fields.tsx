import { type InputHTMLAttributes, type Ref, type TextareaHTMLAttributes, useId } from 'react'

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange'>

/** A labelled line of text. */
export function TextField({
  label,
  value,
  onChange,
  ref,
  ...input
}: { label: string; value: string; onChange: (value: string) => void; ref?: Ref<HTMLInputElement> } & InputProps) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} ref={ref} value={value} onChange={(e) => onChange(e.target.value)} {...input} />
    </div>
  )
}

type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'value' | 'onChange'>

/** A labelled box for longer text. */
export function TextAreaField({
  label,
  value,
  onChange,
  ...textarea
}: { label: string; value: string; onChange: (value: string) => void } & TextAreaProps) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} {...textarea} />
    </div>
  )
}

/** A button that opens the file picker for pictures. */
export function FileButton({
  label,
  multiple = false,
  onFiles,
}: {
  label: string
  multiple?: boolean
  onFiles: (files: File[]) => void
}) {
  return (
    <label className="button">
      {label}
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          // Cleared, so that picking the same file again still counts as a change.
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </label>
  )
}
