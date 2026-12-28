import test from 'node:test'
import assert from 'node:assert/strict'
import { currentRequest, visibleState } from '../src/request-state.js'

test('selecting an employee must not render the previous empty response', () => {
  const old = { key: currentRequest([], 0), data: [] }
  const key = currentRequest(['/employees/1'], 0)
  assert.deepEqual(visibleState(old, key), { loading: true })
  const next = { key, data: [{ assets: [] }] }
  assert.equal(visibleState(next, key), next)
})

test('refreshes and changed search inputs discard stale errors and data', () => {
  const key = currentRequest(['/employees?search=E101'], 0)
  const old = { key, error: 'Earlier request failed.' }
  assert.deepEqual(visibleState(old, currentRequest(['/employees?search=E102'], 0)), { loading: true })
  assert.deepEqual(visibleState(old, currentRequest(['/employees?search=E101'], 1)), { loading: true })
})
