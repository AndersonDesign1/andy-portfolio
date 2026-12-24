const DECEMBER = 11;

/**
 * December, by the visitor's own clock: gone by itself on New Year's Day,
 * and back the next year.
 */
export const isFestive = (now: Date) => now.getMonth() === DECEMBER;
