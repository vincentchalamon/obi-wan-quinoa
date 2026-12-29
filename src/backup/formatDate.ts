const DATE = new Intl.DateTimeFormat('fr', { dateStyle: 'long' })

/** "29 décembre 2026" */
export const formatDate = (time: number) => DATE.format(time)
