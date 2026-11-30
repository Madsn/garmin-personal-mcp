import { addDays } from "../dates";
import { type Activity, dayOf, mondayOf, seconds, sessionSeconds, weekIndex } from "./calc";

/**
 * Training and recovery numbers that the widgets share. Pure functions; the dashboard labels every
 * estimate as one where it shows it.
 */

export interface Zones {
  maxHR?: number;
  /** The lower bound of zones 1-5. */
  floors: number[];
}

/** The default zones of Garmin's zone list (the first entry when none is the default). */
export function zonesOf(raw: unknown): Zones {
  const list = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  const z = list.find((x) => x?.sport === "DEFAULT") ?? list[0];
  if (!z) return { floors: [] };
  const floors = [1, 2, 3, 4, 5]
    .map((n) => z[`zone${n}Floor`])
    .filter((v): v is number => typeof v === "number");
  return {
    ...(typeof z.maxHeartRateUsed === "number" ? { maxHR: z.maxHeartRateUsed } : {}),
    floors,
  };
}

/** Garmin's training load; only without it, moving minutes x avg HR / max HR, as an estimate. */
export function loadOf(
  a: Activity,
  maxHR: number | undefined,
): { value: number; estimate: boolean } | undefined {
  if (typeof a.trainingLoad === "number") return { value: a.trainingLoad, estimate: false };
  const minutes = seconds(a.duration) / 60;
  if (typeof a.avgHR === "number" && maxHR && minutes > 0) {
    return { value: (minutes * a.avgHR) / maxHR, estimate: true };
  }
  return undefined;
}

