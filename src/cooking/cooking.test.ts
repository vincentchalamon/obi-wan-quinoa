import { describe, expect, test } from 'vitest'
import type { Cooking } from './cooking'
import * as c from './cooking'

const NOW = 1_800_000_000_000
const HOUR = 3_600_000
const empty: Cooking = { sessions: {}, timers: [] }
const rest = { recipeId: 'pancakes', recipeTitle: 'Pancakes', step: 3, text: 'Laisser reposer.', total: 900 }

/** Raccourci : le temps restant du premier minuteur. */
const left = (state: Cooking, now: number) => {
  const [timer] = state.timers
  return timer && c.secondsLeft(timer, now)
}

describe('minuteurs', () => {
  test("le temps restant suit l'horloge, pas les tics", () => {
    const state = c.startTimer(empty, rest, NOW)
    expect(left(state, NOW)).toBe(900)
    expect(left(state, NOW + 500)).toBe(900)
    expect(left(state, NOW + 1000)).toBe(899)
    expect(left(state, NOW + HOUR)).toBe(0)
    // L'affichage peut avoir un quart de seconde de retard : jamais plus que la durée.
    expect(left(state, NOW - 200)).toBe(900)
  })

  test('la pause arrête le temps, la reprise le rend', () => {
    const paused = c.togglePause(c.startTimer(empty, rest, NOW), idOf(NOW), NOW + 60_000)
    expect(left(paused, NOW + HOUR)).toBe(840)
    const resumed = c.togglePause(paused, idOf(NOW), NOW + HOUR)
    expect(left(resumed, NOW + HOUR)).toBe(840)
    expect(left(resumed, NOW + HOUR + 40_000)).toBe(800)
  })

  test('relancer une étape remplace son minuteur, pas ceux des autres', () => {
    const other = c.startTimer(c.startTimer(empty, rest, NOW), { ...rest, step: 4, total: 120 }, NOW + 1000)
    const restarted = c.startTimer(other, rest, NOW + 5000)
    expect(restarted.timers.map(({ step }) => step)).toEqual([4, 3])
    expect(c.findTimer(restarted, 'pancakes', 3)?.endsAt).toBe(NOW + 905_000)
  })

  test('une minute de plus, puis arrêt', () => {
    const over = c.startTimer(empty, rest, NOW)
    const later = NOW + 1000 * 1000
    const more = c.addMinute(over, idOf(NOW), later)
    expect(left(more, later + 10_000)).toBe(50)
    expect(more.timers[0]?.total).toBe(60)
    expect(c.removeTimer(more, idOf(NOW)).timers).toEqual([])
  })

  test('un arrêt annulé rend le minuteur, temps écoulé compris', () => {
    const started = c.startTimer(empty, rest, NOW)
    const [timer] = started.timers
    const stopped = c.removeTimer(started, idOf(NOW))
    expect(stopped.timers).toEqual([])
    expect(timer && left(c.restoreTimer(stopped, timer), NOW + 60_000)).toBe(840)
  })

  test("une pause arrivée après la fin n'a pas d'effet", () => {
    const over = c.startTimer(empty, rest, NOW)
    expect(c.togglePause(over, idOf(NOW), NOW + 900_100)).toEqual(over)
  })

  test.each([
    [900, 60, true],
    [900, 61, false],
    [120, 24, true],
    [120, 25, false],
    [120, 0, false],
  ])('durée %d s, reste %d s : bientôt fini = %s', (total, remaining, expected) => {
    const [timer] = c.startTimer(empty, { ...rest, total }, NOW).timers
    expect(timer && c.isEnding(timer, NOW + (total - remaining) * 1000)).toBe(expected)
  })

  const idOf = (now: number) => Math.floor(now / 100) % 2 ** 31
})

