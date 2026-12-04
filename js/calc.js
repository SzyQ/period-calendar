// Cycle calculator maths. Pure functions on calendar dates (UTC, no time zones, no DST),
// shared by the browser and the node tests. The rules mirror the app's estimate:
// ovulation = next period - luteal phase; fertile window = 4 days before to 2 days after ovulation.

export const DEFAULTS = Object.freeze({ cycleLength: 28, periodLength: 5, lutealPhase: 14 });
export const LIMITS = Object.freeze({ cycleMin: 20, cycleMax: 60, periodMin: 1, periodMax: 10, lutealMin: 10, lutealMax: 16 });
const DAY = 86400000;

/** A date is {y, m, d} with m 1-12. Returns null when the text is not a real calendar date. */
export function parseISO(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text).trim());
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return { y, m, d };
}

const toMs = ({ y, m, d }) => Date.UTC(y, m - 1, d);
const fromMs = (ms) => {
  const date = new Date(ms);
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
};

export const addDays = (date, n) => fromMs(toMs(date) + n * DAY);
export const diffDays = (a, b) => Math.round((toMs(a) - toMs(b)) / DAY);
export const compare = (a, b) => toMs(a) - toMs(b);
export const sameDay = (a, b) => compare(a, b) === 0;
export const formatISO = ({ y, m, d }) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Weekday of a date, 0 = Sunday. */
export const weekday = (date) => new Date(toMs(date)).getUTCDay();

/** Checks the inputs; returns the list of problems (empty when fine). */
export function validate({ cycleLength, periodLength, lutealPhase }) {
  const problems = [];
  const bad = (v, min, max) => !Number.isInteger(v) || v < min || v > max;
  if (bad(cycleLength, LIMITS.cycleMin, LIMITS.cycleMax)) problems.push('cycleLength');
  if (bad(periodLength, LIMITS.periodMin, LIMITS.periodMax)) problems.push('periodLength');
  if (bad(lutealPhase, LIMITS.lutealMin, LIMITS.lutealMax)) problems.push('lutealPhase');
  return problems;
}

/**
 * Estimated cycles from the last period start. Cycle i starts on lastPeriodStart + i * cycleLength
 * and has its estimated ovulation `lutealPhase` days before the next cycle starts.
 */
export function predictCycles({ lastPeriodStart, cycleLength = DEFAULTS.cycleLength, periodLength = DEFAULTS.periodLength, lutealPhase = DEFAULTS.lutealPhase, count = 6 }) {
  const cycles = [];
  for (let i = 0; i < count; i++) {
    const periodStart = addDays(lastPeriodStart, i * cycleLength);
    const nextPeriodStart = addDays(periodStart, cycleLength);
    const ovulation = addDays(nextPeriodStart, -lutealPhase);
    cycles.push({
      periodStart,
      periodEnd: addDays(periodStart, periodLength - 1),
      ovulation,
      fertileStart: addDays(ovulation, -4),
      fertileEnd: addDays(ovulation, 2),
      nextPeriodStart,
    });
  }
  return cycles;
}

/** 'period' | 'ovulation' | 'fertile' | 'none' for one day (a period day wins over a fertile one). */
export function dayType(date, cycles) {
  for (const c of cycles) {
    if (compare(date, c.periodStart) >= 0 && compare(date, c.periodEnd) <= 0) return 'period';
    if (sameDay(date, c.ovulation)) return 'ovulation';
    if (compare(date, c.fertileStart) >= 0 && compare(date, c.fertileEnd) <= 0) return 'fertile';
  }
  return 'none';
}

/** Cycle day (1 = first day of the period) of `date` in the repeating cycle, or null before the last period. */
export function cycleDay(date, lastPeriodStart, cycleLength) {
  const since = diffDays(date, lastPeriodStart);
  return since < 0 ? null : (since % cycleLength) + 1;
}

/** The weeks of a month as arrays of 7 cells (a date, or null outside the month). weekStart: 0 = Sunday, 1 = Monday. */
export function monthGrid(y, m, weekStart = 1) {
  const first = { y, m, d: 1 };
  const lead = (weekday(first) - weekStart + 7) % 7;
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= daysInMonth(y, m); d++) cells.push({ y, m, d });
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
