import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { filterData } from "../src/dashboard-page";
import { digest, syncGaps } from "../src/digest";
import { hms, round } from "../src/fit";
import { type Activity, sessionSeconds } from "../src/analytics/calc";
import type { Settings } from "../src/page/settings";
import {
  fitnessFatigueFrom,
  loadRatio,
  readinessOf,
  signDays,
  warningSignsOf,
  zonesOf,
} from "../src/analytics/metrics";
import { addDays } from "../src/dates";
import { isObject } from "../src/tools";
import { predictRaces, splitOf, weeklyIntensity } from "../src/analytics/running";

const squat = (sets: Record<string, number>[]) => ({ exercise: "Back Squat", sets });

/** A run named Easy Run on a day. */
const run = (day: string, type = "running") => ({
  name: "Easy Run",
  type,
  start: `${day} 07:00:00`,
  km: 5,
  duration: "30:00",
});

/** A strength session on a day with its exercises. */
const strength = (day: string, exercises: unknown[]) => ({
  ...run(day, "strength_training"),
  exercises,
});

/** A strength session with sets and these plan verdicts. */
const planned = (day: string, planVerdicts: unknown) => ({ ...strength(day, []), planVerdicts });
const missedSets = (exercise: string) => ({ exercise, verdict: "miss", why: ["sets"] });
/** A most-missed row of an exercise missed once, for too few sets. */
const missedOnce = (exercise: string) => ({ exercise, sessions: 1, misses: 1, sets: 1, reps: 0 });

/** A run plan verdict of step 1. */
const lapVerdict = (type: string, verdict: string, why: string | null = null) => ({
  step: 1,
  type,
  verdict,
  why,
});
/** A run with a name and, when given, its plan verdicts. */
const ranRun = (day: string, name: string, planVerdicts?: unknown) => ({
  ...run(day),
  name,
  ...(planVerdicts === undefined ? {} : { planVerdicts }),
});
/** A run of the Run board (SDK sport "running") on a day, with its km and more fields. */
const onBoard = (day: string, name: string, km: number, more: Record<string, unknown> = {}) => ({
  ...run(day),
  sport: "running",
  name,
  km,
  ...more,
});

/** A run of the Run board with its km and seconds in zones 1-5. */
const zoned = (day: string, km: number, hrZonesSec: number[]) =>
  onBoard(day, "Run", km, { hrZonesSec });

/** 6 km in 30:00 is 200 m a minute: the efficiency is 200 / avgHR. */
const easyRun = (day: string, avgHR: number) => onBoard(day, "Easy", 6, { avgHR });

/** A lap with its time, the watch's pace and its average HR. */
const lapOf = (km: number, time: string, pace: string, avgHR?: number) => ({
  km,
  time,
  pace,
  ...(avgHR === undefined ? {} : { avgHR }),
});

/** The pace text of the digest. */
const paceText = (sec: number) => `${hms(sec)}/km`;

/** A run on a day with a training load. */
const loaded = (day: string, trainingLoad: number) => ({ ...run(day), trainingLoad });

/** A previous-period row as the server keeps it: a run with km only. */
const row = (day: string, km: number) => ({ type: "running", start: `${day} 07:00:00`, km });

/** An activity without its training load. */
const noLoad = (a: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(a).filter(([k]) => k !== "trainingLoad"));

/** HRV rows up to `last`, the last one with its status. */
const hrvTo = (last: string, status: string) => [
  { date: "2026-10-20", hrv: 60, status: "LOW" },
  { date: last, hrv: 66, status },
];

/** Recovery rows: 7 days at 50 bpm, then today's row. */
const recoveryTo = (today: Record<string, unknown>) => [
  ...Array.from({ length: 7 }, (_, i) => ({ date: `2026-10-${19 + i}`, rhr: 50 })),
  today,
];

/** 7 rows at 50 bpm, then 14 full days to 2026-11-03; the last `signs` days have a high resting HR, a low HRV and a poor sleep. */
const signRows = (signs: number) => ({
  hrv: Array.from({ length: 14 }, (_, i) => ({
    date: addDays("2026-10-21", i),
    hrv: i >= 14 - signs ? 40 : 60,
    low: 45,
    high: 70,
    status: "BALANCED",
  })),
  recovery: Array.from({ length: 21 }, (_, i) => ({
    date: addDays("2026-10-14", i),
    rhr: i >= 21 - signs ? 56 : 50,
    sleepScore: i >= 21 - signs ? 50 : 80,
  })),
});

/** Runs with an acute load in the last 7 days and the rest of the 28 days before them. */
const loads = (acute: number, rest: number) => [
  loaded("2026-10-25", acute),
  loaded("2026-10-10", rest),
];

/** A small getDashboardData result, most recent activity first, as the server returns it. */
const data = {
  generated: "2026-10-26",
  weeks: 12,
  start: "2026-08-03",
  end: "2026-10-26",
  prevStart: "2026-05-04",
  prevEnd: "2026-08-02",
  fitnessAge: {
    chronologicalAge: 41,
    fitnessAge: 34.6,
    achievableFitnessAge: 31.2,
    components: {},
  },
  activities: [
    {
      id: 6,
      name: "Walk",
      type: "walking",
      start: "2026-10-26 08:00:00",
      km: 3,
      duration: "36:00",
    },
    {
      id: 5,
      name: "City 10K",
      type: "running",
      sport: "running",
      start: "2026-10-25 07:00:00",
      km: 10,
      duration: "50:00",
      pace: "5:00/km",
      avgHR: 160,
      race: true,
      trainingLoad: 100,
      best: { "5k": "24:00", "10k": "49:30" },
    },
    {
      id: 4,
      name: "Strength B",
      type: "strength_training",
      start: "2026-10-22 18:00:00",
      duration: "10:00",
      elapsed: "1:00:00",
      trainingLoad: 40,
      // a set with 0 reps was not completed: it is never the top set
      exercises: [
        squat([
          { reps: 8, kg: 60 },
          { reps: 0, kg: 80 },
          { reps: 6, kg: 70 },
        ]),
      ],
    },
    {
      id: 3,
      name: "Easy Run",
      type: "running",
      sport: "running",
      start: "2026-10-20 07:00:00",
      km: 5.5,
      duration: "30:00",
      // runs count moving time, not elapsed time
      elapsed: "31:30",
      trainingLoad: 50,
      best: { "5k": "25:10" },
    },
    {
      id: 2,
      name: "Ride",
      type: "cycling",
      start: "2026-09-27 10:00:00",
      km: 40,
      duration: "1:30:00",
      trainingLoad: 60,
    },
    {
      id: 1,
      name: "Strength A",
      type: "strength_training",
      start: "2026-09-01 18:00:00",
      duration: "15:00",
      elapsed: "45:00",
      trainingLoad: 30,
      exercises: [squat([{ reps: 8, kg: 55 }]), { exercise: "Plank", sets: [{ seconds: 60 }] }],
    },
  ],
  previousActivities: [
    {
      id: 0,
      start: "2026-07-01 07:00:00",
      type: "running",
      km: 8,
      duration: "45:00",
      trainingLoad: 70,
    },
    { id: -1, start: "2026-06-01 07:00:00", type: "running", km: 4.25, duration: "25:00" },
  ],
  hrv: Array.from({ length: 16 }, (_, i) => ({ date: `2026-10-${String(11 + i)}`, hrv: 60 + i })),
  recovery: [{ date: "2026-10-26", sleepH: 7.5, rhr: 50 }],
  sync: { garminCalls: 4, newActivities: 1, failedDays: 0, failedDates: [], cachedActivities: 8 },
};

/** 3 weeks to Sunday 25 Oct with the loads 100, 110 (+10%) and 132 (+20%). */
const RAMP_DATA = {
  ...data,
  weeks: 3,
  start: "2026-10-05",
  end: "2026-10-25",
  activities: [
    loaded("2026-10-22", 66),
    loaded("2026-10-20", 66),
    loaded("2026-10-13", 110),
    loaded("2026-10-06", 100),
  ],
  previousActivities: [],
};

/** The ramp of each weekly row, oldest first. */
const ramps = (d: ReturnType<typeof digest>) =>
  Object.entries(d.weekly).map(([monday, w]) => [monday, w.rampPct]);

/** The monotony and strain of each weekly row, oldest first. */
const weekLoads = (d: ReturnType<typeof digest>) =>
  Object.entries(d.weekly).map(([monday, w]) => [monday, w.monotony, w.strain]);

