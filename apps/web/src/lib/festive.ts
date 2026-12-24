const DECEMBER = 11;

/** December, plus New Year's Day. It comes back by itself every year. */
export const isFestive = (now: Date) =>
  now.getMonth() === DECEMBER || (now.getMonth() === 0 && now.getDate() === 1);
