import { expect, test } from 'bun:test'
import { scrubEvent } from './error-scrub'

test('a report keeps which query failed, not the values it was asked with', () => {
  const event = {
    exception: { values: [{ value: 'Failed query: insert into "user" values (?)\nparams: maria@example.com' }, { value: 'boom' }] },
  }
  expect(scrubEvent(event).exception.values).toEqual([{ value: 'Failed query: insert into "user" values (?)' }, { value: 'boom' }])
})