describe("digest", () => {
  const d = digest(data);

  it("copies the period", () => {
    expect(d.period).toEqual({
      start: "2026-08-03",
      end: "2026-10-26",
      weeks: 12,
      prevStart: "2026-05-04",
      prevEnd: "2026-08-02",
      // as many days as start..end (85), right before start
      previousPeriod: { from: "2026-05-10", to: "2026-08-02" },
    });
  });

  it("sums each type key, with elapsed time only for strength and racket sports", () => {
    expect(d.totals).toEqual({
      // a walk without a training load: n/a, not 0
      walking: { sessions: 1, km: 3, hours: 0.6, load: null },
      running: { sessions: 2, km: 15.5, hours: 1.3, load: 150 },
      strength_training: { sessions: 2, hours: 1.8, load: 70 },
      cycling: { sessions: 1, km: 40, hours: 1.5, load: 60 },
    });
  });

  it("counts the elapsed time of every racket sport", () => {
    const tennis = {
      type: "tennis",
      start: "2026-10-20 18:00:00",
      duration: "20:00",
      elapsed: "1:30:00",
    };
    expect(digest({ ...data, activities: [tennis] }).totals.tennis.hours).toBe(1.5);
  });

  it("counts a session as long as the page does, whatever its sport field", () => {
    const rows = [
      { type: "strength_training", sport: "training", duration: "10:00", elapsed: "1:00:00" },
      { type: "tennis", sport: "tennis", duration: "20:00", elapsed: "1:30:00" },
    ].map((r) => ({ ...r, start: "2026-10-20 18:00:00" }));
    const t = digest({ ...data, activities: rows }).totals;
    expect(t.strength_training.hours).toBe(Math.round((sessionSeconds(rows[0]) / 3600) * 10) / 10);
    expect(t.tennis.hours).toBe(Math.round((sessionSeconds(rows[1]) / 3600) * 10) / 10);
  });

  it("sums the previous period for the comparison", () => {
    expect(d.previousPeriodTotals).toEqual({ running: { sessions: 2, km: 12.3, load: 70 } });
  });

  it("leaves out a session that no one did, in the period and before it, and counts it", () => {
    // no Garmin load: without the filter it would get an HR estimate
    const odd = {
      type: "running",
      sport: "running",
      start: "2026-10-20 07:00:00",
      km: 8.15,
      duration: "49:40:00",
      avgHR: 150,
    };
    const oldOdd = { ...odd, start: "2026-07-20 07:00:00" };
    const out = digest({
      ...data,
      activities: [...data.activities, odd],
      previousActivities: [...data.previousActivities, oldOdd],
    });
    // only the period counts, as the page banner does
    expect(out.unlikelyTimes).toBe(1);
    expect({ ...out, unlikelyTimes: 0 }).toEqual(digest(data));
  });

  it("keeps a slow session whose moving time has a Garmin load", () => {
    const slow = {
      type: "running",
      sport: "running",
      start: "2026-10-20 07:00:00",
      km: 2,
      duration: "50:00",
      trainingLoad: 180,
    };
    const out = digest({ ...data, activities: [...data.activities, slow] });
    expect(out.totals.running.sessions).toBe(d.totals.running.sessions + 1);
    expect(out.unlikelyTimes).toBe(0);
  });

  it("counts no session left out when there is none", () => {
    expect(digest(data).unlikelyTimes).toBe(0);
  });

  it("leaves out a strength session left on, although it has a Garmin load", () => {
    const left = {
      type: "strength_training",
      start: "2026-10-20 18:00:00",
      duration: "20:00",
      elapsed: "14:00:00",
      trainingLoad: 80,
    };
    const out = digest({ ...data, activities: [...data.activities, left] });
    expect(out.unlikelyTimes).toBe(1);
    expect(out.totals).toEqual(d.totals);
  });

  it("sums each Monday-Sunday week, oldest first", () => {
    expect(Object.keys(d.weekly)).toEqual(["2026-08-31", "2026-09-21", "2026-10-19", "2026-10-26"]);
    expect(d.weekly["2026-10-19"]).toEqual({
      sessions: 3,
      km: 15.5,
      runKm: 15.5,
      hours: 2.3,
      load: 190,
      // the week before has no session
      rampPct: null,
      // 0, 50, 0, 40, 0, 0, 100
      monotony: 0.76,
      strain: 144.3,
      // runs without zone seconds or zones; 10 km of 15.5
      runEasyPct: null,
      runHardPct: null,
      longRunSharePct: 65,
    });
    expect(d.weekly["2026-10-26"]).toEqual({
      sessions: 1,
      km: 3,
      runKm: 0,
      hours: 0.6,
      load: null,
      rampPct: null,
      // the period ends on its Monday: in progress
      monotony: null,
      strain: null,
      runEasyPct: null,
      runHardPct: null,
      longRunSharePct: null,
    });
  });

  it("gives the 7-day load against the weekly average of 28 days", () => {
    // the ride on 27 Sep is outside the 28 days that end on 26 Oct
    expect(d.load).toEqual({
      last7Days: 190,
      weeklyAvgLast28Days: 47.5,
      acuteToChronic: 4,
      estimatedLoads: 0,
      // 20 Oct to 26 Oct: 50, 0, 40, 0, 0, 100, 0
      monotony: 0.76,
      strain: 144.3,
    });
  });

  it("has no 28-day load or ratio when the data does not cover the 28 days", () => {
    // a 1-week page: its data starts 21 days before the end, not 27
    const week = {
      ...data,
      weeks: 1,
      start: "2026-10-19",
      prevStart: "2026-10-05",
      activities: [loaded("2026-10-25", 100)],
      previousActivities: [],
    };
    expect(digest(week).load).toEqual({
      last7Days: 100,
      weeklyAvgLast28Days: null,
      acuteToChronic: null,
      estimatedLoads: 0,
      // one load of 100 in the 7 days
      monotony: 0.41,
      strain: 40.8,
    });
    // from the first of the 28 days on, the data covers them
    expect(digest({ ...week, prevStart: "2026-09-29" }).load.acuteToChronic).toBe(4);
    expect(digest({ ...week, prevStart: "2026-09-30" }).load.acuteToChronic).toBeNull();
  });

  it("counts the previous activities in the 28-day load", () => {
    const out = digest({
      ...data,
      start: "2026-10-05",
      prevStart: "2026-09-01",
      activities: [loaded("2026-10-25", 100)],
      previousActivities: [
        { id: 0, type: "running", start: "2026-10-01 07:00:00", trainingLoad: 100 },
      ],
    });
    // acute 100; chronic (100 + 100) / 4 = 50
    expect(out.load).toEqual({
      last7Days: 100,
      weeklyAvgLast28Days: 50,
      acuteToChronic: 2,
      estimatedLoads: 0,
      monotony: 0.41,
      strain: 40.8,
    });
  });

  it("gives no load, not 0, when no session has one", () => {
    const none = digest({
      ...data,
      activities: data.activities.map(noLoad),
      previousActivities: data.previousActivities.map(noLoad),
    });
    expect(none.load).toEqual({
      last7Days: null,
      weeklyAvgLast28Days: null,
      acuteToChronic: null,
      estimatedLoads: 0,
      monotony: null,
      strain: null,
    });
    expect(none.totals.running.load).toBeNull();
    expect(none.previousPeriodTotals.running.load).toBeNull();
    expect(none.weekly["2026-10-19"].load).toBeNull();
  });

  it("gives 0 for 7 days without sessions, and sums only the known loads of a mix", () => {
    const out = digest({
      ...data,
      activities: [run("2026-10-10"), loaded("2026-10-08", 80)],
      previousActivities: [],
    });
    // no session in the last 7 days is rest, a true 0
    expect(out.load).toMatchObject({ last7Days: 0, weeklyAvgLast28Days: 20, acuteToChronic: 0 });
    expect(out.totals.running).toEqual({ sessions: 2, km: 10, hours: 1, load: 80 });
  });

  it("gives the page's load ramp of each week and the monotony of the last 7 days", () => {
    const out = digest(RAMP_DATA);
    expect(ramps(out)).toEqual([
      ["2026-10-05", null],
      ["2026-10-12", 10],
      ["2026-10-19", 20],
    ]);
    // 19 Oct to 25 Oct: 0, 66, 0, 66, 0, 0, 0
    expect(out.load).toMatchObject({ last7Days: 132, monotony: 0.63, strain: 83.5 });
    // a Friday: the last week is in progress
    expect(ramps(digest({ ...RAMP_DATA, end: "2026-10-23" })).at(-1)).toEqual(["2026-10-19", null]);
  });

  it("gives the page's monotony and strain of each week", () => {
    // one session in a week: 1 / sqrt(6); 19 Oct to 25 Oct: 0, 66, 0, 66, 0, 0, 0
    expect(weekLoads(digest(RAMP_DATA))).toEqual([
      ["2026-10-05", 0.41, 40.8],
      ["2026-10-12", 0.41, 44.9],
      ["2026-10-19", 0.63, 83.5],
    ]);
    // a Friday: the last week is in progress
    expect(weekLoads(digest({ ...RAMP_DATA, end: "2026-10-23" })).at(-1)).toEqual([
      "2026-10-19",
      null,
      null,
    ]);
  });

  it("gives no monotony to a partial first week", () => {
    const partial = digest({
      ...RAMP_DATA,
      start: "2026-10-07",
      activities: [...RAMP_DATA.activities.slice(0, 3), loaded("2026-10-08", 100)],
    });
    expect(weekLoads(partial)).toEqual([
      ["2026-10-05", null, null],
      ["2026-10-12", 0.41, 44.9],
      ["2026-10-19", 0.63, 83.5],
    ]);
  });

  it("gives no monotony without the start of the period", () => {
    // the Load safety weeks start at the period's start: without it no week is known
    expect(weekLoads(digest({ ...RAMP_DATA, start: undefined }))).toEqual([
      ["2026-10-05", null, null],
      ["2026-10-12", null, null],
      ["2026-10-19", null, null],
    ]);
  });

  it("gives no ramp to the week after a partial first week", () => {
    const partial = digest({
      ...RAMP_DATA,
      start: "2026-10-07",
      activities: [...RAMP_DATA.activities.slice(0, 3), loaded("2026-10-08", 100)],
    });
    expect(ramps(partial)).toEqual([
      ["2026-10-05", null],
      ["2026-10-12", null],
      ["2026-10-19", 20],
    ]);
  });

  it("uses the page's estimate from heart rate for a session without load, and counts it", () => {
    const out = digest({
      ...data,
      zones: [{ sport: "DEFAULT", maxHeartRateUsed: 200 }],
      activities: [
        { type: "running", start: "2026-10-25 07:00:00", duration: "30:00", avgHR: 150 },
      ],
      previousActivities: [],
    });
    // 30 min x 150 / 200
    expect(out.load).toEqual({
      last7Days: 22.5,
      weeklyAvgLast28Days: 5.6,
      acuteToChronic: 4,
      estimatedLoads: 1,
      // one load in the 7 days: 1 / sqrt(6), and the strain from the estimate
      monotony: 0.41,
      strain: 9.2,
    });
    expect(out.totals.running).toEqual({ sessions: 1, hours: 0.5, load: 22.5, estimatedLoads: 1 });
    expect(out.weekly["2026-10-19"]).toMatchObject({ load: 22.5, estimatedLoads: 1 });
    expect(d.totals.running).not.toHaveProperty("estimatedLoads");
  });

  it("marks the first week as partial when the period starts after its Monday", () => {
    const out = digest({
      ...data,
      start: "2026-08-05",
      activities: [run("2026-08-06"), run("2026-10-20")],
    });
    expect(out.weekly["2026-08-03"].partial).toBe(true);
    expect(out.weekly["2026-10-19"]).not.toHaveProperty("partial");
    // a period that starts on a Monday has only whole weeks
    expect(Object.values(d.weekly).filter((w) => "partial" in w)).toEqual([]);
  });

  it("compares with a previous period of the same length", () => {
    const out = digest({
      ...data,
      // 5 May is in the data (from prevStart, 4 May) but before the 85 days that end on 2 Aug
      previousActivities: [row("2026-05-05", 99), row("2026-05-10", 1), row("2026-08-02", 2)],
    });
    expect(out.previousPeriodTotals.running).toMatchObject({ sessions: 2, km: 3 });
    // without the start of the period, every previous activity counts
    const loose = digest({
      ...data,
      start: undefined,
      previousActivities: [row("2026-05-05", 99), row("2026-05-10", 1)],
    });
    expect(loose.previousPeriodTotals.running).toMatchObject({ sessions: 2, km: 100 });
    expect(loose.period).not.toHaveProperty("previousPeriod");
  });

  it("gives no previous period when the end is before the start", () => {
    const out = digest({ ...data, start: "2026-10-26", end: "2026-08-03" });
    expect(out.period).not.toHaveProperty("previousPeriod");
  });

  it("gives the day before as the previous period of a one-day period", () => {
    const one = digest({ ...data, start: "2026-10-26", end: "2026-10-26" });
    expect(one.period.previousPeriod).toEqual({ from: "2026-10-25", to: "2026-10-25" });
  });

  it("has no load ratio without load in the 28 days", () => {
    expect(digest({ ...data, activities: [] }).load.acuteToChronic).toBeNull();
  });

  it("keeps the fastest effort of each distance with its activity", () => {
    expect(d.bestEfforts).toEqual({
      "5k": { time: "24:00", date: "2026-10-25", name: "City 10K" },
      "10k": { time: "49:30", date: "2026-10-25", name: "City 10K" },
    });
  });

  it.each([
    ["after", ["2026-10-20", "25:00"], ["2026-10-13", "fast"]],
    ["before", ["2026-10-20", "fast"], ["2026-10-13", "25:00"]],
  ])("never lets an unreadable best time %s a real one win", (_name, ...efforts) => {
    const activities = efforts.map(([day, time]) => ({ ...run(day), best: { "5k": time } }));
    const real = efforts.find(([, time]) => time === "25:00")!;
    expect(digest({ ...data, activities }).bestEfforts).toEqual({
      "5k": { time: "25:00", date: real[0], name: "Easy Run" },
    });
  });

  it("gives the progression of each run best, oldest first, with the time it beat", () => {
    expect(d.recordProgression).toEqual({
      "5k": [
        { date: "2026-10-20", time: "25:10", previous: null, id: 3, name: "Easy Run" },
        { date: "2026-10-25", time: "24:00", previous: "25:10", id: 5, name: "City 10K" },
      ],
      "10k": [{ date: "2026-10-25", time: "49:30", previous: null, id: 5, name: "City 10K" }],
    });
  });

  it("gives the progression of runs only, and none without a run best", () => {
    const walk = { ...run("2026-10-24", "walking"), best: { "5k": "20:00" } };
    expect(digest({ ...data, activities: [walk] }).recordProgression).toEqual({});
    expect(digest({ ...data, activities: [] }).recordProgression).toEqual({});
  });

  it("lists the races", () => {
    expect(d.races).toEqual([
      {
        date: "2026-10-25",
        name: "City 10K",
        km: 10,
        duration: "50:00",
        pace: "5:00/km",
        avgHR: 160,
      },
    ]);
  });

  it("gives the first and the last top set of each exercise", () => {
    expect(d.strengthExercises).toEqual({
      "Back Squat": {
        sessions: 2,
        first: { date: "2026-09-01", top: "55 kg x 8" },
        last: { date: "2026-10-22", top: "70 kg x 6" },
      },
      Plank: { sessions: 1 },
    });
    // a heavier set of 13 reps is not the top set: the heaviest set of 1 to 12 reps is
    const out = digest({
      ...data,
      activities: [
        strength("2026-10-20", [
          squat([
            { reps: 13, kg: 90 },
            { reps: 12, kg: 80 },
            { reps: 10, kg: 80 },
          ]),
        ]),
      ],
    });
    expect(out.strengthExercises["Back Squat"].last).toEqual({
      date: "2026-10-20",
      top: "80 kg x 12",
    });
  });

  it("keeps the last 14 nights of HRV and copies recovery, fitness age and sync", () => {
    expect(d.hrvLast14).toHaveLength(14);
    expect(d.hrvLast14[0]).toEqual({ date: "2026-10-13", hrv: 62 });
    expect(d.recovery).toEqual(data.recovery);
    expect(d.fitnessAge).toEqual({
      fitnessAge: 34.6,
      chronologicalAge: 41,
      achievableFitnessAge: 31.2,
    });
    expect(d.sync).toEqual(data.sync);
  });

  it("gives the plan verdicts of the planned weeks and the 5 most missed exercises", () => {
    const out = digest({
      ...data,
      activities: [
        planned("2026-10-21", [
          missedSets("A"),
          missedSets("B"),
          missedSets("C"),
          { exercise: "F", verdict: "hit", why: [] },
        ]),
        planned("2026-10-14", [
          missedSets("A"),
          missedSets("B"),
          missedSets("D"),
          missedSets("E"),
          missedSets("F"),
        ]),
        // a session without a plan: its week has no count
        planned("2026-09-30", null),
        // a session without sets: its week is n/a
        run("2026-10-07", "strength_training"),
      ],
    });
    expect(out.strengthPlan).toEqual({
      sessions: 3,
      unplanned: 1,
      weeks: {
        "2026-10-05": null,
        "2026-10-12": { hit: 0, miss: 5 },
        "2026-10-19": { hit: 1, miss: 3 },
      },
      // F (1 miss of 2 sessions) is the sixth
      mostMissed: [
        { exercise: "A", sessions: 2, misses: 2, sets: 2, reps: 0 },
        { exercise: "B", sessions: 2, misses: 2, sets: 2, reps: 0 },
        missedOnce("C"),
        missedOnce("D"),
        missedOnce("E"),
      ],
    });
  });

  it("has no strength plan without a planned session", () => {
    expect(d).not.toHaveProperty("strengthPlan");
    const unplanned = planned("2026-10-21", null);
    expect(digest({ ...data, activities: [unplanned] })).not.toHaveProperty("strengthPlan");
    // the control: one planned session gives the field
    expect(digest({ ...data, activities: [planned("2026-10-21", [])] }).strengthPlan).toEqual({
      sessions: 1,
      unplanned: 0,
      weeks: {},
      mostMissed: [],
    });
  });

  it("gives the run plan of the period: laps, weeks and the drills that miss most", () => {
    const out = digest({
      ...data,
      activities: [
        ranRun("2026-10-21", "Park - W1", [
          lapVerdict("cadence", "miss", "low"),
          lapVerdict("cadence", "miss", "high"),
          lapVerdict("cadence", "hit"),
          lapVerdict("pace", "miss", "high"),
        ]),
        ranRun("2026-10-14", "W2", [lapVerdict("cadence", "miss", "low")]),
        ranRun("2026-10-14", "W3", [lapVerdict("cadence", "miss", "high")]),
        ranRun("2026-10-13", "W4", [lapVerdict("heart_rate", "miss", "high")]),
        ranRun("2026-10-13", "W5", [lapVerdict("cadence", "hit")]),
        // the sixth drill with a miss: cut
        ranRun("2026-10-12", "W6", [lapVerdict("power", "miss", "low")]),
        // laps not read: the week is n/a
        ranRun("2026-10-07", "W7"),
        // a planned run with no target, a free run: weeks with no lap are left out
        ranRun("2026-09-30", "W8", []),
        ranRun("2026-09-23", "W9", null),
        // a week with misses only is kept
        ranRun("2026-09-16", "W99", [lapVerdict("pace", "miss", "low")]),
        // not a run: not counted
        planned("2026-10-20", [missedSets("A")]),
      ],
    });
    expect(out.runPlan).toEqual({
      runs: 10,
      untargeted: 1,
      unread: 1,
      weeks: {
        "2026-09-14": { hit: 0, miss: 1 },
        "2026-10-05": null,
        "2026-10-12": { hit: 1, miss: 4 },
        "2026-10-19": { hit: 1, miss: 3 },
      },
      mostMissed: [
        { workout: "W1", type: "cadence", laps: 3, misses: 2, low: 1, high: 1 },
        { workout: "W1", type: "pace", laps: 1, misses: 1, low: 0, high: 1 },
        { workout: "W2", type: "cadence", laps: 1, misses: 1, low: 1, high: 0 },
        { workout: "W3", type: "cadence", laps: 1, misses: 1, low: 0, high: 1 },
        { workout: "W4", type: "heart_rate", laps: 1, misses: 1, low: 0, high: 1 },
      ],
    });
  });

  it("has a run plan when the period has a run of any kind, and none without", () => {
    const strengthOnly = { ...data, activities: [planned("2026-10-21", [])] };
    expect(digest(strengthOnly)).not.toHaveProperty("runPlan");
    // a run before the period's first Monday is not in it
    const before = { ...data, activities: [run("2026-08-02")] };
    expect(digest(before)).not.toHaveProperty("runPlan");
    // one run whose laps were not read, on the first day of the period
    expect(digest({ ...data, activities: [run("2026-08-03")] }).runPlan).toEqual({
      runs: 1,
      untargeted: 0,
      unread: 1,
      weeks: { "2026-08-03": null },
      mostMissed: [],
    });
  });

  it("leaves out an exercise without a name", () => {
    const out = digest({
      ...data,
      activities: [
        {
          ...run("2026-10-20", "strength_training"),
          exercises: [{ sets: [{ reps: 5, kg: 50 }] }, squat([{ reps: 5, kg: 60 }])],
        },
      ],
    });
    expect(Object.keys(out.strengthExercises)).toEqual(["Back Squat"]);
  });

  it("leaves out an exercise whose sets were all not done", () => {
    const out = digest({
      ...data,
      activities: [
        strength("2026-10-22", [
          squat([{ reps: 0, kg: 80 }]),
          { exercise: "Plank", sets: [{ seconds: 60 }] },
          { exercise: "Dip", sets: [{ reps: 0, seconds: 30 }] },
        ]),
        strength("2026-10-20", [squat([{ reps: 5, kg: 60 }])]),
      ],
    });
    expect(out.strengthExercises["Back Squat"]).toEqual({
      sessions: 1,
      first: { date: "2026-10-20", top: "60 kg x 5" },
      last: { date: "2026-10-20", top: "60 kg x 5" },
    });
    // a timed set without reps is done; 0 reps is not done, even with a time
    expect(out.strengthExercises.Plank).toEqual({ sessions: 1 });
    expect(out.strengthExercises).not.toHaveProperty("Dip");
  });

  it("lists the races and the runs over 15 km with the page's split and HR drift", () => {
    // 8 km at 5:00/km and 8 km at 4:50/km; the km of the first lap is rounded up
    const laps = [lapOf(8.01, "40:00", "5:00/km", 150), lapOf(8, "38:40", "4:50/km", 155)];
    const s = splitOf(laps)!;
    const out = digest({
      ...data,
      activities: [
        onBoard("2026-10-24", "Long Run", 16.04, { laps }),
        // a lap without HR: no drift
        onBoard("2026-10-17", "Hill Run", 16, {
          laps: [laps[0], { ...laps[1], avgHR: undefined }],
        }),
        onBoard("2026-10-10", "No Laps", 16),
        onBoard("2026-10-03", "Exactly 15", 15, { laps }),
        // one lap: no split
        onBoard("2026-09-26", "Just Over", 15.1, { laps: [laps[0]] }),
        onBoard("2026-09-19", "City 10K", 10, { race: true }),
        // a ride is not a run, also as a race
        { ...run("2026-09-12", "cycling"), sport: "cycling", km: 40, race: true, laps },
      ],
    });
    const none = { firstPace: null, secondPace: null, kind: null, hrDriftPct: null };
    expect(out.longRuns).toEqual([
      {
        date: "2026-10-24",
        name: "Long Run",
        km: 16,
        firstPace: paceText(s.first),
        secondPace: paceText(s.second),
        kind: s.kind,
        hrDriftPct: round(s.drift!, 1),
      },
      {
        date: "2026-10-17",
        name: "Hill Run",
        km: 16,
        firstPace: "5:00/km",
        secondPace: "4:50/km",
        kind: "negative",
        hrDriftPct: null,
      },
      { date: "2026-10-10", name: "No Laps", km: 16, ...none },
      { date: "2026-09-26", name: "Just Over", km: 15.1, ...none },
      { date: "2026-09-19", name: "City 10K", km: 10, ...none },
    ]);
    // time / pace makes the halves 8 km each: the page's numbers, not the rounded km
    expect(out.longRuns[0]).toMatchObject({ firstPace: "5:00/km", secondPace: "4:50/km" });
    // speed per beat: 8 / (2400 x 150) against 8 / (2320 x 155)
    expect(out.longRuns[0].hrDriftPct).toBe(-0.1);
    // the race of the fixture has no laps
    expect(d.longRuns).toEqual([{ date: "2026-10-25", name: "City 10K", km: 10, ...none }]);
  });

  it("gives the page's aerobic efficiency: the runs below zone 4, last 4 weeks against the first 4", () => {
    const zones = [
      {
        sport: "DEFAULT",
        zone1Floor: 94,
        zone2Floor: 113,
        zone3Floor: 132,
        zone4Floor: 150,
        zone5Floor: 169,
      },
    ];
    const first = [
      easyRun("2026-08-04", 125),
      easyRun("2026-08-11", 125),
      easyRun("2026-08-18", 125),
    ];
    const last = [
      easyRun("2026-10-06", 100),
      easyRun("2026-10-13", 100),
      easyRun("2026-10-20", 100),
    ];
    const activities = [...last, easyRun("2026-08-05", 160), ...first];
    expect(digest({ ...data, zones, activities }).aerobicEfficiency).toEqual({
      comparedWeeks: 4,
      first: 1.6,
      last: 2,
      firstRuns: 3,
      lastRuns: 3,
      changePct: 25,
    });
    // fewer than 3 runs on a side: no change; no run on a side: null
    expect(digest({ ...data, zones, activities: last.slice(1) }).aerobicEfficiency).toEqual({
      comparedWeeks: 4,
      first: null,
      last: 2,
      firstRuns: 0,
      lastRuns: 2,
      changePct: null,
    });
    expect(digest({ ...data, zones, activities: first }).aerobicEfficiency).toMatchObject({
      first: 1.6,
      last: null,
    });
    // no run at all: no key
    expect(digest({ ...data, activities: [run("2026-10-20", "cycling")] })).not.toHaveProperty(
      "aerobicEfficiency",
    );
  });

  it("counts a zone 3 run as an easy run of the aerobic efficiency: below zone 4, not below zone 3", () => {
    const zones = [
      {
        sport: "DEFAULT",
        zone1Floor: 94,
        zone2Floor: 113,
        zone3Floor: 132,
        zone4Floor: 150,
        zone5Floor: 169,
      },
    ];
    const first = [
      easyRun("2026-08-04", 125),
      easyRun("2026-08-11", 125),
      easyRun("2026-08-18", 125),
    ];
    // HR 140 is zone 3: between the zone 3 floor (132) and the zone 4 floor (150)
    const activities = [...first, easyRun("2026-08-12", 140)];
    expect(digest({ ...data, zones, activities }).aerobicEfficiency).toMatchObject({
      firstRuns: 4,
    });
  });

  it.each([
    ["no HR zones", undefined],
    ["a zones row without floors", [{ sport: "DEFAULT", maxHeartRateUsed: 190 }]],
  ])("has no aerobic efficiency with %s: the value would count every run", (_name, zones) => {
    const activities = [easyRun("2026-10-20", 100), easyRun("2026-08-04", 125)];
    expect(digest({ ...data, zones, activities })).not.toHaveProperty("aerobicEfficiency");
  });

  it("gives the longest run of the period", () => {
    const out = digest({
      ...data,
      activities: [
        onBoard("2026-10-24", "Easy", 8.04),
        onBoard("2026-10-17", "Long", 18.06),
        // the first one wins a tie
        onBoard("2026-10-10", "Long Too", 18.06),
        { ...run("2026-10-03", "cycling"), sport: "cycling", km: 60 },
      ],
    });
    expect(out.longestRun).toEqual({ date: "2026-10-17", name: "Long", km: 18.1 });
    // runs without a distance, or no run at all: no longest run
    const noKm = digest({ ...data, activities: [{ ...onBoard("2026-10-24", "Drill", 0) }] });
    expect(noKm).not.toHaveProperty("longestRun");
    expect(digest({ ...data, activities: [data.activities[0]] })).not.toHaveProperty("longestRun");
    expect(d.longestRun).toEqual({ date: "2026-10-25", name: "City 10K", km: 10 });
  });

  it("predicts race times from each best effort of 5 km or more, fastest first", () => {
    const page = predictRaces({ "5k": 24 * 60, "10k": 49 * 60 + 30 })!;
    expect(d.racePredictions).toHaveLength(2);
    expect(d.racePredictions[0]).toEqual({
      from: page.from.distance,
      time: d.bestEfforts[page.from.distance].time,
      date: "2026-10-25",
      "5k": hms(page.times["5k"]),
      "10k": hms(page.times["10k"]),
      half: hms(page.times.half),
      marathon: hms(page.times.marathon),
    });
    // 5 km in 24:00 predicts 10 km in 50:02: the 10 km of 49:30 is the estimate
    expect(d.racePredictions.map((r) => r.from)).toEqual(["10k", "5k"]);
    expect(d.racePredictions[1]).toMatchObject({ time: "24:00", "5k": "24:00", "10k": "50:02" });
    const short = digest({
      ...data,
      activities: [{ ...run("2026-10-24"), best: { "1k": "3:50", mile: "6:20" } }],
    });
    expect(short.racePredictions).toEqual([]);
    expect(digest({ ...data, activities: [run("2026-10-24")] }).racePredictions).toEqual([]);
  });

  it("predicts race times from the efforts of the runs only, as the page does", () => {
    const out = digest({
      ...data,
      activities: [
        // a walk with Garmin's fastest splits, faster than the run
        {
          ...run("2026-10-24", "walking"),
          name: "Walk",
          sport: "walking",
          best: { "5k": "20:00" },
        },
        onBoard("2026-10-20", "Tempo", 10, { best: { "5k": "24:00" } }),
      ],
    });
    expect(out.racePredictions).toHaveLength(1);
    expect(out.racePredictions[0]).toMatchObject({
      from: "5k",
      time: "24:00",
      date: "2026-10-20",
      "5k": "24:00",
      "10k": "50:02",
    });
    // the digest's best efforts still list every activity
    expect(out.bestEfforts["5k"]).toEqual({ time: "20:00", date: "2026-10-24", name: "Walk" });
  });

  it("lists the run names that repeat most first", () => {
    const tempo = (day: string) => ({ ...run(day), name: "Tempo" });
    const out = digest({
      ...data,
      activities: [
        run("2026-10-12"),
        run("2026-10-05"),
        tempo("2026-10-04"),
        tempo("2026-10-03"),
        tempo("2026-10-02"),
      ],
    });
    expect(Object.entries(out.repeatedRuns)).toEqual([
      ["Tempo", 3],
      ["Easy Run", 2],
    ]);
  });

  it("finds a run by its sport: a virtual run counts for the run km and the repeated names", () => {
    const virtual = (day: string) => ({ ...run(day, "virtual_run"), sport: "running" });
    const out = digest({
      ...data,
      activities: [
        virtual("2026-10-12"),
        virtual("2026-10-05"),
        // a type key and a sport that disagree: the sport wins
        { ...run("2026-10-04", "running"), sport: "cycling" },
      ],
    });
    expect(out.weekly["2026-10-05"].runKm).toBe(5);
    expect(out.weekly["2026-10-12"].runKm).toBe(5);
    expect(out.weekly["2026-09-28"].runKm).toBe(0);
    expect(out.repeatedRuns).toEqual({ "Easy Run": 2 });
  });

  it("counts the run names that repeat: the workouts that the dashboard can compare across weeks", () => {
    expect(d.repeatedRuns).toEqual({});
    const more = digest({
      ...data,
      activities: [
        ...data.activities,
        run("2026-10-12", "trail_running"),
        run("2026-10-05"),
        { ...run("2026-10-04", "cycling"), name: "City 10K" },
      ],
    });
    // runs only: a ride of the same name does not count
    expect(more.repeatedRuns).toEqual({ "Easy Run": 3 });
    // the place that Garmin puts before the workout does not count
    const places = digest({
      ...data,
      activities: [
        { ...run("2026-10-12"), name: "Riverside - Drill Workout" },
        { ...run("2026-10-05"), name: "Hillview - Drill Workout" },
      ],
    });
    expect(places.repeatedRuns).toEqual({ "Drill Workout": 2 });
  });

  it("skips an activity without a start date", () => {
    const e = digest({ ...data, activities: [{ id: 9, type: "running", km: 5 }] });
    expect(e.totals).toEqual({});
  });

  it("keeps the last 14 recovery rows of a page with a year of them, and the same verdict", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({
      date: `2026-09-${String(i + 1).padStart(2, "0")}`,
      sleepScore: 60 + i,
      rhr: 50 + (i % 3),
    }));
    const out = digest({ ...data, recovery: rows });
    expect(out.recovery).toEqual(rows.slice(-14));
    expect(out.recovery).toHaveLength(14);
    expect(out.readiness).toEqual(digest({ ...data, recovery: rows.slice(-14) }).readiness);
    expect(out.readiness?.recoveryDate).toBe("2026-09-30");
    expect(out.readiness?.sleepScore).toBe(89);
  });

  it.each([
    [14, 0],
    [15, 1],
  ])("keeps the last 14 of %i recovery rows", (count, skipped) => {
    const rows = Array.from({ length: count }, (_, i) => ({
      date: `2026-10-${String(i + 1).padStart(2, "0")}`,
      rhr: 50 + i,
    }));
    const out = digest({ ...data, recovery: rows });
    expect(out.recovery).toHaveLength(14);
    expect(out.recovery).toEqual(rows.slice(skipped));
  });

  it("leaves a recovery that is an object as it is", () => {
    const recovery = { date: "2026-10-26", rhr: 50 };
    expect(digest({ ...data, recovery }).recovery).toEqual(recovery);
  });

  it("keeps an empty recovery list empty, and an absent one absent", () => {
    expect(digest({ ...data, recovery: [] }).recovery).toEqual([]);
    expect(digest({ ...data, recovery: undefined }).recovery).toBeUndefined();
  });

  it("gives the page's readiness verdict and its inputs, rounded", () => {
    const hrv = hrvTo("2026-10-26", "BALANCED");
    const recovery = [
      ...[50, 51, 52, 53, 50, 51, 52].map((rhr, i) => ({ date: `2026-10-${19 + i}`, rhr })),
      { date: "2026-10-26", sleepScore: 85, rhr: 55 },
    ];
    const out = digest({ ...data, hrv, recovery });
    expect(out.readiness).toEqual({
      verdict: "normal",
      hrvStatus: "BALANCED",
      hrvDate: "2026-10-26",
      sleepScore: 85,
      rhr: 55,
      // 359 / 7 = 51.29
      rhrAvg7: 51.3,
      recoveryDate: "2026-10-26",
      loadRatio: 4,
    });
    const every = [...data.activities, ...data.previousActivities] as Activity[];
    const ratio = loadRatio(every, data.end, undefined, data.prevStart).ratio;
    expect(out.readiness?.verdict).toBe(readinessOf(hrv, recovery, ratio).verdict);
  });

  it("gives the verdict from the exact load ratio, not the rounded one", () => {
    const ready = {
      ...data,
      hrv: hrvTo("2026-10-26", "BALANCED"),
      recovery: recoveryTo({ date: "2026-10-26", sleepScore: 80, rhr: 50 }),
      previousActivities: [],
    };
    // 81 against (81 + 169) / 4 = 1.296: under 1.3, shown as 1.3
    expect(digest({ ...ready, activities: loads(81, 169) }).readiness).toMatchObject({
      verdict: "push",
      loadRatio: 1.3,
    });
    // 65 against (65 + 135) / 4 = 1.3
    expect(digest({ ...ready, activities: loads(65, 135) }).readiness).toMatchObject({
      verdict: "normal",
      loadRatio: 1.3,
    });
    // 40 against (40 + 160) / 4 = 0.8
    expect(digest({ ...ready, activities: loads(40, 160) }).readiness).toMatchObject({
      verdict: "push",
      loadRatio: 0.8,
    });
  });

  it("has no load ratio in the readiness when the data does not cover the 28 days", () => {
    const week = {
      ...data,
      weeks: 1,
      start: "2026-10-19",
      prevStart: "2026-10-05",
      hrv: hrvTo("2026-10-26", "BALANCED"),
      recovery: recoveryTo({ date: "2026-10-26", sleepScore: 85, rhr: 50 }),
      activities: loads(81, 169),
      previousActivities: [],
    };
    // without a ratio the verdict cannot be "push"
    expect(digest(week).readiness).toMatchObject({ verdict: "normal", loadRatio: null });
    expect(digest({ ...week, prevStart: "2026-09-29" }).readiness).toMatchObject({
      verdict: "push",
      loadRatio: 1.3,
    });
  });

  it("gives the dates of the rows when they are from an older night", () => {
    const out = digest({
      ...data,
      hrv: hrvTo("2026-10-24", "LOW"),
      // no row for today: the last row is yesterday's, as on the page
      recovery: recoveryTo({ date: "2026-10-26", sleepScore: 85, rhr: 50 }).slice(0, -1),
    });
    expect(out.readiness).toEqual({
      verdict: "easy",
      hrvStatus: "LOW",
      hrvDate: "2026-10-24",
      sleepScore: null,
      rhr: 50,
      rhrAvg7: 50,
      recoveryDate: "2026-10-25",
      loadRatio: 4,
    });
  });

  it("gives null, not a guess, for each readiness value that the data cannot back", () => {
    // HRV rows without a status, and a recovery row without a sleep score
    expect(d.readiness).toEqual({
      verdict: null,
      hrvStatus: null,
      hrvDate: "2026-10-26",
      sleepScore: null,
      rhr: 50,
      rhrAvg7: null,
      recoveryDate: "2026-10-26",
      loadRatio: 4,
    });
  });

  it("has no readiness without HRV and recovery rows, and no sleep or HRV text then", () => {
    const out = digest({ ...data, hrv: [], recovery: [] });
    expect(out).not.toHaveProperty("readiness");
    expect(out).not.toHaveProperty("warningSigns");
    // the page leaves both lists empty when it excludes recovery
    expect(JSON.stringify(out)).not.toMatch(/sleep|"hrv(Status|Date)"/i);
    expect(JSON.stringify(out.fitnessFatigue)).not.toMatch(/sleep|hrv/i);
  });

  it("gives the HRV inputs and null for sleep and resting HR with HRV rows only", () => {
    expect(digest({ ...data, hrv: hrvTo("2026-10-26", "LOW"), recovery: [] }).readiness).toEqual({
      verdict: "easy",
      hrvStatus: "LOW",
      hrvDate: "2026-10-26",
      sleepScore: null,
      rhr: null,
      rhrAvg7: null,
      recoveryDate: null,
      loadRatio: 4,
    });
  });

  it("gives the sleep and resting HR inputs and null for HRV with recovery rows only", () => {
    const recovery = recoveryTo({ date: "2026-10-26", sleepScore: 85, rhr: 50 });
    expect(digest({ ...data, hrv: [], recovery }).readiness).toEqual({
      verdict: "normal",
      hrvStatus: null,
      hrvDate: null,
      sleepScore: 85,
      rhr: 50,
      rhrAvg7: 50,
      recoveryDate: "2026-10-26",
      loadRatio: 4,
    });
  });

  it("names the days in a row with warning signs, as the analytics give them", () => {
    const { hrv, recovery } = signRows(3);
    const out = digest({ ...data, hrv, recovery });
    const days = signDays(hrv, recovery);
    expect(out.warningSigns).toEqual({ ...warningSignsOf(days), days });
    expect(out.warningSigns).toMatchObject({ date: "2026-11-03", streak: 3, flag: true });
    expect(out.warningSigns?.days).toHaveLength(14);
  });

  it("has no warning signs when no row has a valid date", () => {
    const out = digest({ ...data, hrv: [{ date: "x", hrv: 40 }], recovery: [{ sleepScore: 40 }] });
    expect(out).toHaveProperty("readiness");
    expect(out).not.toHaveProperty("warningSigns");
  });

  it("counts the streak from the day before when the last day has only last night's HRV", () => {
    const { hrv, recovery } = signRows(3);
    const lagging = [...hrv, { date: "2026-11-04", hrv: 40, low: 45, status: "BALANCED" }];
    const out = digest({ ...data, hrv: lagging, recovery }).warningSigns;
    expect(out).toMatchObject({ date: "2026-11-03", streak: 3, flag: true });
    expect(out?.days.at(-1)).toMatchObject({
      date: "2026-11-04",
      hrv: 40,
      rhr: null,
      sleepScore: null,
    });
    expect(out?.days).toHaveLength(14);
  });

  it("keeps the warning signs of 14 full days under 2,500 characters", () => {
    const { hrv, recovery } = signRows(14);
    expect(JSON.stringify(digest({ ...data, hrv, recovery }).warningSigns).length).toBeLessThan(
      2_500,
    );
  });

  it("gives today's fitness, fatigue and form as the page, warmed up by the weeks before", () => {
    const every = [...data.activities, ...data.previousActivities] as Activity[];
    const f = fitnessFatigueFrom(every, data.start, data.end)!;
    expect(d.fitnessFatigue).toEqual({
      fitness: round(f.fitness.at(-1)!, 1),
      fatigue: round(f.fatigue.at(-1)!, 1),
      form: round(f.form.at(-1)!, 1),
    });
    // form is the fitness minus the fatigue of 25 Oct: today has no load
    expect(d.fitnessFatigue).toEqual({ fitness: 5.2, fatigue: 18.3, form: -16 });
  });

  it("uses the page's load estimate for fitness, and has none without any load", () => {
    const zones = [{ sport: "DEFAULT", maxHeartRateUsed: 200 }];
    const activities = [
      { type: "running", start: "2026-10-25 07:00:00", duration: "30:00", avgHR: 150 },
    ];
    const out = digest({ ...data, zones, activities, previousActivities: [] });
    const f = fitnessFatigueFrom(activities, data.start, data.end, 200)!;
    expect(out.fitnessFatigue).toEqual({
      fitness: round(f.fitness.at(-1)!, 1),
      fatigue: round(f.fatigue.at(-1)!, 1),
      form: round(f.form.at(-1)!, 1),
    });
    expect(out.fitnessFatigue?.fitness).toBeGreaterThan(0);
    const none = digest({
      ...data,
      activities: data.activities.map(noLoad),
      previousActivities: data.previousActivities.map(noLoad),
    });
    expect(none.fitnessFatigue).toBeNull();
  });

  it("has no fitness without the start of the period", () => {
    expect(digest({ ...data, start: undefined }).fitnessFatigue).toBeNull();
  });

  it("is a few KB for a real-sized period", () => {
    // it grows with weeks, types and exercises, not with the number of sessions
    const many = Array.from({ length: 120 }, (_, i) => ({ ...data.activities[3], id: 100 + i }));
    expect(JSON.stringify(digest({ ...data, activities: many })).length).toBeLessThan(10_000);
  });
});

