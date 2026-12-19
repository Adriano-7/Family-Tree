/**
 * Why a change or a request failed. The interface turns each reason into a sentence for the
 * visitor (see `errorMessage`); `detail` is for whoever reads the console.
 */
export type TreeErrorReason =
  /** The person has no name. */
  | 'name'
  /** A date is not written as 1938, 1938-04 or 1938-04-12. */
  | 'date'
  /** The change would make somebody their own ancestor. */
  | 'loop'
  /** The online database did not answer, or refused the request. */
  | 'unreachable'
  /** This browser has no room left to keep the changes (trial mode). */
  | 'storage-full'
  /** A picture could not be decoded. */
  | 'unreadable-image'

export class TreeError extends Error {
  readonly reason: TreeErrorReason

  constructor(reason: TreeErrorReason, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason)
    this.name = 'TreeError'
    this.reason = reason
  }
}
