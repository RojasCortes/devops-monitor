const DAY = 86_400_000

/** Daily totals use UTC days, so they mean the same for everyone. They are stored as midnight. */
export const startOfDay = (instant: Date) => new Date(Math.floor(instant.getTime() / DAY) * DAY)
export const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY)
export const toDay = (date: Date) => date.toISOString().slice(0, 10)