describe("run intensity", () => {
  const zones = [
    {
      sport: "DEFAULT",
      zone1Floor: 94,
      zone2Floor: 113,
      zone3Floor: 132,
      zone4Floor: 150,
      zone5Floor: 169,
    },
  ];
  const floors = zonesOf(zones).floors;
  /** 3 whole weeks to Sunday 25 Oct. */
  const WEEKS = ["2026-10-05", "2026-10-12", "2026-10-19"];
  const period = { ...data, zones, start: "2026-10-05", end: "2026-10-25", previousActivities: [] };
  const RUNS = [
    zoned("2026-10-06", 8, [1800, 1800, 0, 400, 0]),
    zoned("2026-10-13", 10, [3000, 0, 0, 0, 0]),
    zoned("2026-10-15", 25, [3000, 0, 0, 0, 0]),
  ];
  const KEYS = ["runEasyPct", "runHardPct", "longRunSharePct"];
  /** The weeks that have any of the three keys. */
  const withKeys = (d: ReturnType<typeof digest>) =>
    Object.entries(d.weekly)
      .filter(([, w]) => KEYS.some((k) => k in w))
      .map(([k]) => k);

  it("gives each week's easy and hard zone share and long-run share of the page", () => {
    const out = digest({ ...period, activities: RUNS });
    expect(out.weekly["2026-10-05"]).toMatchObject({
      runEasyPct: 90,
      runHardPct: 10,
      longRunSharePct: 100,
    });
    // 25 km of 35
    expect(out.weekly["2026-10-12"]).toMatchObject({
      runEasyPct: 100,
      runHardPct: 0,
      longRunSharePct: 71,
    });
    expect(out).not.toHaveProperty("runIntensityApproximate");
  });

  it("marks the intensity as approximate when a run counts in the zone of its average HR", () => {
    const hrOnly = onBoard("2026-10-20", "Easy", 6, { avgHR: 120 });
    const out = digest({ ...period, activities: [...RUNS, hrOnly] });
    expect(out.runIntensityApproximate).toBe(true);
    // 30:00 at 120 bpm is zone 2: easy
    expect(out.weekly["2026-10-19"]).toMatchObject({ runEasyPct: 100, runHardPct: 0 });
  });

  it("gives null to a week of the period without a run", () => {
    const out = digest({ ...period, activities: [...RUNS, strength("2026-10-20", [])] });
    expect(out.weekly["2026-10-19"]).toMatchObject({
      runEasyPct: null,
      runHardPct: null,
      longRunSharePct: null,
    });
  });

  it("gives none of the keys to the partial first week, as the page does not show it", () => {
    const out = digest({
      ...period,
      start: "2026-10-07",
      activities: [zoned("2026-10-06", 8, [3000, 0, 0, 0, 0]), ...RUNS.slice(1)],
    });
    expect(out.weekly["2026-10-05"].partial).toBe(true);
    expect(withKeys(out)).toEqual(["2026-10-12"]);
  });

  it("gives none of the keys and no approximate mark to a period without runs", () => {
    const out = digest({
      ...period,
      activities: [
        strength("2026-10-06", []),
        { ...run("2026-10-13", "cycling"), sport: "cycling", avgHR: 120 },
      ],
    });
    expect(withKeys(out)).toEqual([]);
    expect(out).not.toHaveProperty("runIntensityApproximate");
  });

  it("gives a null long-run share to a week whose run has no km", () => {
    const noKm = { ...zoned("2026-10-06", 8, [3000, 0, 0, 0, 0]), km: undefined };
    const out = digest({ ...period, activities: [noKm] });
    expect(out.weekly["2026-10-05"]).toMatchObject({ runEasyPct: 100, longRunSharePct: null });
  });

  it("gives the values of the page's function, rounded", () => {
    const out = digest({ ...period, activities: RUNS });
    const page = weeklyIntensity(RUNS as Activity[], WEEKS, floors);
    for (const [i, w] of WEEKS.slice(0, 2).entries()) {
      expect(out.weekly[w].runEasyPct).toBe(Math.round(page.easy[i]!));
      expect(out.weekly[w].runHardPct).toBe(Math.round(page.hard[i]!));
    }
  });

  it("gives a long-run share of 100 to a week of one run", () => {
    const out = digest({ ...period, activities: [onBoard("2026-10-13", "Long", 12)] });
    expect(out.weekly["2026-10-12"].longRunSharePct).toBe(100);
  });

  it("gives the page's value to a week whose only run has neither zone seconds nor HR", () => {
    const bare = onBoard("2026-10-13", "Bare", 12);
    const out = digest({ ...period, activities: [bare] });
    const page = weeklyIntensity([bare] as Activity[], WEEKS, floors);
    // no zone time: null, as on the page
    expect(page.easy[1]).toBeNull();
    expect(out.weekly["2026-10-12"].runEasyPct).toBe(page.easy[1]);
    expect(out.weekly["2026-10-12"].runHardPct).toBe(page.hard[1]);
  });

  it("gives the page's value without HR zones in the data, and still no aerobic efficiency", () => {
    const hrOnly = onBoard("2026-10-13", "Easy", 6, { avgHR: 120 });
    const out = digest({ ...period, zones: undefined, activities: [hrOnly] });
    const page = weeklyIntensity([hrOnly] as Activity[], WEEKS, zonesOf(undefined).floors);
    expect(out.weekly["2026-10-12"]).toMatchObject({
      runEasyPct: page.easy[1],
      runHardPct: page.hard[1],
      longRunSharePct: 100,
    });
    expect("runIntensityApproximate" in out).toBe(page.approximate);
    expect(out).not.toHaveProperty("aerobicEfficiency");
  });

  it("rounds to whole numbers, not down", () => {
    const out = digest({
      ...period,
      activities: [
        zoned("2026-10-13", 10, [1000, 1000, 1000, 0, 0]),
        zoned("2026-10-14", 10.5, [0, 0, 0, 0, 0]),
      ],
    });
    // 2000 s of 3000 is 66.7% easy; 10.5 km of 20.5 is 51.2%
    expect(out.weekly["2026-10-12"]).toMatchObject({
      runEasyPct: 67,
      runHardPct: 0,
      longRunSharePct: Math.round((10.5 / 20.5) * 100),
    });
    expect(out.weekly["2026-10-12"].longRunSharePct).toBe(51);
  });

  it("counts only the runs: a ride of the week is in neither number", () => {
    const ride = {
      ...zoned("2026-10-14", 40, [0, 0, 0, 3000, 0]),
      type: "cycling",
      sport: "cycling",
    };
    const out = digest({
      ...period,
      activities: [zoned("2026-10-13", 10, [3000, 0, 0, 0, 0]), ride],
    });
    expect(out.weekly["2026-10-12"]).toMatchObject({
      longRunSharePct: 100,
      runEasyPct: 100,
      runHardPct: 0,
    });
  });

  it("takes each week's values by its place in the period, past a week without activity", () => {
    const out = digest({
      ...period,
      activities: [
        zoned("2026-10-06", 8, [3000, 0, 0, 0, 0]),
        zoned("2026-10-20", 8, [1000, 0, 0, 1000, 1000]),
      ],
    });
    expect(Object.keys(out.weekly)).toEqual(["2026-10-05", "2026-10-19"]);
    expect(out.weekly["2026-10-19"]).toMatchObject({ runEasyPct: 33, runHardPct: 67 });
  });

  it("gives none of the keys without the start of the period", () => {
    const hrOnly = onBoard("2026-10-20", "Easy", 6, { avgHR: 120 });
    const out = digest({ ...period, start: undefined, activities: [...RUNS, hrOnly] });
    expect(Object.keys(out.weekly).length).toBeGreaterThan(0);
    expect(withKeys(out)).toEqual([]);
    expect(out).not.toHaveProperty("runIntensityApproximate");
  });
});

