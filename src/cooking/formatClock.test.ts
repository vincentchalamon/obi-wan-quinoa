import { expect, test } from 'vitest'
import { formatClock } from './formatClock'

test.each([
  [0, '00:00'],
  [59, '00:59'],
  [320, '05:20'],
  [3599, '59:59'],
  [3600, '1\u00a0h\u00a000'],
  [6000, '1\u00a0h\u00a040'],
])('%i secondes : %s', (seconds, text) => {
  expect(formatClock(seconds)).toBe(text)
})
