import { expect, test } from 'vitest'
import { formatDuration, formatPercent } from './format'

test('never rounds up to 100%', () => {
  expect([1, 0.99999, 0.999, 0.9995, 0].map((share) => formatPercent(share, 'en'))).toEqual(['100%', '99.99%', '99.9%', '99.95%', '0%'])
})

test('writes durations for people', () => {
  const after = (seconds: number) => formatDuration(new Date(0).toISOString(), new Date(seconds * 1000).toISOString())
  expect([5, 60, 95, 840, 3600, 8100, 86_400, 100_000].map(after)).toEqual(['5 s', '1 min', '1 min 35 s', '14 min', '1 h', '2 h 15 min', '1 d', '1 d 3 h'])
})
