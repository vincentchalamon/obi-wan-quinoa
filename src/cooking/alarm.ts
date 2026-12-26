import alarmUrl from '../../android/app/src/main/res/raw/alarm.mp3'
import { isPwa } from '../app/pwa'
import { clock } from './clock'
import { secondsLeft } from './cooking'
import { permission } from './notifications'
import { cooking } from './state'

const RINGS_FOR = 30_000

/** La sonnerie vient de la notification Android. La page ne sonne que si les notifications sont refusées. */
export function setUpAlarm() {
  const audio = new Audio(alarmUrl)
  audio.loop = true
  // Safari n'autorise un son hors d'un geste que s'il a été chargé pendant un geste.
  if (isPwa) document.addEventListener('click', () => audio.load(), { once: true })
  let stopClock: (() => void) | undefined

  function update() {
    const now = Date.now()
    const { timers } = cooking.get()
    const active = timers.filter(({ pausedAt, endsAt }) => pausedAt === undefined && endsAt + RINGS_FOR > now)

    if (active.length > 0) {
      stopClock ??= clock.subscribe(update)
    } else {
      stopClock?.()
      stopClock = undefined
    }

    const ringing = permission.get() !== 'granted' && active.some((timer) => secondsLeft(timer, now) === 0)
    if (ringing && audio.paused) {
      // Dans un navigateur, refusé jusqu'au premier geste : nouvel essai à chaque tic.
      audio.play().catch(() => {})
    } else if (!ringing && !audio.paused) {
      audio.pause()
      audio.currentTime = 0
    }
  }

  cooking.subscribe(update)
  update()
}
