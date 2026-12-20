/**
 * Runs tasks one after another, in the order they are given: each starts once the one before has
 * finished, whether it worked or not. A task that reads what the last one wrote sees it.
 */
export function serial() {
  let last: Promise<unknown> = Promise.resolve()
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = last.then(task)
    last = run.catch(() => {})
    return run
  }
}
