/** "05:20" ; à partir d'une heure, "1 h 40". */
export function formatClock(seconds: number): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)}\u00a0h\u00a0${pad(Math.floor((seconds % 3600) / 60))}`
    : `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
}
