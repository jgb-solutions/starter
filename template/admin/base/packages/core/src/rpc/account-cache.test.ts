import { expect, it } from 'bun:test'
import { RPC_EDGE_SECONDS } from './cache'

it('never lists a per-person procedure (account.*, admin.*) as cacheable', () => {
  expect(Object.keys(RPC_EDGE_SECONDS).filter((path) => /^(account|admin)\./.test(path))).toEqual([])
})