/** A ride of the Bike board with its seconds in zones 1-5 and its type key. */
const zonedRide = (day: string, hrZonesSec: number[] | undefined, type = "cycling") => ({
  ...run(day, type),
  sport: "cycling",
  name: "Ride",
  km: 30,
  ...(hrZonesSec ? { hrZonesSec } : {}),
});
/** A ride of the Bike board with its average HR and, when given, its normalized power. */
const poweredRide = (day: string, avgHR: number, normPowerW?: number) => ({
  ...run(day, "cycling"),
  sport: "cycling",
  name: "Ride",
  km: 30,
  avgHR,
  ...(normPowerW === undefined ? {} : { normPowerW }),
});

describe("ride intensity", () => {
  const zones = [
    {
      sport: "DEFAULT",
      zone1Floor: 94,
      zone2Floor: 113,
      zone3Floor: 132,
      zone4Floor: 150,
      zone5Floor: 169,
    },
  ];
  const floors = zonesOf(zones).floors;
  /** 3 whole weeks to Sunday 25 Oct. */
  const WEEKS = ["2026-10-05", "2026-10-12", "2026-10-19"];
  const period = { ...data, zones, start: "2026-10-05", end: "2026-10-25", previousActivities: [] };
  const RIDES = [
    zonedRide("2026-10-06", [1800, 1800, 0, 400, 0]),
    zonedRide("2026-10-13", [3000, 0, 0, 0, 0], "mountain_biking"),
    zonedRide("2026-10-15", [0, 0, 0, 1000, 1000]),
  ];
  const KEYS = ["rideEasyPct", "rideHardPct"];
  /** The weeks that have either ride key. */
  const withKeys = (d: ReturnType<typeof digest>) =>
    Object.entries(d.weekly)
      .filter(([, w]) => KEYS.some((k) => k in w))
      .map(([k]) => k);

  it("gives each week's easy and hard zone share of the rides, as the Bike board", () => {
    const out = digest({ ...period, activities: [...RIDES, strength("2026-10-20", [])] });
    expect(out.weekly["2026-10-05"]).toMatchObject({ rideEasyPct: 90, rideHardPct: 10 });
    // 3000 s easy and 2000 s hard of 5000 s, a mountain-bike ride included
    expect(out.weekly["2026-10-12"]).toMatchObject({ rideEasyPct: 60, rideHardPct: 40 });
    expect(out.weekly["2026-10-19"]).toMatchObject({ rideEasyPct: null, rideHardPct: null });
    expect(out.weekly["2026-10-05"]).not.toHaveProperty("runEasyPct");
    expect(out).not.toHaveProperty("rideIntensityApproximate");
  });

  it("gives the shares to the week in progress, as the Bike board", () => {
    const out = digest({
      ...period,
      end: "2026-10-21",
      activities: [zonedRide("2026-10-20", [0, 0, 0, 0, 600])],
    });
    expect(out.weekly["2026-10-19"]).toMatchObject({ rideEasyPct: 0, rideHardPct: 100 });
  });

  it("gives the values of the page's function, rounded", () => {
    const out = digest({ ...period, activities: RIDES });
    const page = weeklyIntensity(RIDES as Activity[], WEEKS, floors);
    for (const [i, w] of WEEKS.slice(0, 2).entries()) {
      expect(out.weekly[w].rideEasyPct).toBe(Math.round(page.easy[i]!));
      expect(out.weekly[w].rideHardPct).toBe(Math.round(page.hard[i]!));
    }
  });

  it("keeps the runs and the rides of a week apart", () => {
    const out = digest({
      ...period,
      activities: [
        zoned("2026-10-06", 8, [0, 0, 0, 3000, 0]),
        zonedRide("2026-10-07", [3000, 0, 0, 0, 0]),
      ],
    });
    expect(out.weekly["2026-10-05"]).toMatchObject({
      runEasyPct: 0,
      runHardPct: 100,
      rideEasyPct: 100,
      rideHardPct: 0,
    });
  });

  it("marks the ride intensity as approximate when a ride counts in the zone of its average HR", () => {
    const hrOnly = { ...zonedRide("2026-10-20", undefined), avgHR: 120 };
    const out = digest({
      ...period,
      activities: [...RIDES, hrOnly, zoned("2026-10-21", 8, [3000, 0, 0, 0, 0])],
    });
    expect(out.rideIntensityApproximate).toBe(true);
    expect(out).not.toHaveProperty("runIntensityApproximate");
    // 30:00 at 120 bpm is zone 2: easy
    expect(out.weekly["2026-10-19"]).toMatchObject({ rideEasyPct: 100, rideHardPct: 0 });
  });

  it("does not mark the rides when only a run counts by its average HR", () => {
    const hrOnly = onBoard("2026-10-20", "Easy", 6, { avgHR: 120 });
    const out = digest({ ...period, activities: [...RIDES, hrOnly] });
    expect(out.runIntensityApproximate).toBe(true);
    expect(out).not.toHaveProperty("rideIntensityApproximate");
  });

  it("gives none of the keys to the partial first week, as the page does not show it", () => {
    const out = digest({ ...period, start: "2026-10-07", activities: RIDES });
    expect(out.weekly["2026-10-05"].partial).toBe(true);
    expect(withKeys(out)).toEqual(["2026-10-12"]);
  });

  it("gives none of the keys and no approximate mark to a period without rides", () => {
    const hrOnly = onBoard("2026-10-20", "Easy", 6, { avgHR: 120 });
    const out = digest({
      ...period,
      activities: [zoned("2026-10-06", 8, [3000, 0, 0, 0, 0]), hrOnly],
    });
    expect(withKeys(out)).toEqual([]);
    expect(out).not.toHaveProperty("rideIntensityApproximate");
  });

  it("gives none of the keys without the start of the period", () => {
    const hrOnly = { ...zonedRide("2026-10-20", undefined), avgHR: 120 };
    const out = digest({ ...period, start: undefined, activities: [...RIDES, hrOnly] });
    expect(Object.keys(out.weekly).length).toBeGreaterThan(0);
    expect(withKeys(out)).toEqual([]);
    expect(out).not.toHaveProperty("rideIntensityApproximate");
  });
});

