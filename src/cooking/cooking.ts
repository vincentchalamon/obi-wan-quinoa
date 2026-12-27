/** Où on en est dans une recette. Les étapes sont numérotées à partir de 0. */
export type Session = {
  step: number
  /** Étape à laquelle revenir après un détour par une étape précédente. */
  back?: number
  done: number[]
  servings?: number
  updatedAt: number
}

export type Timer = {
  /** Sert aussi d'identifiant à la notification Android : un entier sur 32 bits. */
  id: number
  recipeId: string
  recipeTitle: string
  step: number
  text: string
  /** En secondes. */
  total: number
  /** Le temps restant se calcule depuis cette heure : ni veille ni rechargement ne le décalent. */
  endsAt: number
  pausedAt?: number
}

export type Cooking = { sessions: Record<string, Session>; timers: Timer[] }

const EXPIRES_AFTER = 12 * 3600 * 1000

// Minuteurs

export function secondsLeft({ endsAt, pausedAt, total }: Timer, now: number): number {
  return Math.min(total, Math.max(0, Math.ceil((endsAt - (pausedAt ?? now)) / 1000)))
}

/** Dernier cinquième de la durée, une minute au plus. */
export function isEnding(timer: Timer, now: number): boolean {
  const left = secondsLeft(timer, now)
  return left > 0 && left <= Math.min(60, timer.total / 5)
}

export function findTimer({ timers }: Cooking, recipeId: string, step: number): Timer | undefined {
  return timers.find((timer) => timer.recipeId === recipeId && timer.step === step)
}

export function startTimer(state: Cooking, timer: Omit<Timer, 'id' | 'endsAt'>, now: number): Cooking {
  const others = state.timers.filter(
    (other) => other.recipeId !== timer.recipeId || other.step !== timer.step,
  )
  const id = Math.floor(now / 100) % 2 ** 31
  return { ...state, timers: [...others, { ...timer, id, endsAt: now + timer.total * 1000 }] }
}

export function togglePause(state: Cooking, id: number, now: number): Cooking {
  return updateTimer(state, id, ({ pausedAt, ...timer }) => {
    if (pausedAt !== undefined) return { ...timer, endsAt: timer.endsAt + now - pausedAt }
    // Terminé avant que l'écran l'affiche : trop tard pour une pause.
    return timer.endsAt <= now ? timer : { ...timer, pausedAt: now }
  })
}

export function addMinute(state: Cooking, id: number, now: number): Cooking {
  return updateTimer(state, id, ({ pausedAt: _, ...timer }) => ({
    ...timer,
    total: 60,
    endsAt: now + 60_000,
  }))
}

export function removeTimer(state: Cooking, id: number): Cooking {
  return { ...state, timers: state.timers.filter((timer) => timer.id !== id) }
}

/**
 * Annule un arrêt. L'heure de fin n'a pas changé : le minuteur continue comme si de rien
 * n'était, et il est terminé si son heure est passée.
 */
export function restoreTimer(state: Cooking, timer: Timer): Cooking {
  return { ...state, timers: [...state.timers, timer] }
}

function updateTimer(state: Cooking, id: number, update: (timer: Timer) => Timer): Cooking {
  return { ...state, timers: state.timers.map((timer) => (timer.id === id ? update(timer) : timer)) }
}

// Progression

/** Étape voisine. Atteindre l'étape de départ termine le détour. */
export function move(state: Cooking, recipeId: string, step: number, now: number): Cooking {
  return updateSession(state, recipeId, now, (session) => ({
    ...session,
    step,
    back: session.back !== undefined && step < session.back ? session.back : undefined,
  }))
}

/** Seul "Suivante" marque une étape comme faite. */
export function next(state: Cooking, recipeId: string, now: number): Cooking {
  const { step, done } = state.sessions[recipeId] ?? { step: 0, done: [] }
  const moved = move(state, recipeId, step + 1, now)
  return updateSession(moved, recipeId, now, (session) => ({
    ...session,
    done: [...new Set([...done, step])],
  }))
}

