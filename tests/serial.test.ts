import { describe, expect, it } from 'vitest'
import { serial } from '../src/lib/serial'

describe('changes made one after another', () => {
  it('starts each when the last has finished, so the second builds on the first', async () => {
    const inTurn = serial()
    let saved: string[] = []
    const slowly = (word: string, ms: number) =>
      inTurn(async () => {
        const before = saved
        await new Promise((resolve) => setTimeout(resolve, ms))
        saved = [...before, word]
      })
    // Run together, the slow first change would come back after the second and wipe it out.
    await Promise.all([slowly('ana', 20), slowly('rui', 0)])
    expect(saved).toEqual(['ana', 'rui'])
  })

  it('goes on after a change that failed', async () => {
    const inTurn = serial()
    const failed = inTurn(async () => {
      throw new Error('no connection')
    })
    await expect(failed).rejects.toThrow('no connection')
    await expect(inTurn(async () => 'next')).resolves.toBe('next')
  })
})
