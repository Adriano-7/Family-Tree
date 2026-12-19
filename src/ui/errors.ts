import { TreeError } from '../data/errors'
import { strings } from './strings'

/** Mistakes in what was typed: the message says what to fix, there is nothing to log. */
const INPUT_ERRORS = new Set(['name', 'date', 'loop'])

/** What to tell the visitor when something went wrong. Anything else than a typing mistake is logged too. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof TreeError)) {
    console.error(error)
    return strings.errors.unexpected
  }
  if (!INPUT_ERRORS.has(error.reason)) console.error(error)
  return strings.errors[error.reason]
}