/** Saut depuis la liste des étapes ou un minuteur. Vers l'arrière, on retient d'où l'on vient. */
export function jump(state: Cooking, recipeId: string, step: number, now: number): Cooking {
  return updateSession(state, recipeId, now, (session) => {
    const from = session.back ?? session.step
    return { ...session, step, back: from > step ? from : undefined }
  })
}

export function setServings(state: Cooking, recipeId: string, servings: number, now: number): Cooking {
  return updateSession(state, recipeId, now, (session) => ({ ...session, servings }))
}

/** Efface la progression. Les minuteurs continuent : un gâteau peut encore refroidir. */
export function finish(state: Cooking, recipeId: string): Cooking {
  const { [recipeId]: _, ...sessions } = state.sessions
  return { ...state, sessions }
}

/** Contrairement à "Terminer", arrête aussi les minuteurs de la recette. */
export function abandon(state: Cooking, recipeId: string): Cooking {
  const { sessions } = finish(state, recipeId)
  return { sessions, timers: state.timers.filter((timer) => timer.recipeId !== recipeId) }
}

/** Annule un abandon. `before` : l'état d'avant, dont seule cette recette est reprise. */
export function restore(state: Cooking, recipeId: string, before: Cooking): Cooking {
  const sessions = { ...state.sessions, ...pick(before.sessions, recipeId) }
  // Elle retrouve sa place parmi les autres.
  const order = [...new Set([...Object.keys(before.sessions), ...Object.keys(sessions)])]
  return {
    sessions: Object.assign({}, ...order.map((id) => pick(sessions, id))),
    timers: [...state.timers, ...before.timers.filter((timer) => timer.recipeId === recipeId)],
  }
}

function pick(sessions: Cooking['sessions'], id: string): Cooking['sessions'] {
  const { [id]: session } = sessions
  return session ? { [id]: session } : {}
}

function updateSession(
  state: Cooking,
  recipeId: string,
  now: number,
  update: (session: Session) => Session,
): Cooking {
  const session = state.sessions[recipeId] ?? { step: 0, done: [], updatedAt: now }
  return { ...state, sessions: { ...state.sessions, [recipeId]: { ...update(session), updatedAt: now } } }
}

/**
 * Recette modifiée : la progression et les minuteurs suivent leur étape. `origins[n]` : l'ancienne place de l'étape n,
 * absente si elle est nouvelle. Le minuteur d'une étape supprimée s'arrête.
 */
export function followSteps(
  state: Cooking,
  { id, title, texts }: { id: string; title: string; texts: string[] },
  origins: (number | undefined)[],
): Cooking {
  const find = (step: number) => origins.flatMap((origin, place) => (origin === step ? place : []))
  /** Une étape supprimée laisse sa place à la suivante. */
  const findNext = (step: number) => {
    const place = origins.findIndex((origin) => origin !== undefined && origin >= step)
    return place < 0 ? Math.max(0, texts.length - 1) : place
  }
  const timers = state.timers.flatMap((timer) =>
    timer.recipeId === id
      ? find(timer.step).map((step) => ({ ...timer, step, recipeTitle: title, text: texts[step] ?? '' }))
      : timer,
  )
  const session = state.sessions[id]
  if (!session) return { ...state, timers }
  const step = findNext(session.step)
  const back = session.back === undefined ? undefined : findNext(session.back)
  const followed = {
    ...session,
    step,
    back: back !== undefined && back > step ? back : undefined,
    done: session.done.flatMap(find),
  }
  return { sessions: { ...state.sessions, [id]: followed }, timers }
}

/** Oublie ce qui date de plus de 12 h : dernière action pour une recette, fin ou pause pour un minuteur. */
export function prune(state: Cooking, now: number): Cooking {
  const isActive = ({ pausedAt, endsAt }: Timer) => (pausedAt ?? endsAt) > now - EXPIRES_AFTER
  const isRecent = (id: string) => now - (state.sessions[id]?.updatedAt ?? 0) < EXPIRES_AFTER
  const kept = Object.entries(state.sessions).filter(
    ([id]) => isRecent(id) || state.timers.some((timer) => timer.recipeId === id && isActive(timer)),
  )
  return {
    sessions: Object.fromEntries(kept),
    timers: state.timers.filter((timer) => isActive(timer) || isRecent(timer.recipeId)),
  }
}
