import { describe, expect, it } from 'bun:test'
import { firstInteraction, INTERACTIONS, isAutomated, requestAd, type TcfApi, waitForConsent } from './ads'

describe('requestAd', () => {
  it('queues the slot once, by its own element', () => {
    const queue: { element: { dataset: DOMStringMap } }[] = []
    const ad = { dataset: {} as DOMStringMap }
    expect(requestAd(queue, ad)).toBe(true)
    expect(queue).toEqual([{ element: ad }])
    ad.dataset.adsbygoogleStatus = 'done'
    expect(requestAd(queue, ad)).toBe(false)
    expect(queue).toHaveLength(1)
  })
})

describe('firstInteraction', () => {
  it('waits for a person, once per target', async () => {
    const target = new EventTarget()
    let done = false
    const waiting = firstInteraction(target).then(() => {
      done = true
    })
    await Promise.resolve()
    expect(done).toBe(false)
    expect(firstInteraction(target)).toBe(firstInteraction(target))
    target.dispatchEvent(new Event(INTERACTIONS[0]))
    await waiting
    expect(done).toBe(true)
  })
})

it('isAutomated reads navigator.webdriver', () => {
  expect(isAutomated({ webdriver: true })).toBe(true)
  expect(isAutomated({ webdriver: false })).toBe(false)
  expect(isAutomated(undefined)).toBe(false)
})

/** Runs the scheduled checks by hand, so the test controls time; counts what was scheduled. */
function clock() {
  const queue: Array<() => void> = []
  return {
    later: (fn: () => void) => queue.push(fn),
    tick: (n = 1) => Array.from({ length: n }, () => queue.shift()?.()),
    get scheduled() {
      return queue.length
    },
  }
}

async function settled(promise: Promise<void>) {
  let done = false
  void promise.then(() => (done = true))
  await Promise.resolve()
  await Promise.resolve()
  return done
}

describe('waitForConsent', () => {
  it('waits for the visitor to answer the consent message, then settles', async () => {
    let listener: Parameters<TcfApi>[2] = () => {}
    const api: TcfApi = (_command, _version, callback) => (listener = callback)
    const promise = waitForConsent(() => api, clock().later)
    listener({ gdprApplies: true, eventStatus: 'cmpuishown' }, true)
    expect(await settled(promise)).toBe(false)
    listener({ gdprApplies: true, eventStatus: 'useractioncomplete' }, true)
    expect(await settled(promise)).toBe(true)
  })

  it('settles at once on an answer from an earlier visit', async () => {
    const api: TcfApi = (_command, _version, callback) => callback({ gdprApplies: true, eventStatus: 'tcloaded' }, true)
    expect(await settled(waitForConsent(() => api, clock().later))).toBe(true)
  })

  it('fills at once outside the EEA, UK and Switzerland (gdprApplies false), with no 4 s wait', async () => {
    const time = clock()
    const api: TcfApi = (_command, _version, callback) => callback({ gdprApplies: false, eventStatus: 'cmpuishown' }, true)
    expect(await settled(waitForConsent(() => api, time.later))).toBe(true)
    expect(time.scheduled).toBe(0)
  })

  it('goes ahead when no TCF API appears within 4 s of the script loading', async () => {
    const time = clock()
    const promise = waitForConsent(() => undefined, time.later)
    time.tick(15)
    expect(await settled(promise)).toBe(false)
    time.tick()
    expect(await settled(promise)).toBe(true)
  })

  it('uses a TCF API that turns up while waiting', async () => {
    const time = clock()
    let api: TcfApi | undefined = undefined
    const promise = waitForConsent(() => api, time.later)
    time.tick(3)
    api = (_command, _version, callback) => callback({ gdprApplies: true, eventStatus: 'tcloaded' }, true)
    time.tick()
    expect(await settled(promise)).toBe(true)
  })
})