describe('progression', () => {
  const at = (state: Cooking) => {
    const session = state.sessions.pancakes
    return session && { step: session.step, back: session.back, done: session.done }
  }
  const advance = (state: Cooking, times: number) => {
    let result = state
    for (let i = 0; i < times; i++) result = c.next(result, 'pancakes', NOW)
    return result
  }

  test(`"Suivante" marque l'étape comme faite`, () => {
    expect(at(advance(empty, 2))).toEqual({ step: 2, back: undefined, done: [0, 1] })
  })

  test('regarder la fin de la recette ne coche rien', () => {
    expect(at(c.jump(advance(empty, 1), 'pancakes', 6, NOW))).toEqual({ step: 6, back: undefined, done: [0] })
  })

  test("un détour garde l'étape de départ, même à travers plusieurs sauts", () => {
    const detour = c.jump(advance(empty, 5), 'pancakes', 3, NOW)
    expect(at(detour)).toMatchObject({ step: 3, back: 5 })
    expect(at(c.jump(detour, 'pancakes', 1, NOW))).toMatchObject({ step: 1, back: 5 })
    expect(at(c.move(detour, 'pancakes', 4, NOW))).toMatchObject({ step: 4, back: 5 })
    expect(at(c.move(detour, 'pancakes', 5, NOW))).toMatchObject({ step: 5, back: undefined })
  })

  test('terminer efface la progression, pas les minuteurs', () => {
    const state = c.finish(c.startTimer(advance(empty, 3), rest, NOW), 'pancakes')
    expect(state.sessions).toEqual({})
    expect(state.timers).toHaveLength(1)
  })

  test("abandonner arrête aussi ses minuteurs, et l'annulation ne touche pas aux autres recettes", () => {
    const curry = { ...rest, recipeId: 'curry' }
    const before = c.startTimer(c.startTimer(advance(empty, 3), rest, NOW), curry, NOW + 1000)
    const abandoned = c.abandon(before, 'pancakes')
    expect(abandoned.sessions).toEqual({})
    expect(abandoned.timers.map(({ recipeId }) => recipeId)).toEqual(['curry'])

    const later = c.next({ ...abandoned, timers: [] }, 'curry', NOW)
    const restored = c.restore(later, 'pancakes', before)
    expect(at(restored)).toEqual({ step: 3, back: undefined, done: [0, 1, 2] })
    expect(restored.sessions).toHaveProperty('curry')
    expect(restored.timers.map(({ recipeId }) => recipeId)).toEqual(['pancakes'])
  })
})

describe('expiration', () => {
  const cookingAt = (now: number) => c.next(empty, 'pancakes', now)

  test('la progression est oubliée après 12 h', () => {
    expect(c.prune(cookingAt(NOW), NOW + 11 * HOUR).sessions).toHaveProperty('pancakes')
    expect(c.prune(cookingAt(NOW), NOW + 13 * HOUR)).toEqual(empty)
  })

  test('un minuteur qui tourne la garde', () => {
    const state = c.startTimer(cookingAt(NOW), { ...rest, total: 24 * 3600 }, NOW)
    expect(c.prune(state, NOW + 13 * HOUR)).toEqual(state)
  })

  test('chaque action repousse cette limite', () => {
    const later = c.next(cookingAt(NOW), 'pancakes', NOW + 11 * HOUR)
    expect(c.prune(later, NOW + 13 * HOUR)).toEqual(later)
  })

  test('un minuteur en pause survit à la fin de la recette', () => {
    const started = c.startTimer(cookingAt(NOW), rest, NOW)
    const paused = c.togglePause(started, started.timers[0]?.id ?? 0, NOW + 1000)
    expect(c.prune(c.finish(paused, 'pancakes'), NOW + HOUR).timers).toHaveLength(1)
  })

  test('un minuteur en pause ou terminé depuis longtemps ne la garde pas', () => {
    const started = c.startTimer(cookingAt(NOW), rest, NOW)
    expect(c.prune(started, NOW + 13 * HOUR)).toEqual(empty)
    const paused = c.togglePause(started, started.timers[0]?.id ?? 0, NOW + 1000)
    expect(c.prune(paused, NOW + 13 * HOUR)).toEqual(empty)
  })
})