/** The load of each day from..to (yyyy-MM-dd); a rest day is 0. */
export function dailyLoads(acts: Activity[], from: string, to: string, maxHR?: number): number[] {
  const byDay = new Map<string, number>();
  for (const a of acts) {
    const d = dayOf(a);
    if (d && d >= from && d <= to)
      byDay.set(d, (byDay.get(d) ?? 0) + (loadOf(a, maxHR)?.value ?? 0));
  }
  const out: number[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(byDay.get(d) ?? 0);
  return out;
}

/**
 * The load of the 7 days that end on `day`, against the weekly average of the 28 days that end on it.
 * With `dataStart` (the first day of the data): no chronic load and no ratio when the data starts
 * after the first of the 28 days, because the days before it would count as rest.
 */
export function loadRatio(acts: Activity[], day: string, maxHR?: number, dataStart?: string) {
  const sum = (n: number) =>
    dailyLoads(acts, addDays(day, -(n - 1)), day, maxHR).reduce((s, v) => s + v, 0);
  const acute = sum(7);
  if (dataStart !== undefined && addDays(day, -27) < dataStart) {
    return { acute, chronic: null, ratio: null };
  }
  const chronic = sum(28) / 4;
  return { acute, chronic, ratio: chronic > 0 ? acute / chronic : null };
}

/** The change in % of each value against the one before; null for the first, after a 0, and for a gap and the value after it. */
export function ramp(values: (number | null)[]): (number | null)[] {
  return values.map((v, i) => {
    const before = i > 0 ? values[i - 1] : null;
    return v !== null && before !== null && before > 0 ? change(v, before) : null;
  });
}

/** Foster's monotony (mean / SD of the daily loads) and strain (week load x monotony) of 7 days. */
export function monotony(daily: number[]) {
  const weekLoad = daily.reduce((s, v) => s + v, 0);
  const m = mean(daily);
  const s = sd(daily);
  // equal loads such as 33.3 leave a deviation of rounding noise: it counts only over 1e-9 of the mean
  // (a mean of 0 has a deviation of 0, so `0 > 0` stays false)
  const value = m !== null && s !== null && s > 1e-9 * m ? m / s : null;
  return { weekLoad, monotony: value, strain: value === null ? null : weekLoad * value };
}

/**
 * The page's Load safety: the weekly load (null for a week whose sessions have no load), its ramp in %
 * against the week before (flagged above 10%), and the monotony and strain of the 7 days that end on
 * `end`. A last week that `end` cuts before its Sunday is in progress and has no ramp. `unknown`: the 7
 * days have sessions and none of them has a load. `weekMonotony` and `weekStrain`: the same numbers for
 * each Monday-Sunday week; null for a week in progress, a week that starts before `dataStart`, and a
 * week whose loads have no spread (no session, or no session with a load).
 */
export function loadSafety(
  acts: Activity[],
  weeks: string[],
  end: string,
  maxHR?: number,
  dataStart?: string,
) {
  const load = weeklyKnown(acts, weeks, (a) => loadOf(a, maxHR)?.value);
  const rampPct = ramp(load);
  const inProgress =
    new Date(`${end}T00:00:00Z`).getUTCDay() !== 0 && weeks.at(-1) === mondayOf(end);
  if (inProgress) rampPct[rampPct.length - 1] = null;
  const from = addDays(end, -6);
  const days = acts.filter((a) => {
    const d = dayOf(a);
    return d !== undefined && d >= from && d <= end;
  });
  // days still to come, or days before the data, would read as rest
  const byWeek = weeks.map((monday, i) =>
    (inProgress && i === weeks.length - 1) || (dataStart !== undefined && monday < dataStart)
      ? { monotony: null, strain: null }
      : monotony(dailyLoads(acts, monday, addDays(monday, 6), maxHR)),
  );
  return {
    load,
    ramp: rampPct,
    flagged: rampPct.map((r) => r !== null && r > 10),
    ...monotony(dailyLoads(acts, from, end, maxHR)),
    unknown: days.length > 0 && !days.some((a) => loadOf(a, maxHR)),
    weekMonotony: byWeek.map((w) => w.monotony),
    weekStrain: byWeek.map((w) => w.strain),
  };
}

/**
 * Fitness (42-day) and fatigue (7-day) as exponential averages of the daily loads, from 0 on the first
 * day. Form is the fitness minus the fatigue of the day before: how fresh the day starts.
 */
export function fitnessFatigue(daily: number[]) {
  const fitness: number[] = [];
  const fatigue: number[] = [];
  let ctl = 0;
  let atl = 0;
  for (const load of daily) {
    ctl += (load - ctl) / 42;
    atl += (load - atl) / 7;
    fitness.push(ctl);
    fatigue.push(atl);
  }
  const form = daily.map((_, i) => (i === 0 ? 0 : fitness[i - 1] - fatigue[i - 1]));
  return { fitness, fatigue, form };
}

/**
 * Fitness, fatigue and form of each day from..to; null when no activity has a load. The days from the
 * first activity before `from` warm the averages up, so fitness does not start at 0; `warmupDays`
 * counts them.
 */
export function fitnessFatigueFrom(acts: Activity[], from: string, to: string, maxHR?: number) {
  if (acts.every((a) => !loadOf(a, maxHR))) return null;
  const first = acts
    .map(dayOf)
    .filter((d): d is string => d !== undefined)
    .toSorted()[0];
  const start = first < from ? first : from;
  const all = fitnessFatigue(dailyLoads(acts, start, to, maxHR));
  const warmupDays = (Date.parse(from) - Date.parse(start)) / 86_400_000;
  return {
    fitness: all.fitness.slice(warmupDays),
    fatigue: all.fatigue.slice(warmupDays),
    form: all.form.slice(warmupDays),
    warmupDays,
  };
}

export function mean(values: number[]): number | null {
  return values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

/** The population standard deviation. */
export function sd(values: number[]): number | null {
  const m = mean(values);
  if (m === null) return null;
  return Math.sqrt(values.reduce((s, v) => s + (v - m) ** 2, 0) / values.length);
}

/** The mean of the last `n` values (up to and with each one), without the missing ones. */
export function rolling(values: (number | null | undefined)[], n: number): (number | null)[] {
  return values.map((_, i) =>
    mean(
      values.slice(Math.max(0, i - n + 1), i + 1).filter((v): v is number => typeof v === "number"),
    ),
  );
}

/** The change from `before` to `now` in %; null without a base. */
export function change(now: number, before: number): number | null {
  return before > 0 ? ((now - before) / before) * 100 : null;
}

export interface Totals {
  sessions: number;
  km: number;
  seconds: number;
  load: number;
  /** How many of the sessions have a load. */
  loadKnown: number;
}

/** Sessions, km, time and load of `acts`; `loadKnown` counts the sessions with a load. */
export function totalsOf(acts: Activity[], maxHR?: number): Totals {
  return acts.reduce<Totals>(
    (t, a) => {
      const l = loadOf(a, maxHR);
      return {
        sessions: t.sessions + 1,
        km: t.km + (typeof a.km === "number" ? a.km : 0),
        seconds: t.seconds + sessionSeconds(a),
        load: t.load + (l?.value ?? 0),
        loadKnown: t.loadKnown + (l ? 1 : 0),
      };
    },
    { sessions: 0, km: 0, seconds: 0, load: 0, loadKnown: 0 },
  );
}

/**
 * The last 7 days against the mean week of the 4 before them. Null when the base is empty or starts
 * before the data: part of 4 weeks divided by 4 reads as a rise.
 */
export function fourWeekChange(
  now: number,
  before: number,
  end: string,
  dataStart?: string,
): number | null {
  const whole = !dataStart || addDays(end, -34) >= dataStart;
  return whole ? change(now, before / 4) : null;
}

/** The colour of a change: better is green, worse is red, no change is grey. */
export function changeClass(
  delta: number | null | undefined,
  higherIsBetter: boolean,
): "good" | "bad" | "same" {
  if (delta === null || delta === undefined || Math.abs(delta) < 0.5) return "same";
  return delta > 0 === higherIsBetter ? "good" : "bad";
}

/** The sum of `value` over the activities of each week (Mondays). */
export function weekly(
  acts: Activity[],
  weeks: string[],
  value: (a: Activity) => number,
): number[] {
  const out = weeks.map(() => 0);
  for (const a of acts) {
    const i = weekIndex(a, weeks);
    if (i >= 0) out[i] += value(a);
  }
  return out;
}

const finite = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** As `weekly`, for a value that a session can lack: a week of sessions without it is null (a gap), and a week without sessions is 0. */
export function weeklyKnown(
  acts: Activity[],
  weeks: string[],
  value: (a: Activity) => number | undefined,
): (number | null)[] {
  const sessions = weekly(acts, weeks, () => 1);
  const lacking = weekly(acts, weeks, (a) => (value(a) === undefined ? 1 : 0));
  return weekly(acts, weeks, (a) => value(a) ?? 0).map((sum, i) =>
    sessions[i] > 0 && lacking[i] === sessions[i] ? null : sum,
  );
}

/** The mean of a recovery field for each week; only days with a value above 0 count, so a week without one is a gap. */
export function weeklyMeans(
  rows: Record<string, unknown>[],
  weeks: string[],
  field: string,
): (number | null)[] {
  return weeks.map((week) => {
    const end = addDays(week, 6);
    const values = rows
      .filter((r) => typeof r.date === "string" && r.date >= week && r.date <= end)
      .map((r) => finite(r[field]))
      .filter((v): v is number => v !== undefined && v > 0);
    const m = mean(values);
    return m === null ? null : Math.round(m * 10) / 10;
  });
}

/** Estimated 1RM (Epley), only for sets of 1 to 12 reps. */
export function epley(kg: number, reps: number): number | undefined {
  return reps >= 1 && reps <= 12 && kg > 0 ? kg * (1 + reps / 30) : undefined;
}

/** A race time at `d2` km from a time `t1` (s) at `d1` km (Riegel). */
export function riegel(t1: number, d1: number, d2: number): number {
  return t1 * (d2 / d1) ** 1.06;
}

const orZero = (v: unknown) => (typeof v === "number" ? v : 0);

export function intensityMinutes(a: Activity): number {
  return orZero(a.moderateMinutes) + 2 * orZero(a.vigorousMinutes);
}

/** The spread (SD, minutes) of bedtimes; a time before noon counts as after midnight. */
export function bedtimeSpread(minutes: number[]): number | null {
  return sd(minutes.map((m) => (m < 720 ? m + 1440 : m)));
}

export interface ReadinessInputs {
  hrvStatus?: string;
  sleepScore?: number;
  rhr?: number;
  rhrAvg?: number;
  ratio?: number | null;
}

/** The "easy" limits of the readiness verdict; the warning signs use the same ones. */
const SLEEP_LOW = 60;
const RHR_HIGH_BPM = 5;

/** The dashboard's own heuristic, not Garmin's readiness. */
export function readiness(x: ReadinessInputs): "easy" | "push" | "normal" | null {
  if (x.hrvStatus === undefined && x.sleepScore === undefined) return null;
  const rhrHigh = x.rhr !== undefined && x.rhrAvg !== undefined && x.rhr >= x.rhrAvg + RHR_HIGH_BPM;
  if (
    x.hrvStatus === "LOW" ||
    (x.sleepScore !== undefined && x.sleepScore < SLEEP_LOW) ||
    rhrHigh
  ) {
    return "easy";
  }
  if (
    x.hrvStatus === "BALANCED" &&
    (x.sleepScore ?? 0) >= 80 &&
    typeof x.ratio === "number" &&
    x.ratio < 1.3
  ) {
    return "push";
  }
  return "normal";
}

/** Fewer values than this make no base and no trend, on any board: one good day would decide it. */
export const MIN_SESSIONS = 3;

/** The mean resting HR of the 7 recovery rows before `index` (rows, not days); none under MIN_SESSIONS values. */
function rhrBase(recovery: Record<string, unknown>[], index: number): number | undefined {
  const before = recovery
    .slice(Math.max(0, index - 7), index)
    .map((r) => finite(r.rhr))
    .filter((v): v is number => v !== undefined);
  return mean(before.length >= MIN_SESSIONS ? before : []) ?? undefined;
}

/**
 * The readiness inputs as the page reads them, with the dates of their rows, and the verdict: the last
 * HRV row and the last recovery row of any date, and the mean resting HR of the 7 rows before the last
 * (none with under MIN_SESSIONS values).
 */
export function readinessOf(
  hrv: Record<string, unknown>[],
  recovery: Record<string, unknown>[],
  ratio: number | null,
) {
  const night = hrv.at(-1);
  const today = recovery.at(-1);
  const inputs: ReadinessInputs = {
    hrvStatus: typeof night?.status === "string" ? night.status : undefined,
    sleepScore: finite(today?.sleepScore),
    rhr: finite(today?.rhr),
    rhrAvg: rhrBase(recovery, recovery.length - 1),
    ratio,
  };
  return {
    verdict: readiness(inputs),
    ...inputs,
    hrvDate: typeof night?.date === "string" ? night.date : undefined,
    recoveryDate: typeof today?.date === "string" ? today.date : undefined,
  };
}

/** The days that signDays gives, up to the newest one. */
export const SIGN_WINDOW = 14;

/** One calendar day of the warning signs: the values behind each signal, and the signals. */
export interface SignDay {
  readonly date: string;
  readonly rhr: number | null;
  /** The mean resting HR of the 7 recovery rows before, 1 decimal; null under MIN_SESSIONS values. */
  readonly rhrBase: number | null;
  /** Last night's HRV. */
  readonly hrv: number | null;
  /** The low end of that night's balanced range. */
  readonly hrvLow: number | null;
  readonly sleepScore: number | null;
  /** null when a value is missing: a missing night is no sign. */
  readonly signals: {
    readonly rhrHigh: boolean | null;
    readonly hrvLow: boolean | null;
    readonly sleepLow: boolean | null;
  };
}

/** A real day written as yyyy-MM-dd: Date.parse turns 2026-02-30 into March 2. */
function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

/** The rows by date, oldest first; the last row of a repeated date wins. */
function rowsByDay(rows: Record<string, unknown>[]): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  for (const r of rows) if (isDay(r.date)) out.set(r.date, r);
  return new Map([...out].toSorted(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * Each calendar day of the last SIGN_WINDOW, oldest first, ending on the newest HRV or recovery row;
 * fewer days when the rows start later. A day without a row has no values and no signals.
 */
export function signDays(
  hrv: Record<string, unknown>[],
  recovery: Record<string, unknown>[],
): SignDay[] {
  const nights = rowsByDay(hrv);
  const days = rowsByDay(recovery);
  const dates = [...nights.keys(), ...days.keys()].toSorted();
  const first = dates.at(0);
  const last = dates.at(-1);
  if (first === undefined || last === undefined) return [];
  // the base takes the rows before a day's row, also the rows before the window
  const rows = [...days.values()];
  const index = new Map([...days.keys()].map((d, i) => [d, i]));
  const out: SignDay[] = [];
  const start = addDays(last, 1 - SIGN_WINDOW);
  for (let d = first > start ? first : start; d <= last; d = addDays(d, 1)) {
    const night = nights.get(d);
    const day = days.get(d);
    const i = index.get(d);
    const rhr = finite(day?.rhr) ?? null;
    const base = i === undefined ? undefined : rhrBase(rows, i);
    const hrvValue = finite(night?.hrv) ?? null;
    const low = finite(night?.low) ?? null;
    const sleepScore = finite(day?.sleepScore) ?? null;
    out.push({
      date: d,
      rhr,
      rhrBase: base === undefined ? null : Math.round(base * 10) / 10,
      hrv: hrvValue,
      hrvLow: low,
      sleepScore,
      signals: {
        rhrHigh: rhr === null || base === undefined ? null : rhr >= base + RHR_HIGH_BPM,
        hrvLow: hrvValue === null || low === null ? null : hrvValue < low,
        sleepLow: sleepScore === null ? null : sleepScore < SLEEP_LOW,
      },
    });
  }
  return out;
}

/** A sign day has 2 or more signals; a missing value is never one. */
const isSignDay = (d: SignDay) => Object.values(d.signals).filter((s) => s === true).length >= 2;

const hasHrv = (d: SignDay) => d.hrv !== null || d.hrvLow !== null;
const hasRecovery = (d: SignDay) => d.rhr !== null || d.sleepScore !== null;

/**
 * The sign days in a row up to the last day; the flag from 2 of them, so one bad night stays quiet.
 * A last day with only HRV or only recovery data after a day with both is a sync still to come: the
 * streak then ends on the day before, and `date` names that day. A last day with 2 signs on its own
 * still counts, so the wait never hides a flag.
 */
export function warningSignsOf(
  days: readonly SignDay[],
): { date: string; streak: number; flag: boolean } | null {
  const last = days.at(-1);
  const before = days.at(-2);
  if (last === undefined) return null;
  const lagging =
    before !== undefined &&
    !isSignDay(last) &&
    hasHrv(last) !== hasRecovery(last) &&
    hasHrv(before) &&
    hasRecovery(before);
  const counted = lagging ? days.slice(0, -1) : days;
  const streak = counted.length - 1 - counted.findLastIndex((d) => !isSignDay(d));
  return { date: (lagging ? before : last).date, streak, flag: streak >= 2 };
}

/** As many days as the window, right before it, as the digest does; partial when they start before the data. */
export function periodWindow(from: string, end: string, dataStart: string | undefined) {
  const days = (Date.parse(end) - Date.parse(from)) / 86_400_000 + 1;
  const prevFrom = addDays(from, -days);
  return {
    from: prevFrom,
    to: addDays(from, -1),
    partial: dataStart !== undefined && prevFrom < dataStart,
  };
}