describe("block efficiency", () => {
  const zones = [
    {
      sport: "DEFAULT",
      zone1Floor: 94,
      zone2Floor: 113,
      zone3Floor: 132,
      zone4Floor: 150,
      zone5Floor: 169,
    },
  ];
  /** 9 weeks from Monday 31 Aug to Wednesday 28 Oct: the week of 26 Oct is in progress. */
  const period = { ...data, zones, start: "2026-08-31", end: "2026-10-28", previousActivities: [] };
  /** 8 weeks to Sunday 25 Oct: the week of 19 Oct is in progress until the day ends. */
  const toSunday = { ...period, end: "2026-10-25" };
  // 200 m a minute: 2 m per beat at 100 bpm, 2.5 at 80, 3.33 at 60
  const RUNS = [
    easyRun("2026-09-01", 100),
    easyRun("2026-09-08", 100),
    easyRun("2026-09-15", 100),
    easyRun("2026-09-22", 100),
    easyRun("2026-10-06", 80),
    easyRun("2026-10-13", 80),
    easyRun("2026-10-20", 80),
  ];
  const RUN_NOW = easyRun("2026-10-27", 60);
  // 200 W: 2 W per beat at 100 bpm, 2.5 at 80, 3.33 at 60
  const RIDES = [
    poweredRide("2026-09-01", 100, 200),
    poweredRide("2026-09-08", 100, 200),
    poweredRide("2026-09-15", 100, 200),
    poweredRide("2026-09-22", 100, 200),
    poweredRide("2026-10-06", 80, 200),
    poweredRide("2026-10-13", 80, 200),
    poweredRide("2026-10-20", 80, 200),
  ];
  const RIDE_NOW = poweredRide("2026-10-27", 60, 200);
  /** The runs of the whole weeks: 4 weeks of each side, +25%. */
  const WHOLE_RUNS = {
    comparedWeeks: 4,
    first: 2,
    last: 2.5,
    firstRuns: 4,
    lastRuns: 3,
    changePct: 25,
  };

  it("leaves the week in progress out of the runs, and the page's aerobic efficiency keeps it", () => {
    const out = digest({ ...period, activities: [...RUNS, RUN_NOW] });
    expect(out.blockEfficiency).toEqual({ runs: WHOLE_RUNS });
    // the page's 4 last weeks end with this week: (3 x 2.5 + 3.33) / 4 = 2.71, +35.4%
    expect(out.aerobicEfficiency).toEqual({
      comparedWeeks: 4,
      first: 2,
      last: 2.71,
      firstRuns: 4,
      lastRuns: 4,
      changePct: 35.4,
    });
  });

  it("leaves out the week of a period that ends on a Sunday, as the block review's table does", () => {
    const out = digest({ ...toSunday, activities: [...RUNS, easyRun("2026-10-25", 60)] });
    // 7 whole weeks: 3 at each end, and the last 3 have 2 runs, so no change
    expect(out.blockEfficiency).toEqual({
      runs: { comparedWeeks: 3, first: 2, last: 2.5, firstRuns: 3, lastRuns: 2, changePct: null },
    });
    // the page's 4 last weeks end with this week, Sunday's run included
    expect(out.aerobicEfficiency).toEqual({
      comparedWeeks: 4,
      first: 2,
      last: 2.71,
      firstRuns: 4,
      lastRuns: 4,
      changePct: 35.4,
    });
  });

  it("gives the power per heartbeat of the rides below zone 4 of the whole weeks", () => {
    const hard = poweredRide("2026-09-02", 160, 300);
    const noPower = poweredRide("2026-09-09", 100);
    const out = digest({ ...period, activities: [...RIDES, RIDE_NOW, hard, noPower] });
    // the ride above zone 4 has power: it counts in ridesWithPower, not in the trend
    expect(out.blockEfficiency).toEqual({
      rides: {
        comparedWeeks: 4,
        first: 2,
        last: 2.5,
        firstRides: 4,
        lastRides: 3,
        changePct: 25,
        ridesWithPower: 8,
      },
    });
  });

  it("gives no ride values without a power meter, and says that no ride has power", () => {
    const noPower = RIDES.map((r) => ({ ...r, normPowerW: undefined }));
    const out = digest({ ...period, activities: noPower });
    expect(out.blockEfficiency).toEqual({
      rides: {
        comparedWeeks: 4,
        first: null,
        last: null,
        firstRides: 0,
        lastRides: 0,
        changePct: null,
        ridesWithPower: 0,
      },
    });
  });

  it("gives both parts to a period with runs and rides", () => {
    const out = digest({ ...period, activities: [...RUNS, ...RIDES] });
    expect(out.blockEfficiency?.runs).toEqual(WHOLE_RUNS);
    expect(out.blockEfficiency?.rides).toMatchObject({ first: 2, last: 2.5, ridesWithPower: 7 });
  });

  it.each([
    ["no HR zones", undefined],
    ["a zones row without floors", [{ sport: "DEFAULT", maxHeartRateUsed: 190 }]],
  ])("has no block efficiency with %s: the values would count every session", (_name, z) => {
    const out = digest({ ...period, zones: z, activities: [...RUNS, ...RIDES] });
    expect(out).not.toHaveProperty("blockEfficiency");
  });

  // the block review reads the share key without `blockEfficiency` as "no HR zones"
  it.each([
    ["run", RUNS, "runEasyPct"],
    ["ride", RIDES, "rideEasyPct"],
  ])("keeps the %s share key in each week of the block without HR zones", (_name, acts, key) => {
    const out = digest({ ...period, zones: undefined, activities: acts });
    const block = Object.entries(out.weekly).filter(([monday]) => monday < "2026-10-26");
    expect(block.map(([monday]) => monday)).toEqual([
      "2026-08-31",
      "2026-09-07",
      "2026-09-14",
      "2026-09-21",
      "2026-10-05",
      "2026-10-12",
      "2026-10-19",
    ]);
    expect(block.filter(([, week]) => !Object.hasOwn(week, key))).toEqual([]);
    expect(out).not.toHaveProperty("blockEfficiency");
  });

  it("compares no weeks when the period is only the week in progress", () => {
    const out = digest({ ...period, start: "2026-10-26", activities: [RUN_NOW, RIDE_NOW] });
    expect(out.blockEfficiency).toEqual({
      runs: {
        comparedWeeks: 0,
        first: null,
        last: null,
        firstRuns: 0,
        lastRuns: 0,
        changePct: null,
      },
      rides: {
        comparedWeeks: 0,
        first: null,
        last: null,
        firstRides: 0,
        lastRides: 0,
        changePct: null,
        ridesWithPower: 0,
      },
    });
  });

  it("compares no weeks without the start of the period", () => {
    const out = digest({ ...period, start: undefined, activities: [...RUNS, ...RIDES] });
    expect(out.blockEfficiency?.runs).toMatchObject({ comparedWeeks: 0, first: null, last: null });
    expect(out.blockEfficiency?.rides).toMatchObject({ comparedWeeks: 0, ridesWithPower: 0 });
  });

  it("has no block efficiency without runs and rides", () => {
    const out = digest({ ...period, activities: [strength("2026-09-01", [])] });
    expect(out).not.toHaveProperty("blockEfficiency");
    // and no share key, so the block review does not read the absence as "no HR zones"
    const keyed = Object.values(out.weekly).filter(
      (week) => Object.hasOwn(week, "runEasyPct") || Object.hasOwn(week, "rideEasyPct"),
    );
    expect(Object.keys(out.weekly)).toEqual(["2026-08-31"]);
    expect(keyed).toEqual([]);
  });

  it("gives every digest field that the block-review prompt quotes", () => {
    const out = digest({
      ...period,
      // a max HR estimates the loads of sessions without Garmin's load
      zones: [{ ...zones[0], maxHeartRateUsed: 190 }],
      // a ride without power, and runs and rides in the week in progress
      activities: [...RUNS, RUN_NOW, ...RIDES, poweredRide("2026-10-07", 90), RIDE_NOW],
    });
    const block = out.blockEfficiency;
    const rows = Object.values(out.weekly);
    /** Where the prompt reads each name: a dotted path from the reply, or a key of a part. */
    const parts: object[] = [out, ...rows, block ?? {}, block?.runs ?? {}, block?.rides ?? {}];
    const reply = { digest: out, blockEfficiency: block };
    const has = (name: string): boolean =>
      name.includes(".")
        ? name.split(".").reduce<unknown>((o, k) => (isObject(o) ? o[k] : undefined), reply) !==
          undefined
        : parts.some((p) => Object.hasOwn(p, name));
    // the names of tools, arguments, the server, the markers and the reply's own settings
    const notDigest = new Set([
      "garmin-personal",
      "{{first}}",
      "{{last}}",
      "writeDashboard",
      "preview",
      "weeks",
      "getDashboardData",
      "digest",
      "settings",
    ]);
    const template = readFileSync(new URL("../prompts/block-review.md", import.meta.url), "utf8");
    const quoted = [...template.matchAll(/`([^`]+)`/g)]
      .map((m) => m[1])
      .filter((name) => !notDigest.has(name));
    expect(quoted.length).toBeGreaterThan(20);
    expect(quoted.filter((name) => !has(name))).toEqual([]);
  });
});

describe("syncGaps", () => {
  it("gives nothing for no sync, a non-object, an empty object or a clean sync", () => {
    for (const sync of [undefined, null, "x", 3, [], {}, { failedDays: 0, failedSections: [] }])
      expect(syncGaps(sync)).toBeUndefined();
  });

  it("names each kind of gap", () => {
    expect(syncGaps({ failedDays: 2 })).toBe("days: 2");
    expect(syncGaps({ failedSections: ["hrv", "sleep"] })).toBe("sections: hrv, sleep");
    expect(syncGaps({ failedDetails: 3 })).toBe("session details: 3");
    expect(syncGaps({ stoppedEarly: true })).toBe("Garmin stopped answering");
  });

  it("joins all the gaps, and ignores values of the wrong type", () => {
    expect(
      syncGaps({ failedDays: 1, failedSections: ["hrv"], failedDetails: 4, stoppedEarly: true }),
    ).toBe("days: 1; sections: hrv; session details: 4; Garmin stopped answering");
    expect(
      syncGaps({ failedDays: "2", failedSections: "hrv", failedDetails: NaN, stoppedEarly: 1 }),
    ).toBeUndefined();
  });
});

const swim = (start: string, extra: Record<string, unknown>) => ({
  sport: "swimming",
  type: "lap_swimming",
  start: `${start} 07:00:00`,
  name: "Pool Swim",
  km: 1,
  duration: "20:00",
  ...extra,
});
const week = (d: string, duration: string, strokes: number) =>
  swim(d, { duration, lengths: 40, strokes, poolLengthM: 25 });

describe("swims", () => {
  const lake = swim("2026-10-20", {
    type: "open_water_swimming",
    name: "Lake Swim",
    km: 2.5,
    duration: "55:00",
    swolf: 60,
    strokes: 1500,
  });
  const pool = (start: string) =>
    swim(start, { swolf: 38, lengths: 40, strokes: 720, poolLengthM: 25 });

  it("has no swims field without a swim", () => {
    expect(digest(data)).not.toHaveProperty("swims");
  });

  it("gives the weeks, the longest swim and the newest swims, with pool and open water apart", () => {
    const { swims } = digest({
      ...data,
      activities: [lake, pool("2026-10-19"), ...data.activities],
    });
    expect(swims!.weekly).toEqual({ "2026-10-19": { sessions: 2, km: 3.5 } });
    expect(swims!.longest).toEqual({
      date: "2026-10-20",
      name: "Lake Swim",
      km: 2.5,
      openWater: true,
    });
    expect(swims!.recent[0]).toEqual({
      date: "2026-10-20",
      name: "Lake Swim",
      openWater: true,
      km: 2.5,
      pace: "2:12/100 m",
      swolf: 60,
      strokesPerLength: null,
      poolLengthM: null,
    });
    expect(swims!.recent[1]).toMatchObject({
      openWater: false,
      pace: "2:00/100 m",
      strokesPerLength: 18,
      poolLengthM: 25,
    });
    // one pool swim: a trend without a comparison, and the lake left out
    expect(swims!.poolTrend).toEqual({
      poolLengthM: 25,
      swims: 1,
      from: "2026-10-19",
      left: 1,
      comparedSwims: null,
      pace: null,
      strokesPerLength: null,
    });
  });

  it("has no pool trend in open water only", () => {
    expect(digest({ ...data, activities: [lake] }).swims!.poolTrend).toBeNull();
  });

  it("shows a swim without a distance as n/a, and never as the longest", () => {
    const { km: _km, ...rest } = pool("2026-10-19");
    const { swims } = digest({ ...data, activities: [rest] });
    expect(swims!.weekly["2026-10-19"]).toEqual({ sessions: 1, km: null });
    expect(swims!.longest).toBeNull();
    expect(swims!.recent[0]).toMatchObject({ km: null, pace: null });
  });

  it("adds the known km of a week that also has a swim without a distance", () => {
    const { km: _km, ...noKm } = pool("2026-10-19");
    for (const activities of [
      [noKm, pool("2026-10-20")],
      [pool("2026-10-20"), noKm],
    ])
      expect(digest({ ...data, activities }).swims!.weekly["2026-10-19"]).toEqual({
        sessions: 2,
        km: 1,
      });
  });

  it("has no swims on a page without the sport, and no names on a page without names", () => {
    const activities = [pool("2026-10-19")];
    const settings = (s: object) => filterData({ ...data, activities }, s as Settings);
    expect(digest(settings({ sports: ["running"] }))).not.toHaveProperty("swims");
    const { swims } = digest(settings({ exclude: ["names"] }));
    expect(swims!.recent[0].name).toBeUndefined();
    expect(JSON.stringify(swims)).not.toContain("Pool Swim");
  });

  it("reads a swim without a type as a pool swim", () => {
    const { type: _type, ...rest } = pool("2026-10-19");
    expect(digest({ ...data, activities: [rest] }).swims!.recent[0].openWater).toBe(false);
  });

  it("keeps the 8 newest swims", () => {
    const many = Array.from({ length: 10 }, (_, i) => pool(`2026-10-${10 + i}`));
    const { swims } = digest({ ...data, activities: many });
    expect(swims!.recent).toHaveLength(8);
    expect(swims!.recent[0].date).toBe("2026-10-19");
  });

  it("compares the newest pool swims with as many before them", () => {
    const { swims } = digest({
      ...data,
      activities: [
        week("2026-10-19", "20:00", 720),
        week("2026-10-12", "20:00", 720),
        week("2026-10-05", "20:00", 720),
        week("2026-09-28", "21:40", 800),
        week("2026-09-21", "21:40", 800),
        week("2026-09-14", "21:40", 800),
      ],
    });
    expect(swims!.poolTrend).toMatchObject({
      comparedSwims: 3,
      pace: { recent: "2:00/100 m", before: "2:10/100 m" },
      strokesPerLength: { recent: 18, before: 20 },
    });
  });
});
