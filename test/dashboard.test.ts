import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Profile } from "@garmin/fitsdk";
import { asServer } from "../scripts/fill-dashboard-fixture.mjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GarminApiError, KeyRefusedError, type GarminApiClient } from "../src/api-client";
import {
  covered,
  FILL_CAP,
  GarminDashboard,
  jsonByLines,
  rangeSummary,
  recoveryChunks,
  recoveryRefreshFrom,
  recoveryRow,
  searchRequests,
  toFetch,
} from "../src/dashboard";
import { DashboardWriter, filterData, readBlock } from "../src/dashboard-page";
import { addDays } from "../src/dates";
import { digest } from "../src/digest";
import { log as logMock } from "../src/log";
import { groupOf } from "../src/analytics/calc";
import { periodWindow } from "../src/analytics/metrics";
import { GarminTools, writeAtomically } from "../src/tools";
import { pageYear } from "../src/year-review";
import { fitFile } from "./fit-file";

vi.mock("../src/log", () => ({ log: vi.fn() }));
vi.mock("../src/tools", async (original) => {
  const tools = await original<typeof import("../src/tools")>();
  return { ...tools, writeAtomically: vi.fn(tools.writeAtomically) };
});

const FROM = "2026-08-03";
const TO = "2026-10-26";
const ranges = (r: [string, string][]) => r.map(([a, b]) => `${a}..${b}`);

/** A synthetic activity with a body battery value. */
const batteryRow = (id: number) => ({
  id,
  name: "Run",
  avgHR: 150,
  hrZonesSec: [1, 2, 3, 4, 5],
  bodyBatteryDelta: -12,
});
/** Both lists of a page, with a body battery value in each row. */
const batteryInput = () => ({
  activities: [batteryRow(1), batteryRow(2)],
  previousActivities: [batteryRow(3)],
});
/** The rows of both lists of a filtered page. */
const batteryRows = (out: { activities?: unknown; previousActivities?: unknown }) =>
  [out.activities, out.previousActivities].flatMap((l) => l as Record<string, unknown>[]);

describe("toFetch and covered", () => {
  it("fetches the whole range when the cache is empty", () => {
    expect(ranges(toFetch(undefined, undefined, FROM, TO))).toEqual(["2026-08-03..2026-10-26"]);
  });

  it("fetches only the refresh window of the cached days and the new ones", () => {
    // last sync on 20 Oct: refetch 7-20 Oct (they could still change) and everything after
    expect(ranges(toFetch(FROM, "2026-10-20", FROM, TO))).toEqual(["2026-10-07..2026-10-26"]);
    expect(ranges(toFetch(FROM, TO, FROM, TO))).toEqual(["2026-10-13..2026-10-26"]);
  });

  it.each([
    // [the last cached day, the first day fetched]; the window starts on 3 August
    ["on its first day", "2026-07-01", "2026-08-03", "2026-07-21"],
    ["on its 5th day", "2026-07-01", "2026-08-07", "2026-07-25"],
    ["on its 13th day", "2026-07-01", "2026-08-15", "2026-08-02"],
    ["on its 14th day", "2026-07-01", "2026-08-16", "2026-08-03"],
    ["on the day before it", "2026-07-01", "2026-08-02", "2026-07-20"],
    ["two days before it: a gap, so the old days go", "2026-07-01", "2026-08-01", "2026-08-03"],
    ["before it, and starts inside the last 14 days", "2026-07-30", "2026-08-02", "2026-07-30"],
  ])("refreshes the last 14 cached days also when the cache ends %s", (_at, from, to, first) => {
    expect(ranges(toFetch(from, to, FROM, TO))).toEqual([`${first}..2026-10-26`]);
  });

  it("also fetches the missing start of a longer window", () => {
    expect(ranges(toFetch(FROM, TO, "2026-05-04", TO))).toEqual([
      "2026-05-04..2026-08-02",
      "2026-10-13..2026-10-26",
    ]);
  });

  it.each([
    // the cache can hold days after the window: the review of an earlier year, or a clock set back
    [
      "starts on its last day",
      "2026-10-26",
      "2026-11-02",
      ["2026-08-03..2026-10-25", "2026-10-26..2026-10-26"],
    ],
    ["starts after it", "2026-10-27", "2026-11-02", ["2026-08-03..2026-10-26"]],
    ["ends 13 days after it", "2026-08-03", "2026-11-08", ["2026-10-26..2026-10-26"]],
    ["ends 14 days after it", "2026-08-03", "2026-11-09", []],
  ])("gives the days to fetch when the cache %s", (_at, from, to, days) => {
    expect(ranges(toFetch(from, to, FROM, TO))).toEqual(days);
  });

  it("ignores a cached range outside the window", () => {
    expect(ranges(toFetch("2025-01-01", "2025-03-01", FROM, TO))).toEqual([
      "2026-08-03..2026-10-26",
    ]);
  });

  it("never counts days that were not fetched as covered", () => {
    // three weeks without calls, then a 1-week window: only the new range is fetched and covered
    const from = "2026-11-16";
    const to = "2026-11-23";
    expect(ranges(toFetch(FROM, TO, from, to))).toEqual(["2026-11-16..2026-11-23"]);
    const c = covered(FROM, TO, from, to);
    expect(c).toEqual(["2026-11-16", "2026-11-23"]);
    // a later, longer window fetches the gap instead of trusting it
    expect(ranges(toFetch(c[0], c[1], "2026-10-01", to))).toEqual([
      "2026-10-01..2026-11-15",
      "2026-11-16..2026-11-23",
    ]);
  });

  it("never starts the refresh before the cached range, so the two ranges do not overlap", () => {
    expect(ranges(toFetch("2026-11-16", "2026-11-23", "2026-10-01", "2026-11-23"))).toEqual([
      "2026-10-01..2026-11-15",
      "2026-11-16..2026-11-23",
    ]);
  });

  it("joins touching and overlapping ranges", () => {
    expect(covered(FROM, TO, "2026-10-27", "2026-11-02")).toEqual(["2026-08-03", "2026-11-02"]);
    expect(covered(FROM, TO, "2026-07-01", TO)).toEqual(["2026-07-01", "2026-10-26"]);
    expect(covered(undefined, undefined, FROM, TO)).toEqual(["2026-08-03", "2026-10-26"]);
  });

  it("refreshes recovery from the last sync, not from today", () => {
    // last call on Monday 19 Oct, next on Monday 26 Oct: 6 to 19 Oct may be incomplete
    expect(recoveryRefreshFrom("2026-10-19", TO)).toBe("2026-10-06");
    expect(recoveryRefreshFrom(undefined, TO)).toBe("2026-10-13");
    expect(recoveryRefreshFrom("2026-10-31", TO)).toBe("2026-10-13");
  });
});

/** Loads a damaged cache file after `end`, and gives what was logged. */
const loadDamaged = async (end: (file: string) => void) => {
  const dir = mkdtempSync(join(tmpdir(), "garmin-dash-"));
  const file = join(dir, "dashboard-cache.json");
  writeFileSync(file, "SECRET: not JSON");
  end(file);
  vi.mocked(logMock).mockClear();
  const loaded = await new GarminDashboard({} as GarminTools, {} as GarminApiClient, dir).load();
  rmSync(dir, { recursive: true, force: true });
  return { loaded, logged: vi.mocked(logMock).mock.calls };
};

describe("cache file", () => {
  it("starts again from an empty cache when the file has the wrong shape", async () => {
    const dir = mkdtempSync(join(tmpdir(), "garmin-dash-"));
    const d = new GarminDashboard({} as GarminTools, {} as GarminApiClient, dir);
    writeFileSync(join(dir, "dashboard-cache.json"), '{"activities":[1,2],"activitiesFrom":"x"}');
    expect(await d.load()).toEqual({});
    writeFileSync(join(dir, "dashboard-cache.json"), '{"activities":{},"recoveryTo":"2026-10-26"}');
    expect((await d.load()).recoveryTo).toBe("2026-10-26");
    writeFileSync(join(dir, "dashboard-cache.json"), "{not json");
    expect(await d.load()).toEqual({});
  });

  describe("the log of a file that cannot be read", () => {
    it("has no part of a damaged file", async () => {
      expect(await loadDamaged(() => {})).toEqual({
        loaded: {},
        logged: [["WARN", "Dashboard cache unreadable, starting again: SyntaxError"]],
      });
    });

    it.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
      "has the code and no path of a file without access",
      async () => {
        expect(await loadDamaged((file) => chmodSync(file, 0o000))).toEqual({
          loaded: {},
          logged: [["WARN", "Dashboard cache unreadable, starting again: Error EACCES"]],
        });
      },
    );
  });

  it("writes the file atomically and leaves no temp file", async () => {
    const f = join(mkdtempSync(join(tmpdir(), "garmin-dash-")), "sub", "a.fit");
    await writeAtomically(f, new Uint8Array([1, 2, 3]));
    await writeAtomically(f, new Uint8Array([4]));
    expect(statSync(f).size).toBe(1);
    expect(readdirSync(join(f, ".."))).toEqual(["a.fit"]);
  });

  it("removes its temp file and passes on the error when the move fails", async () => {
    const dir = mkdtempSync(join(tmpdir(), "garmin-dash-"));
    // a folder with a file in it cannot be replaced by a file
    const target = join(dir, "a.fit");
    mkdirSync(target);
    writeFileSync(join(target, "x"), "");
    await expect(writeAtomically(target, "data")).rejects.toThrow();
    expect(readdirSync(dir)).toEqual(["a.fit"]);
  });
});

const SLEEP_RANGE = "/sleep-service/sleep/dailySleepSummariesByDate";
const SUMMARY_RANGE = "/usersummary-service/v2/dailysummaries";
const daysOf = (from: string, to: string) => {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
};

const spans = (days: string[]) => recoveryChunks(days).map(([a, b]) => `${a}..${b}`);
const run = (n: number) => daysOf("2026-01-01", addDays("2026-01-01", n - 1));

describe("recoveryChunks", () => {
  it("gives no span for no day, and one span for one day", () => {
    expect(spans([])).toEqual([]);
    expect(spans(["2026-10-26"])).toEqual(["2026-10-26..2026-10-26"]);
  });

  it("cuts a span after 31 days", () => {
    expect(spans(run(31))).toEqual(["2026-01-01..2026-01-31"]);
    expect(spans(run(32))).toEqual(["2026-01-01..2026-01-31", "2026-02-01..2026-02-01"]);
    expect(spans(run(63))).toHaveLength(3);
  });

  it("joins days that are 30 days apart and cuts 31 days apart", () => {
    expect(spans(["2026-01-01", "2026-01-31"])).toEqual(["2026-01-01..2026-01-31"]);
    expect(spans(["2026-01-01", "2026-02-01"])).toHaveLength(2);
    expect(spans(["2026-01-01", "2026-02-10"])).toHaveLength(2);
  });
});

describe("rangeSummary", () => {
  it("gives the names of a single-day summary", () => {
    const row = rangeSummary({
      calendarDate: "2026-10-25",
      heartRate: { restingValue: 49 },
      bodyBattery: { maxValue: 53, minValue: 12 },
      stress: { avgLevel: 31 },
      movement: { steps: { value: 15037, goal: 14520 }, floorsAscended: { value: 93 } },
    });
    expect(recoveryRow("2026-10-25", null, row)).toEqual({
      date: "2026-10-25",
      rhr: 49,
      bbHigh: 53,
      bbLow: 12,
      stress: 31,
      steps: 15037,
      stepGoal: 14520,
      floors: 93,
    });
  });

  it.each([null, 7, {}, { heartRate: 3, movement: { steps: null } }])(
    "gives a row of the date only for %j",
    (row) => {
      expect(recoveryRow("2026-10-25", null, rangeSummary(row))).toEqual({ date: "2026-10-25" });
    },
  );
});

describe("recoveryRow", () => {
  it("keeps the dashboard fields of sleep and the daily summary", () => {
    const row = recoveryRow(
      "2026-10-25",
      {
        sleepTimeSeconds: 21240,
        deepSleepSeconds: 6000,
        lightSleepSeconds: 13500,
        awakeSleepSeconds: 600,
        remSleepSeconds: 840,
        sleepScores: { overall: { value: 44 } },
        sleepNeed: { actual: 450 },
        sleepStartTimestampLocal: 1792885868000,
      },
      {
        restingHeartRate: 49,
        bodyBatteryHighestValue: 53,
        bodyBatteryLowestValue: 12,
        totalSteps: 15037,
        dailyStepGoal: 14520,
        floorsAscended: 93.14501,
      },
    );
    expect(JSON.stringify(row)).toBe(
      '{"date":"2026-10-25","sleepH":5.9,"deep":1.67,"light":3.75,"rem":0.23,"awake":0.17,' +
        '"sleepScore":44,' +
        '"needH":7.5,"bedMin":1431,"rhr":49,"bbHigh":53,"bbLow":12,"steps":15037,' +
        '"stepGoal":14520,"floors":93}',
    );
  });

  it("rounds the floors down, as Garmin does in its ranges", () => {
    expect(recoveryRow("2026-10-25", null, { floorsAscended: 93.9 }).floors).toBe(93);
  });

  it("skips fields that are missing, null or not numbers", () => {
    expect(
      recoveryRow(
        "2026-10-25",
        { sleepTimeSeconds: "21240", sleepScores: { overall: { value: null } } },
        null,
      ),
    ).toEqual({ date: "2026-10-25" });
  });
});

// ------------------------------------------------------------------ getDashboardData

const api = { getJson: vi.fn(), getBytes: vi.fn(), getExerciseCatalogue: vi.fn() };
let dataDir: string;
let dashboard: GarminDashboard;
/** Activities Garmin has, as listActivities rows; each test sets its own. */
let garminActivities: Record<string, unknown>[];
/** Days whose sleep call fails. */
let failingSleep: Set<string>;
/** Path prefixes whose calls fail. */
let failing: Set<string>;
/** The measurementSystem and preferredLocale of the profile settings. */
let units: unknown;
let locale: unknown;

const cacheFile = () => join(dataDir, "dashboard-cache.json");
const get = async () => JSON.parse(await dashboard.getDashboardData(1));
const profile = async () => {
  units = "statute_us";
  locale = "pt_BR";
  return get();
};
const readCache = () => JSON.parse(readFileSync(cacheFile(), "utf8"));
const activity = (
  id: number,
  day: string,
  type = "running",
  extra: Record<string, unknown> = {},
) => ({
  activityId: id,
  activityName: `A${id}`,
  startTimeLocal: `${day} 07:00:00`,
  activityType: { typeKey: type },
  // a ride is sportTypeId 2 in Garmin's data; the run check reads the sport
  sportTypeId: type === "cycling" ? 2 : 1,
  distance: 5000,
  movingDuration: 1500,
  ...extra,
});
/** The ids of the activities that have laps. */
const withLaps = (out: { activities: Record<string, unknown>[] }) =>
  out.activities.filter((a) => a.laps).map((a) => a.id);
/** One run and one ride in the weeks before the period. */
const previous = async () => {
  garminActivities = [
    activity(5, "2026-09-25", "running", { averageHR: 150 }),
    activity(6, "2026-10-05", "cycling", { sportTypeId: 2 }),
  ];
  return JSON.parse(await dashboard.getDashboardData(2));
};

const callsTo = (prefix: string) =>
  api.getJson.mock.calls.filter(([path]) => String(path).startsWith(prefix));

const RECOVERY_PATHS = [
  SLEEP_RANGE,
  SUMMARY_RANGE,
  "/sleep-service/sleep/dailySleep",
  "/usersummary-service/usersummary/daily",
];
/** The recovery calls, by path and query. */
const recoveryCalls = () =>
  api.getJson.mock.calls.filter(([path]) => RECOVERY_PATHS.includes(String(path)));

/** Makes the given paths answer their own way. */
const answer = (overrides: Record<string, (q: Record<string, string>) => unknown>) =>
  api.getJson.mockImplementation(async (path, q) =>
    path in overrides ? overrides[path](q) : fakeGarmin(path, q),
  );
const recoveryByDay = (out: { recovery: Record<string, unknown>[] }) =>
  Object.fromEntries(out.recovery.map((r) => [r.date, r]));
const recoveryPaths = () => recoveryCalls().map(([p]) => p);

const rateLimit = () => new GarminApiError("GET /x -> HTTP 429: slow down", 429);
const fiveSessions = () => [
  activity(1, "2026-10-26", "strength_training"),
  activity(2, "2026-10-25", "strength_training"),
  activity(3, "2026-10-24", "strength_training"),
  activity(4, "2026-10-23", "strength_training"),
  activity(5, "2026-10-22", "strength_training"),
];

const refuse = () => {
  throw new GarminApiError("GET range -> HTTP 400: no", 400);
};

function fakeGarmin(path: string, q: Record<string, string>) {
  if ([...failing].some((p) => path.startsWith(p)))
    throw new GarminApiError(`GET ${path} -> HTTP 500: down`, 500);
  if (path === "/activitylist-service/activities/search/activities") {
    const rows = garminActivities.filter((a) => {
      const day = String(a.startTimeLocal).slice(0, 10);
      return day >= q.startDate && day <= q.endDate;
    });
    // as Garmin: a page of about 190 or more activities answers HTTP 500
    if (rows.length - Number(q.start) >= 190 && Number(q.limit) >= 190)
      throw new GarminApiError(`GET ${path} -> HTTP 500: too many`, 500);
    return rows.slice(Number(q.start), Number(q.start) + Number(q.limit));
  }
  if (path.startsWith("/hrv-service/hrv/daily/")) {
    const [from, to] = path.split("/").slice(-2);
    const days = [];
    for (
      let d = from;
      d <= to;
      d = new Date(Date.parse(d) + 86400_000).toISOString().slice(0, 10)
    ) {
      days.push({
        calendarDate: d,
        lastNightAvg: 60,
        weeklyAvg: 58,
        status: "BALANCED",
        baseline: { balancedLow: 50, balancedUpper: 70 },
      });
    }
    return { hrvSummaries: days };
  }
  if (path === SLEEP_RANGE) {
    const days = daysOf(q.startDate, q.endDate);
    if (days.some((d) => failingSleep.has(d)))
      throw new GarminApiError(`GET ${path} -> HTTP 500: down`, 500);
    return days.map((calendarDate) => ({ calendarDate, sleepTimeSeconds: 27000 }));
  }
  if (path === SUMMARY_RANGE) {
    return {
      data: daysOf(q.startDate, q.endDate).map((calendarDate) => ({
        calendarDate,
        heartRate: { restingValue: 50 },
      })),
    };
  }
  if (path === "/sleep-service/sleep/dailySleep") {
    if (failingSleep.has(q.date)) throw new GarminApiError(`GET ${path} -> HTTP 500: down`, 500);
    return { sleepTimeSeconds: 27000 };
  }
  if (path === "/usersummary-service/usersummary/daily") return { restingHeartRate: 50 };
  if (path === "/biometric-service/heartRateZones/v2") return [{ zone: 1 }];
  if (path.startsWith("/fitnessage-service/fitnessage/v2/")) return { fitnessAge: 40 };
  if (path === "/userprofile-service/userprofile/settings")
    return { measurementSystem: units, preferredLocale: locale };
  throw new Error(`unexpected path ${path}`);
}

/** A cache that a history update left on 10-01 with these rows; the clock is 10-20 for the plain update. */
const emptyRowCache = (rows: Record<string, unknown>) => {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(cacheFile(), JSON.stringify({ recoveryTo: "2026-10-01", recovery: rows }));
  vi.setSystemTime(new Date(2026, 9, 20, 12));
};
/** A cached recovery row with only a date and a sleep time. */
const oneRow = (date: string) => ({ date, sleepH: 1 });
/** Range answers with every field of a recovery row, and no sleep score on 2026-01-05. */
const rich = () =>
  answer({
    [SLEEP_RANGE]: (q) =>
      daysOf(q.startDate, q.endDate).map((calendarDate) => ({
        calendarDate,
        sleepTimeSeconds: 27000,
        deepSleepSeconds: 6000,
        sleepScores: { overall: { value: calendarDate === "2026-01-05" ? null : 80 } },
        sleepNeed: { actual: 450 },
        sleepStartTimestampLocal: 1792885868000,
      })),
    [SUMMARY_RANGE]: (q) => ({
      data: daysOf(q.startDate, q.endDate).map((calendarDate) => ({
        calendarDate,
        heartRate: { restingValue: 50 },
        bodyBattery: { maxValue: 53, minValue: 12 },
        stress: { avgLevel: 31 },
        movement: { steps: { value: 9000, goal: 10000 } },
      })),
    }),
  });
/** The spans that the sleep range was asked for, in the order of the requests. */
const sleepSpans = () =>
  recoveryCalls()
    .filter(([p]) => p === SLEEP_RANGE)
    .map(([, q]): [string, string] => [q.startDate, q.endDate]);
const warns = () =>
  vi
    .mocked(logMock)
    .mock.calls.filter(
      ([level, message]) => level === "WARN" && message.startsWith("Recovery data"),
    )
    .map(([, message]) => message);
const restore = () => api.getJson.mockImplementation(async (path, q) => fakeGarmin(path, q));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: new Date(2026, 9, 26, 12), toFake: ["Date"] });
  dataDir = mkdtempSync(join(tmpdir(), "garmin-dash-"));
  garminActivities = [];
  failingSleep = new Set();
  failing = new Set();
  units = "metric";
  locale = "en";
  api.getJson.mockImplementation(async (path, q) => fakeGarmin(path, q));
  api.getBytes.mockResolvedValue(
    fitFile(
      [
        Profile.MesgNum.SET,
        {
          setType: 1,
          repetitions: 5,
          weight: 60,
          duration: 20,
          category: [28],
          categorySubtype: [6],
        },
      ],
      [Profile.MesgNum.LAP, { totalDistance: 1000, totalTimerTime: 300 }],
    ),
  );
  api.getExerciseCatalogue.mockRejectedValue(new GarminApiError("offline"));
  const client = api as unknown as GarminApiClient;
  dashboard = new GarminDashboard(new GarminTools(client, dataDir), client, dataDir);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the period", () => {
  it.each([
    ["Monday", new Date(2026, 9, 26, 12)],
    ["Wednesday", new Date(2026, 9, 28, 12)],
    ["Sunday", new Date(2026, 10, 1, 12)],
  ])("starts on a Monday when today is a %s", async (_day, now) => {
    vi.setSystemTime(now);
    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(out).toMatchObject({
      start: "2026-10-12",
      prevEnd: "2026-10-11",
      prevStart: "2026-09-21",
    });
  });

  it.each([
    [1, "2026-10-19", 1],
    [undefined, "2026-08-03", 12],
    [52, "2025-10-27", 52],
    [100, "2025-10-27", 52],
  ])("starts on a Monday for weeks %s", async (weeks, start, count) => {
    vi.setSystemTime(new Date(2026, 9, 28, 12));
    const out = JSON.parse(await dashboard.getDashboardData(weeks));
    expect(out.start).toBe(start);
    expect(out.weeks).toBe(count);
  });

  it.each([
    [new Date(2027, 0, 3, 12), "2026-12-14", "2026-12-13", "2026-11-23"],
    [new Date(2026, 9, 25, 12), "2026-10-05", "2026-10-04", "2026-09-14"],
    [new Date(2027, 2, 28, 12), "2027-03-08", "2027-03-07", "2027-02-15"],
  ])(
    "keeps the Monday across a new year and a time change, case %#",
    async (now, start, prevEnd, prevStart) => {
      vi.setSystemTime(now);
      const out = JSON.parse(await dashboard.getDashboardData(2));
      expect(out).toMatchObject({ start, prevEnd, prevStart });
    },
  );

  it("asks for the HRV from the Monday", async () => {
    vi.setSystemTime(new Date(2026, 9, 28, 12));
    await dashboard.getDashboardData(2);
    expect(String(callsTo("/hrv-service/hrv/daily/")[0][0])).toContain("/2026-10-12/");
  });

  it("moves the cache of a server that started on a Wednesday back to the Monday", async () => {
    vi.setSystemTime(new Date(2026, 9, 28, 12));
    await dashboard.getDashboardData(2);
    const cache = readCache();
    cache.activitiesFrom = "2026-09-23";
    cache.hrvFrom = "2026-10-14";
    writeFileSync(cacheFile(), JSON.stringify(cache));
    api.getJson.mockClear();
    garminActivities = [activity(3, "2026-09-22")];
    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(readCache().activitiesFrom).toBe("2026-09-21");
    expect(readCache().hrvFrom).toBe("2026-10-12");
    expect(String(callsTo("/hrv-service/hrv/daily/")[0][0])).toContain("/2026-10-12/");
    expect(out.previousActivities.map((a: { id: number }) => a.id)).toEqual([3]);
  });

  it("splits the activities at the Monday and has no partial week", async () => {
    vi.setSystemTime(new Date(2026, 9, 28, 12));
    garminActivities = [activity(1, "2026-10-12"), activity(2, "2026-10-11")];
    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(out.activities.map((a: { id: number }) => a.id)).toEqual([1]);
    expect(out.previousActivities.map((a: { id: number }) => a.id)).toEqual([2]);
    expect(periodWindow(out.start, out.end, out.prevStart).partial).toBe(false);
    expect(Object.values(digest(out).weekly).some((w) => w.partial)).toBe(false);
  });
});

describe("the period comparison", () => {
  it.each([
    ["Monday", new Date(2026, 9, 26, 12)],
    ["Tuesday", new Date(2026, 9, 27, 12)],
    ["Wednesday", new Date(2026, 9, 28, 12)],
    ["Thursday", new Date(2026, 9, 29, 12)],
    ["Friday", new Date(2026, 9, 30, 12)],
    ["Saturday", new Date(2026, 9, 31, 12)],
    ["Sunday", new Date(2026, 10, 1, 12)],
  ])("has the dates of the digest when today is a %s", async (_day, now) => {
    vi.setSystemTime(now);
    const out = JSON.parse(await dashboard.getDashboardData(2));
    const { from, to } = digest(out).period.previousPeriod as { from: string; to: string };
    expect(periodWindow(out.start, out.end, out.prevStart)).toMatchObject({ from, to });
  });
});

describe("jsonByLines", () => {
  it("is the same JSON value as JSON.stringify, with one row on each line", () => {
    const value = {
      a: 1,
      gone: undefined,
      empty: [],
      rows: [{ x: 1 }, { x: [2, 3] }],
      o: { y: null },
    };
    const text = jsonByLines(value);
    expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(value)));
    expect(text).toBe(
      '{\n"a":1,\n"empty":[],\n"rows":[\n{"x":1},\n{"x":[2,3]}\n],\n"o":{"y":null}\n}',
    );
  });
});

/** A run whose plan has a cadence step (160-180 spm) and a pace step (5:00-5:30 /km). */
const plannedRun = () => {
  const M = Profile.MesgNum;
  const lap = (step: number | undefined, more: Record<string, unknown>) =>
    [M.LAP, { totalDistance: 1000, totalTimerTime: 300, wktStepIndex: step, ...more }] as [
      number,
      Record<string, unknown>,
    ];
  return fitFile(
    [M.WORKOUT, { wktName: "Drills" }],
    [M.WORKOUT_STEP, { messageIndex: 0, intensity: "warmup", targetType: "open" }],
    [
      M.WORKOUT_STEP,
      {
        messageIndex: 1,
        intensity: "active",
        targetType: "cadence",
        customTargetValueLow: 80,
        customTargetValueHigh: 90,
      },
    ],
    [
      M.WORKOUT_STEP,
      {
        messageIndex: 2,
        intensity: "active",
        targetType: "speed",
        customTargetValueLow: Math.round(1e6 / 330),
        customTargetValueHigh: Math.round(1e6 / 300),
      },
    ],
    // a warm-up without a target, then a hit, a lap under and a lap over the cadence
    lap(0, { intensity: "warmup" }),
    lap(1, { avgCadence: 85, avgFractionalCadence: 0.5, intensity: "active" }),
    lap(1, { avgCadence: 78, intensity: "active" }),
    lap(1, { avgCadence: 92, intensity: "active" }),
    // 5:31 /km: slower than the range, over it in s/km
    lap(2, { enhancedAvgSpeed: 1000 / 331, intensity: "active" }),
    // the lap that ends the session: no step
    lap(undefined, { totalDistance: 50, totalTimerTime: 20 }),
    [M.SESSION, { sport: "running" }],
  );
};
const RUN_VERDICTS = [
  { step: 1, type: "cadence", verdict: "hit", why: null },
  { step: 1, type: "cadence", verdict: "miss", why: "low" },
  { step: 1, type: "cadence", verdict: "miss", why: "high" },
  { step: 2, type: "pace", verdict: "miss", why: "high" },
];
const freeRun = () =>
  fitFile(
    [Profile.MesgNum.LAP, { totalDistance: 1000, totalTimerTime: 300 }],
    [Profile.MesgNum.SESSION, { sport: "running" }],
  );

/** Which of 5 runs of 5 km keep their laps and their plan verdicts in a demo. */
const keptRunPlans = (saved: boolean) =>
  asServer(
    Array.from({ length: 5 }, (_, i) => ({
      id: i,
      type: "running",
      km: 5,
      laps: [],
      planVerdicts: [],
    })),
    false,
    saved,
  ).map((a) => ["laps" in a, "planVerdicts" in a]);
/**
 * How many of 32 strength sessions with sets keep them, and their plan verdicts, in a demo, on a first
 * build or with every file saved.
 */
const keptSets = (saved: boolean) => {
  const out = asServer(
    Array.from({ length: 32 }, (_, i) => ({
      id: i,
      type: "strength_training",
      exercises: [],
      planVerdicts: null,
    })),
    false,
    saved,
  );
  return [out.filter((a) => a.exercises).length, out.filter((a) => "planVerdicts" in a).length];
};

const ids = (out: { activities: { id: number }[] }) => out.activities.map((a) => a.id).toSorted();
/** Range answers without any day. */
const empty = { [SLEEP_RANGE]: () => [], [SUMMARY_RANGE]: () => ({ data: [] }) };
/** The sleep range fails, so days are read one by one; each day's sleep answer is the given one. */
const oneByOne = (sleep: unknown) =>
  answer({
    [SLEEP_RANGE]: () => {
      throw new GarminApiError("GET range -> HTTP 500: down", 500);
    },
    "/sleep-service/sleep/dailySleep": () => sleep,
    "/usersummary-service/usersummary/daily": () => ({}),
  });

describe("getDashboardData", () => {
  it("fetches everything on the first call and keeps it in the cache", async () => {
    garminActivities = [
      activity(1, "2026-10-20"),
      activity(2, "2026-08-01"),
      activity(3, "2026-05-01"),
    ];
    const out = JSON.parse(await dashboard.getDashboardData(2));

    expect(out).toMatchObject({
      generated: "2026-10-26",
      weeks: 2,
      start: "2026-10-12",
      end: "2026-10-26",
      prevStart: "2026-09-21",
      prevEnd: "2026-10-11",
      zones: [{ zone: 1 }],
      fitnessAge: { fitnessAge: 40 },
      units: "metric",
    });
    expect(out.activities.map((a: { id: number }) => a.id)).toEqual([1]);
    expect(out.previousActivities).toEqual([]);
    expect(out.hrv).toHaveLength(15);
    expect(out.hrv[0]).toEqual({
      date: "2026-10-12",
      hrv: 60,
      weeklyAvg: 58,
      status: "BALANCED",
      low: 50,
      high: 70,
    });
    expect(out.recovery).toHaveLength(14);
    expect(out.recovery[0]).toEqual({ date: "2026-10-13", sleepH: 7.5, rhr: 50 });
    // 1 activity page + 1 HRV range + 2 recovery ranges + zones + fitness age + settings
    expect(out.sync).toEqual({
      garminCalls: 7,
      // the laps of the one activity
      fitDownloads: 1,
      newActivities: 1,
      failedDays: 0,
      failedDates: [],
      failedSections: [],
      failedDetails: 0,
      stoppedEarly: false,
      cachedActivities: 1,
    });

    const cache = readCache();
    expect(cache).toMatchObject({
      activitiesFrom: "2026-09-21",
      activitiesTo: "2026-10-26",
      hrvFrom: "2026-10-12",
      hrvTo: "2026-10-26",
      recoveryTo: "2026-10-26",
    });
    expect(Object.keys(cache.activities)).toEqual(["1"]);
    expect(cache.activities["1"]).not.toHaveProperty("laps");
  });

  it("gives the small parts first and each activity on its own line", async () => {
    garminActivities = [activity(1, "2026-10-20"), activity(2, "2026-10-19")];
    const text = await dashboard.getDashboardData(2);
    const lines = text.split("\n");
    // the digest is only in the tool result: this text is also the page data
    expect(JSON.parse(text)).not.toHaveProperty("digest");

    expect(Object.keys(JSON.parse(text)).slice(-5)).toEqual([
      "sync",
      "hrv",
      "recovery",
      "activities",
      "previousActivities",
    ]);
    const first = lines.indexOf('"activities":[');
    expect(JSON.parse(lines[first + 1].replace(/,$/, ""))).toMatchObject({ id: 1 });
    expect(JSON.parse(lines[first + 2])).toMatchObject({ id: 2 });
    expect(lines[first + 3]).toBe("],");
  });

  it("asks Garmin only for the last 14 days on the next call", async () => {
    garminActivities = [activity(1, "2026-10-20")];
    await dashboard.getDashboardData(2);
    api.getJson.mockClear();
    garminActivities.push(activity(4, "2026-10-26"));

    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(callsTo("/activitylist").map(([, q]) => [q.startDate, q.endDate])).toEqual([
      ["2026-10-13", "2026-10-26"],
    ]);
    expect(callsTo("/hrv-service").map(([p]) => p)).toEqual([
      "/hrv-service/hrv/daily/2026-10-13/2026-10-26",
    ]);
    expect(recoveryCalls().map(([p, q]) => [p, q.startDate, q.endDate])).toEqual([
      [SLEEP_RANGE, "2026-10-13", "2026-10-26"],
      [SUMMARY_RANGE, "2026-10-13", "2026-10-26"],
    ]);
    expect(out.activities.map((a: { id: number }) => a.id)).toEqual([4, 1]);
    expect(out.sync).toMatchObject({ garminCalls: 7, newActivities: 1, cachedActivities: 2 });
  });

  it("fetches the activities again when the cache has rows without a sport", async () => {
    garminActivities = [activity(1, "2026-10-20"), activity(2, "2026-01-05")];
    await dashboard.getDashboardData(2);
    const cache = readCache();
    delete cache.activities["1"].sport;
    cache.activities["2"] = { id: 2, type: "running", start: "2026-01-05 07:00:00" };
    writeFileSync(cacheFile(), JSON.stringify(cache));
    api.getJson.mockClear();

    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(callsTo("/activitylist").map(([, q]) => [q.startDate, q.endDate])).toEqual([
      ["2026-09-21", "2026-10-26"],
    ]);
    expect(out.activities[0].sport).toBe("running");
    // the old row outside the window goes too, so the next call is a normal one
    expect(Object.keys(readCache().activities)).toEqual(["1"]);
  });

  it.each([
    ["that a fill made", "2024-01-01", {}],
    ["with no session", "2024-01-01", { activities: {} }],
    ["that start on the day before the window", "2026-09-20", {}],
    ["that start on the first day of the window", "2026-09-21", {}],
  ])(
    "fetches only its window again from outdated days %s",
    async (_what, activitiesFrom, extra) => {
      save({
        activitiesSummary: 2,
        activitiesFrom,
        activitiesTo: "2026-10-26",
        activities: byId([row(1, activitiesFrom)]),
        ...extra,
      });
      garminActivities = [activity(1, "2024-01-01"), activity(2, "2026-10-20")];
      await dashboard.getDashboardData(2);
      expect(searches()).toEqual(pages(1, "2026-09-21", "2026-10-26"));
      expect(cachedIds()).toEqual(["2"]);
      expect(heldRange()).toEqual(["2026-09-21", "2026-10-26"]);
    },
  );

  it.each([
    // [the last cached day, the first day of the cache after the update]
    ["on the day before its window", "2026-09-20", "2024-01-01"],
    ["two days before its window: a gap", "2026-09-19", "2026-09-21"],
  ])("keeps or drops earlier days that end %s", async (_at, activitiesTo, from) => {
    save({ activitiesFrom: "2024-01-01", activitiesTo });
    await dashboard.getDashboardData(2);
    expect(heldRange()).toEqual([from, "2026-10-26"]);
  });

  it("fetches the activities again, once, when the cache is from before a new summary field", async () => {
    garminActivities = [activity(1, "2026-10-20")];
    await dashboard.getDashboardData(2);
    const cache = readCache();
    delete cache.activitiesSummary;
    writeFileSync(cacheFile(), JSON.stringify(cache));
    api.getJson.mockClear();

    await dashboard.getDashboardData(2);
    expect(callsTo("/activitylist").map(([, q]) => [q.startDate, q.endDate])).toEqual([
      ["2026-09-21", "2026-10-26"],
    ]);
    api.getJson.mockClear();
    await dashboard.getDashboardData(2);
    expect(callsTo("/activitylist").map(([, q]) => [q.startDate, q.endDate])).toEqual([
      ["2026-10-13", "2026-10-26"],
    ]);
  });

  it("fetches the whole activity period once for a cache of the previous summary version", async () => {
    garminActivities = [activity(1, "2026-10-20")];
    await dashboard.getDashboardData(2);
    expect(readCache().activitiesSummary).toBe(3);
    // a session that the old two-day window lost: it is in Garmin, not in the cache
    garminActivities.push(activity(2, "2026-10-01"));
    writeFileSync(cacheFile(), JSON.stringify({ ...readCache(), activitiesSummary: 2 }));
    api.getJson.mockClear();

    await dashboard.getDashboardData(2);
    expect(callsTo("/activitylist").map(([, q]) => [q.startDate, q.endDate])).toEqual([
      ["2026-09-21", "2026-10-26"],
    ]);
    expect(Object.keys(readCache().activities).toSorted()).toEqual(["1", "2"]);
    api.getJson.mockClear();
    await dashboard.getDashboardData(2);
    expect(callsTo("/activitylist").map(([, q]) => [q.startDate, q.endDate])).toEqual([
      ["2026-10-13", "2026-10-26"],
    ]);
  });

  describe("data that reaches Garmin late", () => {
    it("adds an activity of 5 days ago that Garmin gets after the last update", async () => {
      garminActivities = [activity(1, "2026-10-20")];
      await dashboard.getDashboardData(2);
      garminActivities.push(activity(2, "2026-10-21"));
      const out = JSON.parse(await dashboard.getDashboardData(2));
      expect(ids(out)).toEqual([1, 2]);
      expect(out.sync.newActivities).toBe(1);
    });

    it("shows a rename and a deletion on the first day of the window", async () => {
      garminActivities = [
        activity(1, "2026-10-13"),
        activity(2, "2026-10-13"),
        activity(3, "2026-10-20"),
      ];
      await dashboard.getDashboardData(2);
      garminActivities = [
        activity(1, "2026-10-13", "running", { activityName: "Renamed" }),
        activity(3, "2026-10-20"),
      ];
      const out = JSON.parse(await dashboard.getDashboardData(2));
      expect(ids(out)).toEqual([1, 3]);
      expect(out.activities.find((a: { id: number }) => a.id === 1).name).toBe("Renamed");
    });

    it("does not look for an activity of 14 days ago that appears late", async () => {
      garminActivities = [activity(1, "2026-10-20")];
      await dashboard.getDashboardData(2);
      garminActivities.push(activity(2, "2026-10-12"));
      const out = JSON.parse(await dashboard.getDashboardData(2));
      expect(ids(out)).toEqual([1]);
    });

    it("fills in a recovery day that was empty at the last update", async () => {
      answer(empty);
      let r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(1)));
      expect(r["2026-10-20"]).toEqual({ date: "2026-10-20" });
      restore();
      r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(1)));
      expect(r["2026-10-20"]).toEqual({ date: "2026-10-20", sleepH: 7.5, rhr: 50 });
    });

    it("keeps the values of a cached day that a later range leaves out, and updates the fields it has", async () => {
      await dashboard.getDashboardData(1);
      answer(empty);
      let r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(1)));
      expect(r["2026-10-20"]).toEqual({ date: "2026-10-20", sleepH: 7.5, rhr: 50 });
      // only the sleep is in the answer: its new value wins and the resting heart rate stays
      answer({
        ...empty,
        [SLEEP_RANGE]: (q) =>
          daysOf(q.startDate, q.endDate).map((calendarDate) => ({
            calendarDate,
            sleepTimeSeconds: 3600,
          })),
      });
      r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(1)));
      expect(r["2026-10-20"]).toEqual({ date: "2026-10-20", sleepH: 1, rhr: 50 });
    });

    it("does the same when the days are read one by one", async () => {
      await dashboard.getDashboardData(1);
      oneByOne({});
      let r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(1)));
      expect(r["2026-10-20"]).toEqual({ date: "2026-10-20", sleepH: 7.5, rhr: 50 });
      oneByOne({ sleepTimeSeconds: 3600 });
      r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(1)));
      expect(r["2026-10-20"]).toEqual({ date: "2026-10-20", sleepH: 1, rhr: 50 });
    });
  });

  it("drops a cached activity that Garmin no longer has in a refetched day", async () => {
    garminActivities = [activity(1, "2026-10-26"), activity(2, "2026-10-20")];
    await dashboard.getDashboardData(2);
    garminActivities = [activity(2, "2026-10-20")];
    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(out.activities.map((a: { id: number }) => a.id)).toEqual([2]);
    expect(Object.keys(readCache().activities)).toEqual(["2"]);
  });

  it("reads the activity list in pages of 100", async () => {
    garminActivities = Array.from({ length: 450 }, (_, i) => activity(1000 + i, "2026-10-20"));
    const out = JSON.parse(await dashboard.getDashboardData(1));
    expect(callsTo("/activitylist").map(([, q]) => q.start)).toEqual([
      "0",
      "100",
      "200",
      "300",
      "400",
    ]);
    expect(out.sync.cachedActivities).toBe(450);
  });

  it("asks for the sleep range and the summary range together", async () => {
    const log: string[] = [];
    api.getJson.mockImplementation(async (path, q) => {
      log.push(`start ${path}`);
      await Promise.resolve();
      log.push(`end ${path}`);
      return fakeGarmin(path, q);
    });
    await dashboard.getDashboardData(1);
    const sleep = log.indexOf(`start ${SLEEP_RANGE}`);
    expect(log[sleep + 1]).toBe(`start ${SUMMARY_RANGE}`);
  });

  it("keeps the old recovery row of a day that fails and reports the day", async () => {
    await dashboard.getDashboardData(1);
    failingSleep.add("2026-10-26");
    const out = JSON.parse(await dashboard.getDashboardData(1));
    expect(out.sync).toMatchObject({ failedDays: 1, failedDates: ["2026-10-26"] });
    expect(out.recovery.at(-1)).toEqual({ date: "2026-10-26", sleepH: 7.5, rhr: 50 });
  });

  it("fetches a failed recovery day again although it kept its old row", async () => {
    vi.setSystemTime(new Date(2026, 9, 20, 12));
    await dashboard.getDashboardData(1);
    vi.setSystemTime(new Date(2026, 9, 26, 12));
    failingSleep.add("2026-10-19");
    const out = JSON.parse(await dashboard.getDashboardData(1));
    // the days before the window that have a row are refreshed too, and fail with the range call
    expect(out.sync.failedDates).toEqual([...daysOf("2026-10-07", "2026-10-12"), "2026-10-19"]);
    expect(readCache().recoveryTo).toBe("2026-10-07");
    failingSleep.clear();
    api.getJson.mockClear();
    await dashboard.getDashboardData(1);
    expect(recoveryCalls().map(([, q]) => q.startDate)).toEqual(["2026-10-07", "2026-10-07"]);
    expect(readCache().recoveryTo).toBe("2026-10-26");
  });

  describe("recovery days before the window", () => {
    it("fetches an empty row again after a plain update left the window", async () => {
      emptyRowCache({ "2026-10-01": { date: "2026-10-01" } });
      await dashboard.getDashboardData(1);
      expect(recoveryCalls().map(([, q]) => [q.startDate, q.endDate])).toEqual([
        ["2026-10-01", "2026-10-20"],
        ["2026-10-01", "2026-10-20"],
      ]);
      expect(readCache().recovery["2026-10-01"]).toMatchObject({ sleepH: 7.5, rhr: 50 });
      expect(readCache().recoveryTo).toBe("2026-10-20");
    });

    it("does not ask for a day before the window that has no row", async () => {
      emptyRowCache({ "2026-09-01": oneRow("2026-09-01") });
      await dashboard.getDashboardData(1);
      expect(recoveryCalls().map(([, q]) => q.startDate)).toEqual(["2026-10-07", "2026-10-07"]);
      expect(readCache().recovery["2026-09-30"]).toBeUndefined();
      expect(readCache().recovery["2026-09-01"]).toEqual(oneRow("2026-09-01"));
    });

    it("holds recoveryTo back for a failed day before the window and asks for it next time", async () => {
      emptyRowCache({ "2026-10-01": { date: "2026-10-01" } });
      failingSleep.add("2026-10-01");
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.sync.failedDates).toEqual(["2026-10-01"]);
      expect(readCache().recoveryTo).toBe("2026-10-01");
      failingSleep.clear();
      api.getJson.mockClear();
      await dashboard.getDashboardData(1);
      expect(recoveryCalls().map(([, q]) => q.startDate)).toEqual(["2026-10-01", "2026-10-01"]);
      expect(readCache().recoveryTo).toBe("2026-10-20");
    });
  });

  describe("recovery from ranges", () => {
    it("asks each range once for the window, and no single day", async () => {
      await dashboard.getDashboardData(1);
      expect(recoveryCalls().map(([p, q]) => [p, q.startDate, q.endDate])).toEqual([
        [SLEEP_RANGE, "2026-10-13", "2026-10-26"],
        [SUMMARY_RANGE, "2026-10-13", "2026-10-26"],
      ]);
    });

    it("leaves the rows before the refresh day as they are", async () => {
      await dashboard.getDashboardData(52, false, true);
      answer({
        [SLEEP_RANGE]: (q) =>
          daysOf(q.startDate, q.endDate).map((calendarDate) => ({
            calendarDate,
            sleepTimeSeconds: 3600,
          })),
      });
      api.getJson.mockClear();
      const r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(52, false, true)));
      expect(r["2026-10-12"]).toMatchObject({ sleepH: 7.5 });
      expect(r["2026-10-13"]).toMatchObject({ sleepH: 1 });
      expect(recoveryCalls().map(([, q]) => q.startDate)).toEqual(["2026-10-13", "2026-10-13"]);
    });

    it("keeps the row of a cached day between two needed days", async () => {
      await dashboard.getDashboardData(52, false, true);
      const cache = readCache();
      cache.recovery["2026-10-08"] = { date: "2026-10-08", rhr: 99 };
      delete cache.recovery["2026-10-05"];
      writeFileSync(cacheFile(), JSON.stringify(cache));
      api.getJson.mockClear();
      const r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(52, false, true)));
      expect(recoveryCalls().map(([, q]) => [q.startDate, q.endDate])[0]).toEqual([
        "2026-10-05",
        "2026-10-26",
      ]);
      expect(r["2026-10-05"]).toMatchObject({ sleepH: 7.5, rhr: 50 });
      expect(r["2026-10-08"]).toEqual({ date: "2026-10-08", rhr: 99 });
    });

    it("gives a day left out of both answers a row of the date, and keeps what one answer has", async () => {
      answer({
        [SLEEP_RANGE]: (q) =>
          daysOf(q.startDate, q.endDate)
            .filter((d) => d !== "2026-10-20" && d !== "2026-10-21")
            .map((calendarDate) => ({ calendarDate, sleepTimeSeconds: 27000 })),
        [SUMMARY_RANGE]: (q) => ({
          data: daysOf(q.startDate, q.endDate)
            .filter((d) => d !== "2026-10-20" && d !== "2026-10-22")
            .map((calendarDate) => ({ calendarDate, heartRate: { restingValue: 50 } })),
        }),
      });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      const r = recoveryByDay(out);
      expect(r["2026-10-20"]).toEqual({ date: "2026-10-20" });
      expect(r["2026-10-21"]).toEqual({ date: "2026-10-21", rhr: 50 });
      expect(r["2026-10-22"]).toEqual({ date: "2026-10-22", sleepH: 7.5 });
      expect(out.sync.failedDays).toBe(0);
    });

    it("puts a night without a date on the day of its sleep need", async () => {
      answer({
        [SLEEP_RANGE]: () => [{ sleepNeed: { calendarDate: "2026-10-24", actual: 480 } }],
      });
      const r = recoveryByDay(JSON.parse(await dashboard.getDashboardData(1)));
      expect(r["2026-10-24"]).toEqual({ date: "2026-10-24", needH: 8, rhr: 50 });
    });

    it("adds nothing for a row without a date, outside the window, null or named __proto__", async () => {
      answer({
        [SLEEP_RANGE]: () => [
          { sleepTimeSeconds: 3600 },
          { calendarDate: "2026-01-01", sleepTimeSeconds: 3600 },
          null,
          { calendarDate: "__proto__", sleepTimeSeconds: 3600 },
        ],
        [SUMMARY_RANGE]: () => ({
          data: [
            { heartRate: { restingValue: 1 } },
            { calendarDate: "2026-01-01", heartRate: { restingValue: 1 } },
            null,
            { calendarDate: "__proto__", heartRate: { restingValue: 1 } },
          ],
        }),
      });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.recovery).toHaveLength(14);
      for (const r of out.recovery) expect(Object.keys(r)).toEqual(["date"]);
      expect(Object.keys(readCache().recovery)).not.toContain("__proto__");
      expect(Object.keys(readCache().recovery)).not.toContain("2026-01-01");
      expect(({} as Record<string, unknown>).sleepH).toBeUndefined();
      expect(({} as Record<string, unknown>).rhr).toBeUndefined();
    });

    it("keeps the old row, writes nothing from the other range, and fetches again when a range and its days fail", async () => {
      await dashboard.getDashboardData(1);
      answer({
        [SUMMARY_RANGE]: (q) => ({
          data: daysOf(q.startDate, q.endDate).map((calendarDate) => ({
            calendarDate,
            heartRate: { restingValue: 77 },
          })),
        }),
      });
      failingSleep.add("2026-10-25");
      failingSleep.add("2026-10-26");
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.sync.failedDates).toEqual(["2026-10-25", "2026-10-26"]);
      expect(recoveryByDay(out)["2026-10-26"]).toEqual({
        date: "2026-10-26",
        sleepH: 7.5,
        rhr: 50,
      });
      expect(readCache().recoveryTo).toBe("2026-10-25");
      failingSleep.clear();
      const again = JSON.parse(await dashboard.getDashboardData(1));
      expect(again.sync.failedDates).toEqual([]);
      expect(recoveryByDay(again)["2026-10-26"]).toMatchObject({ rhr: 77 });
      expect(readCache().recoveryTo).toBe("2026-10-26");
    });

    it("reads the days one by one when the ranges answer HTTP 400", async () => {
      answer({ [SLEEP_RANGE]: refuse, [SUMMARY_RANGE]: refuse });
      failingSleep.add("2026-10-26");
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.sync.failedDates).toEqual(["2026-10-26"]);
      expect(out.recovery).toHaveLength(13);
      expect(out.recovery[0]).toEqual({ date: "2026-10-13", sleepH: 7.5, rhr: 50 });
      expect(recoveryPaths()).toHaveLength(2 + 14 * 2);
    });

    it.each([
      ["a sleep range that is an object", { [SLEEP_RANGE]: () => ({}) }],
      ["a summary range that is a list", { [SUMMARY_RANGE]: () => [] }],
      ["a sleep range that is null", { [SLEEP_RANGE]: () => null }],
      ["a summary range that is null", { [SUMMARY_RANGE]: () => null }],
      ["a summary range with data null", { [SUMMARY_RANGE]: () => ({ data: null }) }],
      ["a summary range with data an empty object", { [SUMMARY_RANGE]: () => ({ data: {} }) }],
      ["a summary range that is an empty object", { [SUMMARY_RANGE]: () => ({}) }],
    ])("reads the days one by one for %s", async (_, over) => {
      answer(over);
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.sync.failedDates).toEqual([]);
      expect(out.recovery).toHaveLength(14);
      expect(out.recovery[0]).toEqual({ date: "2026-10-13", sleepH: 7.5, rhr: 50 });
      expect(recoveryPaths()).toContain("/sleep-service/sleep/dailySleep");
    });

    it.each([
      ["sleep", SLEEP_RANGE],
      ["summary", SUMMARY_RANGE],
    ])("reads the days one by one when the %s range answers a bare string", async (_, path) => {
      answer({ [path]: () => "oops" });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.sync.failedDates).toEqual([]);
      expect(out.recovery).toHaveLength(14);
      expect(out.recovery[0]).toEqual({ date: "2026-10-13", sleepH: 7.5, rhr: 50 });
      expect(recoveryPaths()).toContain("/sleep-service/sleep/dailySleep");
    });

    it.each([
      ["a network failure", new GarminApiError("Network error calling /x: down")],
      ["a refused key", new KeyRefusedError("key refused")],
      ["HTTP 429", new GarminApiError("GET /x -> HTTP 429: slow down", 429)],
    ])("does not read the days one by one after %s", async (_, error) => {
      answer({
        [SLEEP_RANGE]: () => {
          throw error;
        },
      });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(recoveryCalls()).toHaveLength(2);
      expect(out.sync.failedDates).toEqual(daysOf("2026-10-13", "2026-10-26"));
      expect(out.recovery).toEqual([]);
    });

    it.each([
      ["sleep", SLEEP_RANGE, 403],
      ["sleep", SLEEP_RANGE, 404],
      ["sleep", SLEEP_RANGE, 500],
      ["sleep", SLEEP_RANGE, 503],
      ["summary", SUMMARY_RANGE, 500],
    ])("reads the days one by one when the %s range answers HTTP %i", async (_, path, status) => {
      answer({
        [path]: () => {
          throw new GarminApiError(`GET range -> HTTP ${status}: no`, status);
        },
      });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.sync.failedDates).toEqual([]);
      expect(out.recovery).toHaveLength(14);
      expect(out.recovery[0]).toEqual({ date: "2026-10-13", sleepH: 7.5, rhr: 50 });
      expect(recoveryPaths()).toHaveLength(2 + 14 * 2);
    });

    it.each([
      ["a network failure", new GarminApiError("Network error calling /x: down")],
      ["a refused key", new KeyRefusedError("key refused")],
      ["HTTP 429", new GarminApiError("GET /x -> HTTP 429: slow down", 429)],
    ])("does not read the days one by one after %s on the summary range", async (_, error) => {
      answer({
        [SUMMARY_RANGE]: () => {
          throw error;
        },
      });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(recoveryCalls()).toHaveLength(2);
      expect(recoveryPaths()).toEqual([SLEEP_RANGE, SUMMARY_RANGE]);
      expect(out.sync.failedDates).toEqual(daysOf("2026-10-13", "2026-10-26"));
      expect(out.recovery).toEqual([]);
    });

    it("gives a row of the date to each day when both ranges answer lists with no row", async () => {
      answer({ [SLEEP_RANGE]: () => [], [SUMMARY_RANGE]: () => ({ data: [] }) });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.recovery).toEqual(daysOf("2026-10-13", "2026-10-26").map((date) => ({ date })));
      expect(out.sync.failedDates).toEqual([]);
      expect(recoveryCalls()).toHaveLength(2);
    });

    it("passes on an error that is not a Garmin error from a day read after a range fails", async () => {
      answer({
        [SLEEP_RANGE]: () => {
          throw new GarminApiError("GET range -> HTTP 500: down", 500);
        },
        "/sleep-service/sleep/dailySleep": () => {
          throw new TypeError("bug in a day");
        },
      });
      await expect(dashboard.getDashboardData(1)).rejects.toThrow("bug in a day");
    });
  });

  describe("recovery history", () => {
    // today is Monday 2026-10-26: 52 weeks start on 2025-10-27, 365 days, 12 spans of at most 31 days
    // (11 of 31 days and the newest of 24, from 2026-10-03), so 24 range requests
    const FIRST = "2025-10-27";
    const NEWEST = "2026-10-03";
    it("asks for the last 14 days only, and keeps whole rows, without the setting", async () => {
      rich();
      const out = JSON.parse(await dashboard.getDashboardData(52));
      expect(recoveryCalls().map(([p, q]) => [p, q.startDate, q.endDate])).toEqual([
        [SLEEP_RANGE, "2026-10-13", "2026-10-26"],
        [SUMMARY_RANGE, "2026-10-13", "2026-10-26"],
      ]);
      expect(out.recovery).toHaveLength(14);
      for (const r of out.recovery) {
        expect(r).toEqual(readCache().recovery[r.date]);
        expect(r).toHaveProperty("bbHigh", 53);
      }
    });

    it("asks for every span of the period, the newest first, and gives a row for each day", async () => {
      const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
      const asked = sleepSpans();
      expect(recoveryCalls()).toHaveLength(24);
      expect(asked).toHaveLength(12);
      expect(asked[0]).toEqual([NEWEST, "2026-10-26"]);
      const starts = asked.map(([start]) => start);
      expect(starts).toEqual(starts.toSorted().toReversed());
      const oldestFirst = asked.toReversed();
      expect(oldestFirst[0][0]).toBe(FIRST);
      oldestFirst.forEach(([start, end], i) => {
        expect(daysOf(start, end).length).toBeLessThanOrEqual(31);
        if (i > 0) expect(start).toBe(addDays(oldestFirst[i - 1][1], 1));
      });
      expect(oldestFirst.at(-1)![1]).toBe("2026-10-26");
      const summaries = recoveryCalls().filter(([p]) => p === SUMMARY_RANGE);
      expect(summaries.map(([, q]) => [q.startDate, q.endDate])).toEqual(asked);
      expect(out.recovery.map((r: { date: string }) => r.date)).toEqual(
        daysOf(FIRST, "2026-10-26"),
      );
      expect(out.recovery).toHaveLength(365);
    });

    it("keeps whole rows for the last 14 days and short rows for the older days, and whole rows in the cache", async () => {
      rich();
      const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
      const rows = recoveryByDay(out);
      const cache = readCache().recovery;
      expect(rows["2026-10-20"]).toEqual(cache["2026-10-20"]);
      expect(rows["2026-10-13"]).toHaveProperty("bbHigh", 53);
      expect(rows["2026-10-12"]).toEqual({
        date: "2026-10-12",
        sleepH: 7.5,
        sleepScore: 80,
        rhr: 50,
      });
      // a field that the day does not have is not in the short row either
      expect(rows["2026-01-05"]).toEqual({ date: "2026-01-05", sleepH: 7.5, rhr: 50 });
      expect(Object.keys(cache["2026-01-05"]).toSorted()).toEqual(
        [
          "bbHigh",
          "bbLow",
          "bedMin",
          "date",
          "deep",
          "needH",
          "rhr",
          "sleepH",
          "stepGoal",
          "steps",
          "stress",
        ].toSorted(),
      );
      expect(cache["2026-01-06"]).toMatchObject({ deep: 1.67, bbHigh: 53, needH: 7.5, stress: 31 });
    });

    it("keeps 14 rows for a period shorter than 14 days", async () => {
      const out = JSON.parse(await dashboard.getDashboardData(1, false, true));
      expect(out.recovery).toHaveLength(14);
      expect(out.recovery[0].date).toBe("2026-10-13");
      expect(sleepSpans()).toEqual([["2026-10-13", "2026-10-26"]]);
    });

    it("keeps the cache of a long page in a 14-day update, and the next long update asks for 14 days", async () => {
      await dashboard.getDashboardData(52, false, true);
      await dashboard.getDashboardData(1);
      expect(Object.keys(readCache().recovery)).toHaveLength(365);
      api.getJson.mockClear();
      const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
      expect(recoveryCalls()).toHaveLength(2);
      expect(sleepSpans()).toEqual([["2026-10-13", "2026-10-26"]]);
      expect(out.recovery).toHaveLength(365);
    });

    it.each([
      ["HTTP 429", new GarminApiError("GET /x -> HTTP 429: slow down", 429)],
      ["a network failure", new GarminApiError("Network error calling /x: down")],
    ])(
      "stops after %s, keeps the saved rows and fetches only the rest next time",
      async (_, error) => {
        let pairs = 0;
        answer({
          [SLEEP_RANGE]: (q) => {
            if (++pairs === 2) throw error;
            return fakeGarmin(SLEEP_RANGE, q);
          },
        });
        const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
        // the second pair failed: no more request after it
        expect(recoveryCalls()).toHaveLength(4);
        expect(warns()).toEqual([
          expect.stringMatching(/^Recovery data of 2026-09-02 to 2026-10-02 not fetched/),
        ]);
        expect(out.recovery.map((r: { date: string }) => r.date)).toEqual(
          daysOf(NEWEST, "2026-10-26"),
        );
        const failed = daysOf(FIRST, "2026-10-02");
        expect(out.sync.failedDates).toEqual(failed);
        expect(out.sync.failedDays).toBe(341);
        restore();
        api.getJson.mockClear();
        const again = JSON.parse(await dashboard.getDashboardData(52, false, true));
        const days = sleepSpans().flatMap(([a, b]) => daysOf(a, b));
        expect(days.toSorted()).toEqual([...failed, ...daysOf("2026-10-13", "2026-10-26")]);
        expect(again.sync.failedDates).toEqual([]);
        expect(again.recovery).toHaveLength(365);
      },
    );

    it("reads only the last 14 days one by one when the ranges answer HTTP 400, and leaves the older days to the next update", async () => {
      answer({ [SLEEP_RANGE]: refuse, [SUMMARY_RANGE]: refuse });
      const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
      const rangeCalls = recoveryCalls().filter(([p]) => p === SLEEP_RANGE || p === SUMMARY_RANGE);
      expect(rangeCalls).toHaveLength(24);
      expect(recoveryCalls()).toHaveLength(24 + 28);
      const week = daysOf("2026-10-13", "2026-10-26");
      const days = (path: string, key: string) =>
        recoveryCalls()
          .filter(([p]) => p === path)
          .map(([, q]) => q[key]);
      expect(days("/sleep-service/sleep/dailySleep", "date")).toEqual(week);
      expect(days("/usersummary-service/usersummary/daily", "calendarDate")).toEqual(week);
      expect(out.recovery).toHaveLength(14);
      for (const r of out.recovery) {
        expect(r).toEqual({ date: r.date, sleepH: 7.5, rhr: 50 });
        expect(r).toEqual(readCache().recovery[r.date]);
      }
      expect(out.sync.failedDates).toEqual(daysOf(FIRST, "2026-10-12"));
      // one line for each failed span, none for each day
      expect(warns()).toHaveLength(12);
      expect(warns()[0]).toMatch(/^Recovery data of 2026-10-03 to 2026-10-26 not fetched/);
    });

    it.each([
      ["HTTP 429", new GarminApiError("GET /x -> HTTP 429: slow down", 429), 365],
      ["HTTP 500", new GarminApiError("GET /x -> HTTP 500: down", 500), 351],
    ])(
      "restarts from the earliest failed day that has a row after %s",
      async (_, error, failedDays) => {
        mkdirSync(dataDir, { recursive: true });
        writeFileSync(
          cacheFile(),
          JSON.stringify({
            recoveryTo: "2025-12-01",
            recovery: { "2026-02-01": oneRow("2026-02-01"), "2026-10-19": oneRow("2026-10-19") },
          }),
        );
        answer({
          [SLEEP_RANGE]: () => {
            throw error;
          },
        });
        const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
        // the earliest failed day has no row, and the newest span fails first
        expect(out.sync.failedDays).toBe(failedDays);
        expect(out.sync.failedDates[0]).toBe(FIRST);
        expect(readCache().recoveryTo).toBe("2026-02-01");
      },
    );

    it("gives 14 whole rows in an update without the setting that follows one with it, and keeps the cache", async () => {
      rich();
      await dashboard.getDashboardData(52, false, true);
      const out = JSON.parse(await dashboard.getDashboardData(52));
      expect(out.recovery).toHaveLength(14);
      for (const r of out.recovery) {
        expect(r).toEqual(readCache().recovery[r.date]);
        expect(r).toHaveProperty("bbHigh", 53);
      }
      expect(Object.keys(readCache().recovery)).toHaveLength(365);
    });

    it("keeps whole rows for the last 14 days, fails the older days and asks for them again, after HTTP 400 and then HTTP 429", async () => {
      let pairs = 0;
      answer({
        [SLEEP_RANGE]: (q) => {
          pairs++;
          if (pairs === 1) throw new GarminApiError("GET range -> HTTP 400: no", 400);
          if (pairs === 2) throw new GarminApiError("GET range -> HTTP 429: slow down", 429);
          return fakeGarmin(SLEEP_RANGE, q);
        },
      });
      const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
      expect(
        recoveryCalls().filter(([p]) => p === SLEEP_RANGE || p === SUMMARY_RANGE),
      ).toHaveLength(4);
      expect(out.recovery.map((r: { date: string }) => r.date)).toEqual(
        daysOf("2026-10-13", "2026-10-26"),
      );
      for (const r of out.recovery) expect(r).toEqual({ date: r.date, sleepH: 7.5, rhr: 50 });
      const failed = daysOf(FIRST, "2026-10-12");
      expect(out.sync.failedDates).toEqual(failed);
      expect(new Set(out.sync.failedDates).size).toBe(failed.length);
      restore();
      api.getJson.mockClear();
      const again = JSON.parse(await dashboard.getDashboardData(52, false, true));
      const days = sleepSpans().flatMap(([a, b]) => daysOf(a, b));
      // a span may cover a day that has its row: every failed day is asked for again
      expect(failed.filter((day) => !days.includes(day))).toEqual([]);
      expect(again.sync.failedDates).toEqual([]);
      expect(again.recovery).toHaveLength(365);
    });

    it("saves the older rows and fails only the days of the newest span when only the newest span fails", async () => {
      for (const day of daysOf(NEWEST, "2026-10-26")) failingSleep.add(day);
      const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
      expect(out.sync.failedDates).toEqual(daysOf(NEWEST, "2026-10-26"));
      expect(out.recovery.map((r: { date: string }) => r.date)).toEqual(
        daysOf(FIRST, "2026-10-02"),
      );
      expect(Object.keys(readCache().recovery)).toHaveLength(341);
      expect(readCache().recovery["2026-10-02"]).toMatchObject({ sleepH: 7.5 });
    });

    it.each([["oops"], [null], [7]])(
      "does not throw for a cached older row that is %j, and keeps the whole row beside it short",
      async (broken) => {
        mkdirSync(dataDir, { recursive: true });
        writeFileSync(
          cacheFile(),
          JSON.stringify({
            recoveryTo: "2026-10-26",
            recovery: {
              "2026-02-01": broken,
              "2026-02-02": { date: "2026-02-02", sleepH: 6, rhr: 49, bbHigh: 80 },
            },
          }),
        );
        const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
        const rows = recoveryByDay(out);
        expect(rows["2026-02-02"]).toEqual({ date: "2026-02-02", sleepH: 6, rhr: 49 });
        // the broken row gives an empty short row, which has no date
        expect(out.recovery).toContainEqual({});
      },
    );

    it("keeps a row with no recovery field as a row of its date", async () => {
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(
        cacheFile(),
        JSON.stringify({
          recoveryTo: "2026-10-26",
          recovery: { "2026-02-03": { date: "2026-02-03" } },
        }),
      );
      const out = JSON.parse(await dashboard.getDashboardData(52, false, true));
      expect(recoveryByDay(out)["2026-02-03"]).toEqual({ date: "2026-02-03" });
    });

    it("keeps its own line for a day that fails after a failed range", async () => {
      answer({ [SLEEP_RANGE]: refuse, [SUMMARY_RANGE]: refuse });
      failingSleep.add("2026-10-26");
      await dashboard.getDashboardData(1);
      expect(warns()).toEqual([
        expect.stringMatching(/^Recovery data of 2026-10-13 to 2026-10-26 not fetched/),
        expect.stringMatching(/^Recovery data of 2026-10-26 not fetched/),
      ]);
    });
  });

  it("passes on an error that is not a Garmin error, in the recovery days and the optional parts", async () => {
    for (const prefix of ["/sleep-service", "/biometric-service/heartRateZones"]) {
      api.getJson.mockImplementation(async (path, q) => {
        if (path.startsWith(prefix)) throw new TypeError(`bug in ${prefix}`);
        return fakeGarmin(path, q);
      });
      await expect(dashboard.getDashboardData(1)).rejects.toThrow(`bug in ${prefix}`);
    }
  });

  it("reads an activity id that Garmin sends as a string of digits", async () => {
    garminActivities = [{ ...activity(1, "2026-10-20", "strength_training"), activityId: "77" }];
    await dashboard.getDashboardData(1);
    expect(api.getBytes.mock.calls.map(([path]) => path)).toContain(
      "/download-service/files/activity/77",
    );
  });

  it("builds the dashboard without zones and fitness age when they fail", async () => {
    failing.add("/biometric-service/heartRateZones");
    failing.add("/fitnessage-service/");
    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(out.zones).toBeNull();
    expect(out.fitnessAge).toBeNull();
    expect(out.sync.failedSections).toEqual(["zones", "fitnessAge"]);
    expect(Array.isArray(out.activities)).toBe(true);
  });

  it("passes on the profile locale as a language tag, and leaves out one it cannot read", async () => {
    expect(JSON.parse(await dashboard.getDashboardData(1)).locale).toBe("en");
    locale = "pt_BR";
    expect(JSON.parse(await dashboard.getDashboardData(1)).locale).toBe("pt-BR");
    locale = undefined;
    expect(JSON.parse(await dashboard.getDashboardData(1))).not.toHaveProperty("locale");
    locale = "bad locale";
    expect(JSON.parse(await dashboard.getDashboardData(1))).not.toHaveProperty("locale");
  });

  it("passes on a known measurement system only, and builds without it when the settings fail", async () => {
    units = "statute_uk";
    expect(JSON.parse(await dashboard.getDashboardData(1)).units).toBe("statute_uk");
    units = "nautical";
    expect(JSON.parse(await dashboard.getDashboardData(1))).not.toHaveProperty("units");
    failing.add("/userprofile-service/");
    const out = JSON.parse(await dashboard.getDashboardData(1));
    expect(out).not.toHaveProperty("units");
    expect(out.sync.failedSections).toEqual(["units"]);
    expect(Array.isArray(out.activities)).toBe(true);
  });

  describe("a failed call keeps the last good profile values", () => {
    it("keeps the zones of the last good update when the zones call fails", async () => {
      const first = await get();
      failing.add("/biometric-service/heartRateZones");
      const out = await get();
      expect(out.zones).toEqual(first.zones);
      expect(out.zones).toEqual([{ zone: 1 }]);
      expect(out.sync.failedSections).toContain("zones");
    });

    it("keeps the units and the language when the settings call fails", async () => {
      await profile();
      failing.add("/userprofile-service/");
      const out = await get();
      expect(out.units).toBe("statute_us");
      expect(out.locale).toBe("pt-BR");
      expect(out.sync.failedSections).toEqual(["units"]);
    });

    it("gives no fitness age when its call fails after a good one", async () => {
      expect((await get()).fitnessAge).toEqual({ fitnessAge: 40 });
      failing.add("/fitnessage-service/");
      const out = await get();
      expect(out.fitnessAge).toBeNull();
      expect(out.sync.failedSections).toContain("fitnessAge");
    });

    it("saves the values in the cache and reads them in a new dashboard", async () => {
      await profile();
      expect(readCache()).toMatchObject({
        units: "statute_us",
        locale: "pt-BR",
        zones: [{ zone: 1 }],
      });
      failing.add("/userprofile-service/");
      failing.add("/biometric-service/heartRateZones");
      const client = api as unknown as GarminApiClient;
      dashboard = new GarminDashboard(new GarminTools(client, dataDir), client, dataDir);
      const out = await get();
      expect(out).toMatchObject({ units: "statute_us", locale: "pt-BR", zones: [{ zone: 1 }] });
    });

    it("keeps only the units and the language of the settings answer", async () => {
      api.getJson.mockImplementation(async (path, q) =>
        path === "/userprofile-service/userprofile/settings"
          ? { measurementSystem: "metric", preferredLocale: "en", birthDate: "1900-02-03" }
          : fakeGarmin(path, q),
      );
      await get();
      expect(JSON.stringify(readCache())).not.toContain("1900-02-03");
    });

    it("does not bring back an old unit after a settings answer without a valid one", async () => {
      await profile();
      units = "nautical";
      expect(await get()).not.toHaveProperty("units");
      failing.add("/userprofile-service/");
      const out = await get();
      expect(out).not.toHaveProperty("units");
      expect(out.locale).toBe("pt-BR");
    });

    it("leaves out damaged cached values when the settings call fails", async () => {
      writeFileSync(cacheFile(), JSON.stringify({ units: 5, locale: "bad locale" }));
      failing.add("/userprofile-service/");
      const out = await get();
      expect(out).not.toHaveProperty("units");
      expect(out).not.toHaveProperty("locale");
    });

    it("leaves out a cached locale that is not a string", async () => {
      writeFileSync(cacheFile(), JSON.stringify({ locale: 5 }));
      failing.add("/userprofile-service/");
      expect(await get()).not.toHaveProperty("locale");
    });

    it("keeps the cached zones when Garmin answers null, and adds no failed section", async () => {
      await get();
      api.getJson.mockImplementation(async (path, q) =>
        path === "/biometric-service/heartRateZones/v2" ? null : fakeGarmin(path, q),
      );
      const out = await get();
      expect(out.zones).toEqual([{ zone: 1 }]);
      expect(out.sync.failedSections).not.toContain("zones");
    });
  });

  it("builds the dashboard without HRV when a range fails, and fetches it again next time", async () => {
    failing.add("/hrv-service/");
    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(out.hrv).toEqual([]);
    expect(out.sync.failedSections).toEqual(["hrv"]);
    failing.clear();
    const again = JSON.parse(await dashboard.getDashboardData(2));
    expect(again.hrv.length).toBeGreaterThan(0);
  });

  it("keeps the previous weeks compact, most recent first", async () => {
    garminActivities = [
      activity(5, "2026-09-25", "running", { activityTrainingLoad: 80.26, averageHR: 150 }),
      activity(6, "2026-10-05", "cycling", { sportTypeId: 2 }),
    ];
    const out = JSON.parse(await dashboard.getDashboardData(2));
    expect(out.previousActivities).toEqual([
      {
        id: 6,
        start: "2026-10-05 07:00:00",
        name: "A6",
        type: "cycling",
        sport: "cycling",
        km: 5,
        duration: "25:00",
      },
      {
        id: 5,
        start: "2026-09-25 07:00:00",
        name: "A5",
        type: "running",
        sport: "running",
        km: 5,
        duration: "25:00",
        avgHR: 150,
        trainingLoad: 80.3,
      },
    ]);
  });

  it("keeps the name of a previous row, and no name when the activity has none", async () => {
    garminActivities = [
      activity(5, "2026-09-25"),
      { ...activity(6, "2026-09-26"), activityName: undefined },
    ];
    const out = JSON.parse(await dashboard.getDashboardData(2));
    const byId = (id: number) => out.previousActivities.find((r: { id: number }) => r.id === id);
    expect(byId(5).name).toBe("A5");
    expect(byId(6)).not.toHaveProperty("name");
  });

  describe("a rate limit or a network failure stops the requests", () => {
    const HRV = "/hrv-service/hrv/daily/";
    const ZONES = "/biometric-service/heartRateZones/v2";
    const SETTINGS = "/userprofile-service/userprofile/settings";
    /** The paths of the calls after the activity search, apart from the recovery ones. */
    const optionalCalls = () =>
      [ZONES, SETTINGS].flatMap((p) => callsTo(p)).concat(callsTo("/fitnessage-service"));

    it.each([
      ["HTTP 429", rateLimit()],
      ["a network failure", new GarminApiError("Network error calling /x: down")],
    ])("asks for nothing more after %s on the first HRV chunk", async (_, error) => {
      api.getJson.mockImplementation(async (path, q) => {
        if (String(path).startsWith(HRV)) throw error;
        return fakeGarmin(path, q);
      });
      const out = JSON.parse(await dashboard.getDashboardData(52));
      // 52 weeks are 14 chunks of 4 weeks: only the first is asked for
      expect(callsTo(HRV)).toHaveLength(1);
      expect(recoveryCalls()).toHaveLength(0);
      expect(optionalCalls()).toHaveLength(0);
      expect(out.sync.failedSections).toEqual(["hrv", "zones", "fitnessAge", "units"]);
      expect(out.sync.failedDates).toEqual(daysOf("2026-10-13", "2026-10-26"));
      expect(out.sync.stoppedEarly).toBe(true);
      // 1 activity page + 1 HRV chunk
      expect(out.sync.garminCalls).toBe(2);
    });

    it("goes on after HTTP 500 on the first HRV chunk", async () => {
      failing = new Set([HRV]);
      const out = JSON.parse(await dashboard.getDashboardData(52));
      expect(callsTo(HRV)).toHaveLength(14);
      expect(recoveryCalls().length).toBeGreaterThan(0);
      expect(optionalCalls()).toHaveLength(3);
      expect(out.sync.failedSections).toEqual(["hrv"]);
      expect(out.sync.stoppedEarly).toBe(false);
    });

    it("asks for no zones, fitness age, settings or .FIT file after HTTP 429 on a recovery range", async () => {
      garminActivities = [activity(1, "2026-10-26", "strength_training")];
      answer({
        [SLEEP_RANGE]: () => {
          throw rateLimit();
        },
      });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(optionalCalls()).toHaveLength(0);
      expect(api.getBytes).not.toHaveBeenCalled();
      expect(out.sync).toMatchObject({
        stoppedEarly: true,
        failedDetails: 1,
        failedSections: ["zones", "fitnessAge", "units"],
      });
      expect(out.activities[0].detailError).toBe("Not downloaded: Garmin stopped answering");
    });

    it("asks for no later day after HTTP 429 on one day read after a range failed", async () => {
      let sleeps = 0;
      answer({
        [SLEEP_RANGE]: () => {
          throw new GarminApiError("GET range -> HTTP 500: down", 500);
        },
        "/sleep-service/sleep/dailySleep": (q) => {
          if (++sleeps === 3) throw rateLimit();
          return fakeGarmin("/sleep-service/sleep/dailySleep", q);
        },
      });
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(sleeps).toBe(3);
      expect(out.sync.failedDates).toEqual(daysOf("2026-10-15", "2026-10-26"));
      expect(out.sync.stoppedEarly).toBe(true);
      expect(optionalCalls()).toHaveLength(0);
    });

    describe("in the details of the sessions", () => {
      it("stops downloading after HTTP 429 on the third file, and reports the sessions without details", async () => {
        garminActivities = fiveSessions();
        const ok = await api.getBytes();
        api.getBytes.mockClear();
        api.getBytes
          .mockResolvedValueOnce(ok)
          .mockResolvedValueOnce(ok)
          .mockRejectedValueOnce(rateLimit());
        const out = JSON.parse(await dashboard.getDashboardData(1));
        expect(api.getBytes).toHaveBeenCalledTimes(3);
        expect(out.sync).toMatchObject({ failedDetails: 3, stoppedEarly: true });
        expect(out.activities.map((a: { detailError?: string }) => !!a.detailError)).toEqual([
          false,
          false,
          true,
          true,
          true,
        ]);
        // the refused attempt counts too: it was a request
        expect(out.sync.fitDownloads).toBe(3);
      });

      it("still reads a .FIT file that is saved after the stop", async () => {
        garminActivities = [activity(101, "2026-10-26"), activity(102, "2026-10-25")];
        const tools = new GarminTools(api as unknown as GarminApiClient, dataDir);
        await tools.fetchFit(102);
        api.getBytes.mockClear();
        api.getBytes.mockRejectedValue(rateLimit());
        const out = JSON.parse(await dashboard.getDashboardData(1));
        expect(api.getBytes).toHaveBeenCalledTimes(1);
        const [first, second] = out.activities;
        expect(first.detailError).toMatch(/HTTP 429/);
        expect(second.laps).toHaveLength(1);
        expect(second).not.toHaveProperty("detailError");
        expect(out.sync).toMatchObject({ failedDetails: 1, stoppedEarly: true });
      });

      it("goes on after HTTP 404 on one file", async () => {
        garminActivities = fiveSessions().slice(0, 3);
        const ok = await api.getBytes();
        api.getBytes.mockClear();
        api.getBytes
          .mockRejectedValueOnce(new GarminApiError("GET /x -> HTTP 404: gone", 404))
          .mockResolvedValue(ok);
        const out = JSON.parse(await dashboard.getDashboardData(1));
        expect(api.getBytes).toHaveBeenCalledTimes(3);
        expect(out.sync).toMatchObject({ failedDetails: 1, stoppedEarly: false });
        expect(out.activities[0].detailError).toMatch(/HTTP 404/);
        expect(out.activities[1].exercises).toHaveLength(1);
      });

      it("goes on after a download that is not a .FIT file", async () => {
        garminActivities = fiveSessions().slice(0, 3);
        const ok = await api.getBytes();
        api.getBytes.mockClear();
        api.getBytes.mockResolvedValueOnce(new Uint8Array(3)).mockResolvedValue(ok);
        const out = JSON.parse(await dashboard.getDashboardData(1));
        expect(api.getBytes).toHaveBeenCalledTimes(3);
        expect(out.sync).toMatchObject({ failedDetails: 1, stoppedEarly: false });
        expect(out.activities[0].detailError).toMatch(/is not a \.FIT file/);
        expect(out.activities[1].exercises).toHaveLength(1);
        expect(out.activities[2].exercises).toHaveLength(1);
      });

      it("goes on after a saved file that does not decode, on every update", async () => {
        garminActivities = fiveSessions().slice(0, 3);
        const ok = await api.getBytes();
        // a valid header and a wrong CRC
        mkdirSync(join(dataDir, "fit"), { recursive: true });
        writeFileSync(
          join(dataDir, "fit", "1.fit"),
          ok.map((v: number, i: number) => (i === ok.length - 1 ? v ^ 0xff : v)),
        );
        api.getBytes.mockClear();
        const first = JSON.parse(await dashboard.getDashboardData(1));
        // sessions 2 and 3 download
        expect(api.getBytes).toHaveBeenCalledTimes(2);
        expect(first.sync).toMatchObject({ failedDetails: 1, stoppedEarly: false });
        expect(first.activities[0].detailError).toMatch(/^Cannot decode the \.FIT file of 1/);
        expect(first.activities[2].exercises).toHaveLength(1);
        api.getBytes.mockClear();
        const second = JSON.parse(await dashboard.getDashboardData(1));
        expect(api.getBytes).not.toHaveBeenCalled();
        expect(second.sync).toMatchObject({ failedDetails: 1, stoppedEarly: false });
        expect(second.activities[1].exercises).toHaveLength(1);
      });

      it("counts an error that is no Garmin error as a failed detail and does not stop the others", async () => {
        garminActivities = fiveSessions().slice(0, 2);
        const ok = await api.getBytes();
        api.getBytes.mockClear();
        api.getBytes.mockRejectedValueOnce(new Error("disk full")).mockResolvedValue(ok);
        const out = JSON.parse(await dashboard.getDashboardData(1));
        expect(api.getBytes).toHaveBeenCalledTimes(2);
        expect(out.sync).toMatchObject({ failedDetails: 1, stoppedEarly: false });
        expect(out.activities[0].detailError).toEqual(expect.any(String));
        expect(out.activities[1]).not.toHaveProperty("detailError");
        // sets not read: no plan verdicts, not even null
        expect(out.activities[0]).not.toHaveProperty("planVerdicts");
        expect(out.activities[1].planVerdicts).toBeNull();
      });

      it("gives each strength session the verdicts of its plan, from the file it has", async () => {
        garminActivities = fiveSessions().slice(0, 2);
        const ok = await api.getBytes();
        const M = Profile.MesgNum;
        const squat = { category: [28], categorySubtype: [6], wktStepIndex: 1 };
        const planned = fitFile(
          [M.WORKOUT, { wktName: "Legs" }],
          // a warm-up (no verdict), 2 sets of 5 back squats, then 1 set of bench press
          [
            M.WORKOUT_STEP,
            { messageIndex: 0, intensity: 2, durationType: 5, exerciseCategory: 28 },
          ],
          [
            M.WORKOUT_STEP,
            {
              messageIndex: 1,
              intensity: 0,
              durationType: 29,
              durationValue: 5,
              exerciseCategory: 28,
              exerciseName: 6,
            },
          ],
          [M.WORKOUT_STEP, { messageIndex: 2, durationType: 6, durationValue: 1, targetValue: 2 }],
          [
            M.WORKOUT_STEP,
            {
              messageIndex: 3,
              intensity: 0,
              durationType: 29,
              durationValue: 10,
              exerciseCategory: 0,
            },
          ],
          [M.SET, { setType: 1, repetitions: 5, weight: 60, ...squat }],
          [M.SET, { setType: 1, repetitions: 5, weight: 60, ...squat }],
          // the lap of the default file, so both sessions have the same fields
          [M.LAP, { totalDistance: 1000, totalTimerTime: 300 }],
        );
        api.getBytes.mockClear();
        api.getBytes.mockResolvedValueOnce(planned).mockResolvedValue(ok);
        const out = JSON.parse(await dashboard.getDashboardData(1));
        const [withPlan, without] = out.activities;
        expect(withPlan.planVerdicts).toEqual([
          { exercise: "Barbell Back Squat", verdict: "hit", why: [] },
          { exercise: "Bench Press", verdict: "miss", why: ["sets"] },
        ]);
        expect(without.planVerdicts).toBeNull();
        // the sets are as in getActivitySets, and only the new field is added
        const tools = new GarminTools(api as unknown as GarminApiClient, dataDir);
        expect(withPlan.exercises).toEqual(JSON.parse(await tools.getActivitySets(1)).exercises);
        expect(Object.keys(withPlan).toSorted()).toEqual(Object.keys(without).toSorted());
        // like the sets, the verdicts are read again on each update, never cached
        expect(readFileSync(join(dataDir, "dashboard-cache.json"), "utf8")).not.toContain(
          "planVerdicts",
        );
      });
      it("gives each run whose laps are read the verdicts of its plan, with no new download", async () => {
        garminActivities = [
          activity(1, "2026-10-26"),
          activity(2, "2026-10-25"),
          activity(3, "2026-10-24", "strength_training"),
          // past the 3 newest, not a race, 5 km, no saved file: laps not read
          activity(4, "2026-10-23"),
        ];
        const ok = await api.getBytes();
        api.getBytes.mockClear();
        api.getBytes
          .mockResolvedValueOnce(plannedRun())
          .mockResolvedValueOnce(freeRun())
          .mockResolvedValue(ok);
        const out = JSON.parse(await dashboard.getDashboardData(1));
        // the 3 newest, as without the verdicts
        expect(api.getBytes).toHaveBeenCalledTimes(3);
        expect(out.sync.fitDownloads).toBe(3);
        const [planned, free, strength, unread] = out.activities;
        expect(planned.planVerdicts).toEqual(RUN_VERDICTS);
        expect(planned.laps).toHaveLength(6);
        expect(free.planVerdicts).toBeNull();
        // the strength verdicts come from the sets, not from the laps
        expect(strength.planVerdicts).toBeNull();
        expect(strength.laps).toHaveLength(1);
        expect(unread).not.toHaveProperty("planVerdicts");
        expect(unread).not.toHaveProperty("laps");
        expect(readFileSync(join(dataDir, "dashboard-cache.json"), "utf8")).not.toContain(
          "planVerdicts",
        );
      });

      it("reports an older run whose saved file does not decode, and goes on", async () => {
        garminActivities = [1, 2, 3, 4, 5].map((n) => activity(n, `2026-10-2${7 - n}`));
        const tools = new GarminTools(api as unknown as GarminApiClient, dataDir);
        api.getBytes.mockResolvedValueOnce(plannedRun());
        await tools.fetchFit(5);
        // run 4: a valid header and a wrong CRC
        const ok = plannedRun();
        writeFileSync(
          join(dataDir, "fit", "4.fit"),
          ok.map((v: number, i: number) => (i === ok.length - 1 ? v ^ 0xff : v)),
        );
        api.getBytes.mockClear();
        const out = JSON.parse(await dashboard.getDashboardData(1));
        expect(api.getBytes).toHaveBeenCalledTimes(3);
        expect(out.sync).toMatchObject({ failedDetails: 1, stoppedEarly: false });
        const [, , , bad, saved] = out.activities;
        expect(bad.detailError).toMatch(/^Cannot decode the \.FIT file of 4/);
        expect(bad).not.toHaveProperty("planVerdicts");
        expect(saved.planVerdicts).toEqual(RUN_VERDICTS);
      });

      it("gives a planned run with no target to check an empty list", async () => {
        garminActivities = [activity(1, "2026-10-26")];
        const M = Profile.MesgNum;
        api.getBytes.mockResolvedValueOnce(
          fitFile(
            [M.WORKOUT, { wktName: "Easy" }],
            [M.WORKOUT_STEP, { messageIndex: 0, intensity: "active", targetType: "open" }],
            [M.LAP, { totalDistance: 1000, totalTimerTime: 300, wktStepIndex: 0 }],
            [M.SESSION, { sport: "running" }],
          ),
        );
        const out = JSON.parse(await dashboard.getDashboardData(1));
        expect(out.activities[0].planVerdicts).toEqual([]);
      });

      it("reads the plan of an older run from its saved file, without its laps", async () => {
        garminActivities = [
          activity(1, "2026-10-26"),
          activity(2, "2026-10-25"),
          activity(3, "2026-10-24"),
          activity(4, "2026-10-23"),
          activity(5, "2026-10-22"),
          // not a run: a saved file gives it no laps
          activity(6, "2026-10-21", "cycling"),
        ];
        const tools = new GarminTools(api as unknown as GarminApiClient, dataDir);
        api.getBytes.mockResolvedValueOnce(plannedRun()).mockResolvedValueOnce(freeRun());
        await tools.fetchFit(4);
        await tools.fetchFit(6);
        api.getBytes.mockClear();
        const read = vi.spyOn(GarminTools.prototype, "getActivityLaps");
        const out = JSON.parse(await dashboard.getDashboardData(1));
        // only the 3 newest download; the saved ride is not read
        expect(api.getBytes).toHaveBeenCalledTimes(3);
        expect(read.mock.calls.map(([id]) => id)).toEqual([1, 2, 3, 4]);
        expect(out.sync.fitDownloads).toBe(3);
        const [, , , saved, unsaved, ride] = out.activities;
        expect(saved.planVerdicts).toEqual(RUN_VERDICTS);
        expect(saved).not.toHaveProperty("laps");
        expect(unsaved).not.toHaveProperty("planVerdicts");
        expect(ride).not.toHaveProperty("planVerdicts");
        expect(ride).not.toHaveProperty("laps");
        read.mockRestore();
      });
    });

    it("does not throw when Garmin answers a bare string for the HRV or the settings path", async () => {
      api.getJson.mockImplementation(async (path, q) =>
        String(path).startsWith(HRV) || path === SETTINGS ? "oops" : fakeGarmin(path, q),
      );
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(out.hrv).toEqual([]);
      expect(out).not.toHaveProperty("units");
      expect(out.sync.failedSections).toEqual([]);
      expect(out.sync.stoppedEarly).toBe(false);
    });

    it("keeps the units and the language of an earlier update when the settings are skipped", async () => {
      expect(await profile()).toMatchObject({ units: "statute_us", locale: "pt-BR" });
      api.getJson.mockImplementation(async (path, q) => {
        if (String(path).startsWith(HRV)) throw rateLimit();
        return fakeGarmin(path, q);
      });
      const out = await get();
      expect(out.sync.failedSections).toContain("units");
      expect(out).toMatchObject({ units: "statute_us", locale: "pt-BR" });
    });
  });

  describe("filterData and the body battery of an activity", () => {
    it("leaves the body battery out of both lists when recovery is excluded, and keeps the workout data", () => {
      const out = filterData(batteryInput(), { exclude: ["recovery"] });
      expect(batteryRows(out)).toHaveLength(3);
      for (const a of batteryRows(out)) {
        expect("bodyBatteryDelta" in a).toBe(false);
        expect(a).toMatchObject({ name: "Run", avgHR: 150, hrZonesSec: [1, 2, 3, 4, 5] });
      }
    });

    it("keeps the body battery when only the names are excluded, and drops both when both are", () => {
      for (const a of batteryRows(filterData(batteryInput(), { exclude: ["names"] }))) {
        expect(a).toMatchObject({ bodyBatteryDelta: -12 });
        expect("name" in a).toBe(false);
      }
      for (const a of batteryRows(filterData(batteryInput(), { exclude: ["names", "recovery"] }))) {
        expect("bodyBatteryDelta" in a).toBe(false);
        expect("name" in a).toBe(false);
      }
    });

    it("keeps the body battery without an exclude, and does not change the input", () => {
      const data = batteryInput();
      const before = structuredClone(data);
      for (const a of batteryRows(filterData(data, {}))) expect(a.bodyBatteryDelta).toBe(-12);
      filterData(data, { exclude: ["recovery", "names"] });
      expect(data).toEqual(before);
    });
  });

  describe("previous rows", () => {
    it("gives the previous rows the board of their sport", async () => {
      const out = await previous();
      expect(out.previousActivities.map(groupOf)).toEqual(["cycling", "running"]);
    });

    it("keeps the previous runs of a page that shows only running", async () => {
      const out = await previous();
      const kept = filterData(out, { sports: ["running"] });
      expect((kept.previousActivities as { id: number }[]).map((a) => a.id)).toEqual([5]);
    });

    it("gives a previous session its estimated load from the heart rate", async () => {
      garminActivities = [activity(5, "2026-10-05", "running", { averageHR: 150 })];
      const out = JSON.parse(await dashboard.getDashboardData(2));
      expect(out.previousActivities.find((a: { id: number }) => a.id === 5).avgHR).toBe(150);
      const zones = [{ sport: "DEFAULT", maxHeartRateUsed: 190 }];
      const withZones = digest({ ...out, zones }).previousPeriodTotals.running;
      expect(withZones.estimatedLoads).toBe(1);
      expect(withZones.load).toBeCloseTo((25 * 150) / 190, 0);
      expect(digest(out).previousPeriodTotals.running.load).toBeNull();
    });

    it.each([
      ["strength_training", 1, "strengthTraining"],
      ["pickleball", 1, "racket"],
      ["mountain_biking", 2, "cycling"],
    ])("gives a previous %s row the board %s", async (type, sportTypeId, group) => {
      garminActivities = [activity(8, "2026-09-25", type, { sportTypeId })];
      const out = JSON.parse(await dashboard.getDashboardData(2));
      expect(groupOf(out.previousActivities[0])).toBe(group);
    });

    it("gives a previous row of an unknown sport the generic board, and a running page drops it", async () => {
      garminActivities = [activity(9, "2026-09-25", "running", { sportTypeId: 999 })];
      const out = JSON.parse(await dashboard.getDashboardData(2));
      expect(groupOf(out.previousActivities[0])).toBe("generic");
      expect(filterData(out, { sports: ["running"] }).previousActivities).toEqual([]);
    });

    it("the fixture's previous rows have only fields that the server writes", async () => {
      garminActivities = [
        activity(7, "2026-09-25", "running", {
          activityTrainingLoad: 80,
          averageHR: 150,
          duration: 1800,
        }),
      ];
      const out = JSON.parse(await dashboard.getDashboardData(2));
      const server = new Set(Object.keys(out.previousActivities[0]));
      const fixture = JSON.parse(
        readFileSync(join(__dirname, "fixtures/dashboard-data.json"), "utf8"),
      );
      for (const row of fixture.previousActivities) {
        for (const k of Object.keys(row)) expect(server.has(k), k).toBe(true);
      }
    });
  });

  it("adds strength sets and the laps of recent activities, races and long runs", async () => {
    garminActivities = [
      activity(10, "2026-10-26", "strength_training"),
      activity(11, "2026-10-25"),
      activity(12, "2026-10-24"),
      activity(13, "2026-10-23"),
      activity(14, "2026-10-22", "running", { eventType: { typeKey: "race" } }),
      activity(15, "2026-10-21", "trail_running", { distance: 16000 }),
      activity(16, "2026-10-20", "strength_training"),
    ];
    const out = JSON.parse(await dashboard.getDashboardData(1));
    const details = Object.fromEntries(
      out.activities.map((a: Record<string, unknown>) => [
        a.id,
        [Boolean(a.exercises), Boolean(a.laps)],
      ]),
    );
    expect(details).toEqual({
      10: [true, true],
      11: [false, true],
      12: [false, true],
      13: [false, false],
      14: [false, true],
      15: [false, true],
      16: [true, false],
    });
    expect(out.activities[0].exercises[0].exercise).toBe("Barbell Back Squat");
  });

  it("also gives sets to a strength session past the 30 newest whose .FIT file is saved", async () => {
    garminActivities = Array.from({ length: 32 }, (_, i) =>
      activity(100 + i, addDays("2026-10-26", -i), "strength_training"),
    );
    await new GarminTools(api as unknown as GarminApiClient, dataDir).fetchFit(131);
    api.getBytes.mockClear();
    const out = JSON.parse(await dashboard.getDashboardData(5));
    const withSets = out.activities.filter((a: Record<string, unknown>) => a.exercises);
    expect(withSets.map((a: Record<string, unknown>) => a.id)).toEqual([
      ...Array.from({ length: 30 }, (_, i) => 100 + i),
      131,
    ]);
    // the 30 newest are downloaded, the saved one is read from the data folder
    expect(api.getBytes).toHaveBeenCalledTimes(30);
  });

  it("keeps in the demos the sets that the server gives: the 30 newest, all once every file is saved", () => {
    expect([keptSets(false), keptSets(true)]).toEqual([
      [30, 30],
      [32, 32],
    ]);
  });

  it("keeps in the demos the run plan verdicts that the server gives: with the laps, or from a saved file", () => {
    // the 3 newest have their laps; the 2 older runs keep their verdicts only when their file is saved
    expect(keptRunPlans(false)).toEqual([
      [true, true],
      [true, true],
      [true, true],
      [false, false],
      [false, false],
    ]);
    expect(keptRunPlans(true)).toEqual([
      [true, true],
      [true, true],
      [true, true],
      [false, true],
      [false, true],
    ]);
  });

  it("adds the laps of the last 8 sessions of each repeated run name, only when asked", async () => {
    garminActivities = [
      activity(30, "2026-10-26", "cycling"),
      activity(31, "2026-10-25", "cycling"),
      activity(32, "2026-10-24", "cycling"),
      ...Array.from({ length: 10 }, (_, i) =>
        activity(40 + i, `2026-10-${String(23 - i).padStart(2, "0")}`, "running", {
          activityName: "Tempo",
        }),
      ),
      activity(60, "2026-10-12", "running", { activityName: "Easy" }),
      activity(61, "2026-10-11", "cycling", { activityName: "Easy" }),
    ];
    // off by default: the 3 most recent only
    expect(withLaps(JSON.parse(await dashboard.getDashboardData(3)))).toEqual([30, 31, 32]);
    // the 8 most recent Tempo runs; one Easy run and a ride do not make a repeat
    expect(withLaps(JSON.parse(await dashboard.getDashboardData(3, true)))).toEqual([
      30, 31, 32, 40, 41, 42, 43, 44, 45, 46, 47,
    ]);
  });

  it("gives laps to the repeated runs of a type key that does not end in running, by their sport", async () => {
    garminActivities = Array.from({ length: 4 }, (_, i) =>
      activity(70 + i, `2026-10-${String(23 - i).padStart(2, "0")}`, "virtual_run", {
        activityName: "Tempo",
        sportTypeId: 1,
      }),
    );
    expect(withLaps(JSON.parse(await dashboard.getDashboardData(1, true)))).toEqual([
      70, 71, 72, 73,
    ]);
  });

  it("also gives laps to an older session of a workout whose .FIT file is saved, without a download", async () => {
    garminActivities = Array.from({ length: 10 }, (_, i) =>
      activity(40 + i, `2026-10-${String(23 - i).padStart(2, "0")}`, "running", {
        activityName: "Tempo",
      }),
    );
    // the oldest session was downloaded before, for example when it was one of the newest
    const client = api as unknown as GarminApiClient;
    await new GarminTools(client, dataDir).fetchFit(49);
    api.getBytes.mockClear();
    const out = JSON.parse(await dashboard.getDashboardData(3, true));
    expect(withLaps(out)).toEqual([40, 41, 42, 43, 44, 45, 46, 47, 49]);
    // the 8 newest are downloaded, the saved one is read from the data folder
    expect(api.getBytes).toHaveBeenCalledTimes(8);
  });

  it("gives laps to the same activities as the demo scripts, which show what the server gives", async () => {
    garminActivities = [
      activity(70, "2026-10-26", "cycling"),
      activity(71, "2026-10-25", "strength_training"),
      activity(72, "2026-10-24", "cycling"),
      activity(73, "2026-10-23", "running", { eventType: { typeKey: "race" } }),
      activity(74, "2026-10-22", "trail_running", { distance: 16000 }),
      activity(75, "2026-10-21", "cycling", { distance: 40000 }),
      ...Array.from({ length: 9 }, (_, i) =>
        activity(80 + i, `2026-10-${String(20 - i).padStart(2, "0")}`, "running", {
          // one workout, run in two places
          activityName: i % 2 ? "Hillview - Tempo" : "Riverside - Tempo",
        }),
      ),
    ];
    for (const workouts of [false, true]) {
      const out = JSON.parse(await dashboard.getDashboardData(3, workouts));
      const demo = asServer(
        out.activities.map((a: Record<string, unknown>) => ({ ...a, laps: [] })),
        workouts,
      );
      expect([workouts, withLaps({ activities: demo })]).toEqual([workouts, withLaps(out)]);
    }
    // one workout in two places: its 8 newest sessions, not the 9 of both names
    expect(withLaps(JSON.parse(await dashboard.getDashboardData(3, true)))).toEqual([
      70, 71, 72, 73, 74, 80, 81, 82, 83, 84, 85, 86, 87,
    ]);
    // a page updated for months has every .FIT file saved: also the oldest session has its laps
    await new GarminTools(api as unknown as GarminApiClient, dataDir).fetchFit(88);
    const saved = JSON.parse(await dashboard.getDashboardData(3, true));
    const demo = asServer(
      saved.activities.map((a: Record<string, unknown>) => ({ ...a, laps: [] })),
      true,
      true,
    );
    expect(withLaps({ activities: demo })).toEqual(withLaps(saved));
    expect(withLaps(saved)).toContain(88);
  });

  it("counts the .FIT files that an update downloads", async () => {
    garminActivities = [
      activity(90, "2026-10-26", "strength_training"),
      activity(91, "2026-10-25"),
      activity(92, "2026-10-24"),
    ];
    // sets and laps of the strength session come from one file
    expect(JSON.parse(await dashboard.getDashboardData(1)).sync.fitDownloads).toBe(3);
    expect(JSON.parse(await dashboard.getDashboardData(1)).sync.fitDownloads).toBe(0);
  });

  it("leaves out the laps of an activity whose file has none", async () => {
    garminActivities = [activity(93, "2026-10-26", "strength_training")];
    api.getBytes.mockResolvedValueOnce(
      fitFile([Profile.MesgNum.SET, { setType: 1, repetitions: 5, weight: 60, duration: 20 }]),
    );
    const [a] = JSON.parse(await dashboard.getDashboardData(1)).activities;
    expect(a.exercises).toHaveLength(1);
    expect(a).not.toHaveProperty("laps");
  });

  it("reports a detail that cannot be read on the activity", async () => {
    garminActivities = [activity(20, "2026-10-26", "strength_training")];
    api.getBytes.mockRejectedValue(
      new GarminApiError("GET /download-service/files/activity/20 -> HTTP 404: gone", 404),
    );
    const out = JSON.parse(await dashboard.getDashboardData(1));
    expect(out.activities[0].detailError).toBe(
      "GET /download-service/files/activity/20 -> HTTP 404: gone",
    );
  });

  it("keeps the cache file unchanged when the activity list answer is unexpected", async () => {
    garminActivities = [activity(1, "2026-10-26")];
    await dashboard.getDashboardData(1);
    const before = readFileSync(cacheFile(), "utf8");
    api.getJson.mockImplementation(async (path, q) =>
      path.startsWith("/activitylist") ? { message: "maintenance" } : fakeGarmin(path, q),
    );
    // not a part of the answer: it can hold the token, or data of the user
    await expect(dashboard.getDashboardData(1)).rejects.toThrow(
      /^Unexpected activity list response$/,
    );
    expect(readFileSync(cacheFile(), "utf8")).toBe(before);
  });

  it.each([
    [undefined, 12],
    [0, 1],
    [60, 52],
  ])("clamps weeks %s to %s", async (weeks, expected) => {
    expect(JSON.parse(await dashboard.getDashboardData(weeks)).weeks).toBe(expected);
  });

  it("runs one call at a time, so two calls never write the cache together", async () => {
    garminActivities = [activity(1, "2026-10-26")];
    const [a, b] = await Promise.all([
      dashboard.getDashboardData(1),
      dashboard.getDashboardData(1),
    ]);
    expect(JSON.parse(a).sync.newActivities).toBe(1);
    expect(JSON.parse(b).sync.newActivities).toBe(0);
    expect(existsSync(`${cacheFile()}.tmp`)).toBe(false);
  });

  it("skips HRV entries without a valid date", async () => {
    api.getJson.mockImplementation(async (path, q) =>
      path.startsWith("/hrv-service")
        ? {
            hrvSummaries: [
              { lastNightAvg: 1 },
              { calendarDate: "2026-13-01", lastNightAvg: 2 },
              { calendarDate: "2026-10-26", lastNightAvg: 3 },
            ],
          }
        : fakeGarmin(path, q),
    );
    const out = JSON.parse(await dashboard.getDashboardData(1));
    expect(out.hrv).toEqual([{ date: "2026-10-26", hrv: 3 }]);
    expect(Object.keys(readCache().hrv)).toEqual(["2026-10-26"]);
  });

  it("keeps the recovery rows of the last 371 days in the cache, and drops older ones and keys that are no date", async () => {
    // 365 days back is 2025-10-26: 371 days back is Monday 2025-10-20
    const edge = addDays(TO, -371);
    expect(edge).toBe("2025-10-20");
    writeFileSync(
      cacheFile(),
      JSON.stringify({
        recovery: {
          [edge]: oneRow(edge),
          [addDays(edge, -1)]: oneRow(addDays(edge, -1)),
          "not a date": oneRow("x"),
        },
      }),
    );
    await dashboard.getDashboardData(1);
    expect(Object.keys(readCache().recovery)).toContain(edge);
    expect(Object.keys(readCache().recovery)).not.toContain("2025-10-19");
    expect(Object.keys(readCache().recovery)).not.toContain("not a date");
  });
});

// ------------------------------------------------------------------ the cached range and its fill

const SEARCH = "/activitylist-service/activities/search/activities";
/** A cached activity row, as summarize keeps it. */
const row = (id: number, day: string, extra: Record<string, unknown> = {}) => ({
  id,
  start: `${day} 07:00:00`,
  type: "running",
  sport: "running",
  ...extra,
});
const byId = (rows: { id: number }[]) => Object.fromEntries(rows.map((r) => [r.id, r]));
/** Saves a cache whose activity list is current and covers 1 September to 20 October. */
const save = (extra: Record<string, unknown> = {}) =>
  writeFileSync(
    cacheFile(),
    JSON.stringify({
      activitiesSummary: 3,
      activitiesFrom: "2026-09-01",
      activitiesTo: "2026-10-20",
      ...extra,
    }),
  );
/** Saves a cache with 1 session on each day of [from, to], and no other day. */
const saveEachDay = (from: string, to: string, extra: Record<string, unknown> = {}) => {
  const days = daysOf(from, to);
  const activities = byId(days.map((d, i) => row(i, d)));
  save({ activitiesFrom: from, activitiesTo: to, activities, ...extra });
};
/** The [startDate, endDate, start] of each search request. */
const searches = () =>
  callsTo(SEARCH).map(([, q]): string[] => [q.startDate, q.endDate, q.start, q.limit]);
/** n activities on one day. */
const many = (n: number, day: string, firstId = 1) =>
  Array.from({ length: n }, (_, i) => activity(firstId + i, day));
/** The first `from` of the n search pages: 0, 100, 200. */
const pages = (n: number, from: string, to: string) =>
  Array.from({ length: n }, (_, i) => [from, to, String(i * 100), "100"]);

const readRange = () => dashboard.readCached("2026-01-01", "2026-10-26");
const fillFrom = async (from = "2026-01-01", to = "2026-10-26") =>
  dashboard.fillActivities(from, to, await dashboard.readCached(from, to));
const fillShown = (shown: Parameters<GarminDashboard["fillActivities"]>[2]) =>
  dashboard.fillActivities("2026-01-01", "2026-10-26", shown);
/** Runs `change` during the first answer of the search. */
const duringFill = (change: () => void) => {
  let done = false;
  answer({
    [SEARCH]: (q) => {
      if (!done) change();
      done = true;
      return fakeGarmin(SEARCH, q);
    },
  });
};
/** Writes the file of the other process during the first answer of the search. */
const otherSaves = (extra: Record<string, unknown>) => duringFill(() => save(extra));
const cacheText = () => (existsSync(cacheFile()) ? readFileSync(cacheFile(), "utf8") : undefined);
const heldRange = () => [readCache().activitiesFrom, readCache().activitiesTo];
const cachedIds = () => Object.keys(readCache().activities);
const recoveryOn = (d: string, rhr?: unknown) => [d, { date: d, rhr }];

describe("searchRequests", () => {
  const held = { from: "2026-10-27", to: "2026-11-05" };

  it("counts 100 sessions for each request, over all the days without a held range", () => {
    expect(searchRequests(null, 1, "2026-01-01", "2026-01-01")).toBe(1);
    expect(searchRequests(null, 1, "2026-01-01", "2026-04-10")).toBe(1); // 100 days
    expect(searchRequests(null, 1, "2026-01-01", "2026-04-11")).toBe(2); // 101 days
  });

  it("counts the missing days and the last held days apart", () => {
    // 0.5 a day: 299 days before the held ones are 149.5 sessions, 2 requests; the tail 1
    expect(searchRequests(held, 0.5, "2026-01-01", "2026-11-05")).toBe(3);
  });

  it("counts 1 request for a range at 0 sessions a day", () => {
    expect(searchRequests(held, 0, "2026-01-01", "2026-11-05")).toBe(2);
  });

  it("counts the last cached days with a window that starts after them", () => {
    // 5 a day: 23 December to 14 January is 23 days, 115 sessions; the 14 days of January are 70
    const old = { from: "2025-12-01", to: "2026-01-05" };
    expect(searchRequests(old, 5, "2026-01-01", "2026-01-14")).toBe(2);
  });

  it("counts only the last days when nothing before them is missing", () => {
    expect(searchRequests(held, 0.5, "2026-10-27", "2026-11-05")).toBe(1);
  });

  it("counts the days outside the known range at 1 a day when the known days have no session", () => {
    // 2019-01-01 to 2026-11-09 is 2870 days: 29 requests, plus 1 for the last 14 known days
    const quiet = { from: "2026-11-10", to: "2026-11-25" };
    expect(searchRequests(quiet, 0, "2019-01-01", "2026-11-25", { other: 1 })).toBe(30);
  });

  it("counts the known days at their rate also when the held range is null", () => {
    // 200 days: the first 100 are known at 0 a day, the other 100 count 1 a day: 100 sessions
    const known = { from: "2026-01-01", to: "2026-04-10" };
    expect(searchRequests(null, 0, "2026-01-01", "2026-07-19", { other: 1, known })).toBe(1);
    expect(searchRequests(null, 0, "2026-01-01", "2026-07-20", { other: 1, known })).toBe(2);
  });
});

describe("readCached", () => {
  it("gives the rows of the range, newest activity first, and makes no request", async () => {
    save({
      activities: byId([
        row(1, "2025-12-31"),
        row(2, "2026-01-01"),
        row(3, "2026-10-26"),
        row(4, "2026-10-27"),
      ]),
      hrv: {
        "2025-12-31": { date: "2025-12-31", hrv: 1 },
        "2026-01-01": { date: "2026-01-01", hrv: 2 },
        "2026-10-26": { date: "2026-10-26", hrv: 3 },
        "2026-10-27": { date: "2026-10-27", hrv: 4 },
      },
      recovery: {
        "2025-12-31": { date: "2025-12-31", rhr: 51 },
        "2026-01-01": { date: "2026-01-01", rhr: 52 },
        "2026-10-26": { date: "2026-10-26", rhr: 53 },
        "2026-10-27": { date: "2026-10-27", rhr: 54 },
      },
      zones: [{ zone: 1 }],
    });
    const out = await readRange();
    expect(out.activities.map((a) => a.id)).toEqual([3, 2]);
    expect(out.hrv.map((r) => r.hrv)).toEqual([2, 3]);
    expect(out.recovery.map((r) => r.rhr)).toEqual([52, 53]);
    expect(out.zones).toEqual([{ zone: 1 }]);
    expect(api.getJson).not.toHaveBeenCalled();
  });

  it("gives only rows that are objects", async () => {
    save({
      activities: { 1: null, 2: 7, 3: row(3, "2026-10-01") },
      hrv: { "2026-10-01": null, "2026-10-02": "x", "2026-10-03": { hrv: 3 } },
      recovery: { "2026-10-01": null, "2026-10-02": [1], "2026-10-03": { rhr: 50 } },
    });
    const out = await readRange();
    expect(out.activities.map((a) => a.id)).toEqual([3]);
    expect(out.hrv).toEqual([{ hrv: 3 }]);
    expect(out.recovery).toEqual([{ rhr: 50 }]);
  });

  it("gives the cached ranges inside the asked range", async () => {
    save({
      activitiesFrom: "2025-11-01",
      activitiesTo: "2026-10-30",
      hrvFrom: "2025-12-01",
      hrvTo: "2026-10-20",
    });
    expect((await readRange()).coverage).toEqual({
      activities: { from: "2026-01-01", to: "2026-10-26" },
      hrv: { from: "2026-01-01", to: "2026-10-20" },
      rhr: null,
    });
  });

  it.each([
    ["before", "2025-01-01", "2025-12-31", null],
    ["on the first day of", "2025-01-01", "2026-01-01", { from: "2026-01-01", to: "2026-01-01" }],
    ["on the last day of", "2026-10-26", "2026-11-30", { from: "2026-10-26", to: "2026-10-26" }],
    ["after", "2026-10-27", "2026-11-30", null],
  ])("gives a cached range %s the asked range as %s..%s -> %j", async (_at, from, to, held) => {
    save({ activitiesFrom: from, activitiesTo: to, hrvFrom: from, hrvTo: to });
    const { coverage } = await readRange();
    expect(coverage.activities).toEqual(held);
    expect(coverage.hrv).toEqual(held);
  });

  it.each([
    ["no end", { activitiesTo: undefined, hrvTo: undefined }],
    ["no start", { activitiesFrom: undefined, hrvFrom: undefined }],
    ["a start that is no date", { activitiesFrom: "2026-02-30", hrvFrom: 7 }],
    ["an end before its start", { activitiesTo: "2026-08-31", hrvTo: "2026-08-31" }],
  ])("gives no coverage for a cached range with %s", async (_what, extra) => {
    save({ hrvFrom: "2026-09-01", hrvTo: "2026-10-20", ...extra });
    const out = await readRange();
    expect(out.coverage).toEqual({ activities: null, hrv: null, rhr: null });
    // 299 days at 1 session a day
    expect(out.fillRequests).toBe(3);
  });

  it("gives the first and the last day with a resting HR", async () => {
    save({
      recovery: Object.fromEntries([
        recoveryOn("2026-03-01"),
        recoveryOn("2026-03-02", 50),
        recoveryOn("2026-03-03"),
        recoveryOn("2026-03-04", 51),
        recoveryOn("2026-03-05", null),
        recoveryOn("2026-03-06", "50"),
        recoveryOn("not a date", 50),
      ]),
    });
    expect((await readRange()).coverage.rhr).toEqual({ from: "2026-03-02", to: "2026-03-04" });
  });

  it("counts a resting HR on the first and the last day of the range", async () => {
    save({
      recovery: Object.fromEntries([recoveryOn("2026-01-01", 50), recoveryOn("2026-10-26", 51)]),
    });
    expect((await readRange()).coverage.rhr).toEqual({ from: "2026-01-01", to: "2026-10-26" });
  });

  it("gives the coverage of one cached day", async () => {
    save({ activitiesFrom: "2026-10-20", hrvFrom: "2026-10-20", hrvTo: "2026-10-20" });
    expect((await readRange()).coverage).toEqual({
      activities: { from: "2026-10-20", to: "2026-10-20" },
      hrv: { from: "2026-10-20", to: "2026-10-20" },
      rhr: null,
    });
  });

  it("gives no activity coverage when the rows are from an older summary", async () => {
    save({
      activitiesSummary: 2,
      hrvFrom: "2026-09-01",
      hrvTo: "2026-10-20",
      activities: byId([row(1, "2026-10-01")]),
    });
    const out = await readRange();
    expect(out.coverage).toEqual({
      activities: null,
      hrv: { from: "2026-09-01", to: "2026-10-20" },
      rhr: null,
    });
    // 1 session in 50 days: the next sync drops the rows and asks for all 299 days in 1 request, at 1
    // session in 50 days: about 6 sessions
    expect(out.fillRequests).toBe(1);
  });

  it("gives no activity coverage when another server wrote a row: it has no sport", async () => {
    save({ activities: byId([row(1, "2026-10-01", { sport: undefined })]) });
    const out = await readRange();
    expect(out.coverage.activities).toBeNull();
    // all days in 1 request, not 1 for the gap and 1 for the tail: 299 days at 1 session in 50 days
    expect(out.fillRequests).toBe(1);
  });

  it("keeps the coverage of a row whose sport the FIT profile does not know", async () => {
    save({ activities: byId([row(1, "2026-10-01", { sport: "" })]) });
    const out = await readRange();
    expect(out.coverage.activities).toEqual({ from: "2026-09-01", to: "2026-10-20" });
    // 1 session in 50 days: the 243 days before them count at that rate (5 sessions): 1 request, plus 1
    // for the tail
    expect(out.fillRequests).toBe(2);
  });

  it.each([
    // 1 session a day
    ["before the range", "2025-01-01", "2026-10-20", "2025-01-01", 7], // 664 days
    ["until the day before the range", "2025-01-01", "2025-12-31", "2025-01-01", 7], // 664 days
    ["until 2 days before the range", "2025-01-01", "2025-12-30", "2025-01-01", 7], // 664 days
    ["from the first day of the range", "2026-01-01", "2026-10-20", "2026-01-01", 3],
    ["from the second day of the range", "2026-01-02", "2026-10-20", "2026-01-01", 3],
  ])(
    "asks again for the days of an older summary that go from %s",
    async (_at, activitiesFrom, activitiesTo, fillStart, fillRequests) => {
      saveEachDay(activitiesFrom, activitiesTo, { activitiesSummary: 2 });
      const out = await readRange();
      expect([out.fillStart, out.fillRequests]).toEqual([fillStart, fillRequests]);
      expect(out.fillDrops).toBeNull();
    },
  );

  it.each([
    // 1 session a day: 2000 days are 20 requests, 2001 are 21; the year alone, 299 days, is 3
    ["outdated, 2000 days", 2, "2021-05-06", "2026-10-20", "2021-05-06", 20, null],
    ["outdated, 2001 days", 2, "2021-05-05", "2026-10-20", "2026-01-01", 3, "2025-12-31"],
    ["outdated, with a gap", 2, "2021-05-05", "2025-12-30", "2026-01-01", 3, "2025-12-30"],
    ["outdated, to the day before", 2, "2021-05-05", "2025-12-31", "2026-01-01", 3, "2025-12-31"],
    ["outdated, to the first day", 2, "2021-05-05", "2026-01-01", "2026-01-01", 3, "2025-12-31"],
    // from the 14 last cached days on
    ["2 days before the range", 3, "2024-01-01", "2025-12-30", "2025-12-17", 4, null], // 314 days
    ["a few days", 3, "2025-12-25", "2025-12-30", "2025-12-25", 4, null], // 306 days
    ["a gap of 2000 days", 3, "2021-01-01", "2021-05-19", "2021-05-06", 20, null],
    ["a gap of 2001 days", 3, "2021-01-01", "2021-05-18", "2026-01-01", 3, "2021-05-18"],
  ])(
    "keeps the earlier cached days when a fill of them fits in the cap: %s",
    async (_what, activitiesSummary, from, to, fillStart, fillRequests, dropsTo) => {
      saveEachDay(from, to, { activitiesSummary });
      const out = await readRange();
      expect([out.fillStart, out.fillRequests]).toEqual([fillStart, fillRequests]);
      expect(out.fillDrops).toEqual(dropsTo === null ? null : { from, to: dropsTo });
    },
  );

  it("gives the earlier year as not cached after a dashboard update dropped it", async () => {
    save({ activitiesSummary: 2, activitiesFrom: "2024-01-01" });
    await dashboard.getDashboardData(2);
    const out = await dashboard.readCached("2025-01-01", "2026-10-26");
    expect(out.coverage.activities).toEqual({ from: "2026-09-21", to: "2026-10-26" });
    // 36 cached days with no session: the 628 days before count at that rate, 1 request, plus 1 for the
    // last days
    expect([out.fillStart, out.fillRequests]).toEqual(["2025-01-01", 2]);
    expect(out.fillDrops).toBeNull();
  });

  it.each([
    // 2125 days are 22 requests, so the tool does not ask; a fill of them would lose no earlier day
    ["outdated, from the first day", 2, "2021-01-01", "2026-10-20"],
    ["to the day before", 3, "2020-01-01", "2020-12-31"],
    ["to the first day", 3, "2020-01-01", "2021-01-01"],
  ])("drops no earlier day of a range over the cap: %s", async (_what, activitiesSummary, a, b) => {
    saveEachDay(a, b, { activitiesSummary });
    const out = await dashboard.readCached("2021-01-01", "2026-10-26");
    expect(out.fillRequests).toBe(22);
    expect(out.fillDrops).toBeNull();
  });

  it("drops the earlier days also when the range alone is over the cap", async () => {
    saveEachDay("2020-01-01", "2020-12-30");
    const out = await dashboard.readCached("2021-01-01", "2026-10-26");
    expect(out.fillRequests).toBe(22);
    expect(out.fillDrops).toEqual({ from: "2020-01-01", to: "2020-12-30" });
  });

  it.each([
    // the days that a fill which keeps them asks for, from the last 14 cached days on
    ["no session, 2000 days", "2021-05-19", 0, "2021-05-06", 20, null],
    ["no session, 2001 days", "2021-05-18", 0, "2026-01-01", 3, "2021-05-18"],
    ["a session every second day, 2000 days", "2021-05-19", 70, "2021-05-06", 20, null],
    ["a session every second day, 2001 days", "2021-05-18", 69, "2026-01-01", 3, "2021-05-18"],
    ["2 sessions a day, 1000 days", "2024-02-13", 818, "2024-01-31", 20, null],
    ["2 sessions a day, 1001 days", "2024-02-12", 816, "2026-01-01", 6, "2024-02-12"],
  ])(
    "counts at least 1 session a day for a gap: %s",
    async (_what, activitiesTo, sessions, fillStart, requests, dropsTo) => {
      const from = activitiesTo.startsWith("2024") ? "2023-01-01" : "2021-01-01";
      const activities = byId(Array.from({ length: sessions }, (_, i) => row(i, from)));
      save({ activitiesFrom: from, activitiesTo, activities });
      const out = await dashboard.readCached("2026-01-01", "2026-10-26");
      expect([out.fillStart, out.fillRequests]).toEqual([fillStart, requests]);
      expect(out.fillDrops).toEqual(dropsTo === null ? null : { from, to: dropsTo });
    },
  );

  it("counts the sessions of the cached days, not 1 a day, when there is no gap", async () => {
    // an older summary: all 2491 days again, but 1 session in them is 1 request
    save({
      activitiesSummary: 2,
      activitiesFrom: "2020-01-01",
      activitiesTo: "2026-10-20",
      activities: byId([row(1, "2026-10-01")]),
    });
    const out = await readRange();
    expect([out.fillStart, out.fillRequests]).toEqual(["2020-01-01", 1]);
    expect(out.fillDrops).toBeNull();
  });

  it("counts 1 session a day for the days before cached days that have no session", async () => {
    save({ activitiesFrom: "2026-10-10", activitiesTo: "2026-10-20", activities: {} });
    const out = await dashboard.readCached("2019-01-01", "2026-10-26");
    // 2019-01-01 to 2026-10-09 is 2839 days: 29 requests, plus 1 for the last days
    expect([out.fillStart, out.fillRequests]).toEqual(["2019-01-01", 30]);
  });

  it.each([
    // 265 days before the cache at 0 a day: 1 request, plus 1 for the last days
    ["28 days", "2026-09-23", 2],
    // 266 days before the cache at 1 a day: 3 requests, plus 1 for the last days
    ["27 days", "2026-09-24", 4],
  ])(
    "counts the days before a cache of %s by its rate only from 28 days",
    async (_n, from, requests) => {
      save({ activitiesFrom: from, activitiesTo: "2026-10-20", activities: {} });
      const out = await readRange();
      expect([out.fillStart, out.fillRequests]).toEqual(["2026-01-01", requests]);
    },
  );

  it("keeps the low rate of a long cache for the days before it", async () => {
    // 146 sessions in 365 days: 0.4 a day
    const activities = byId(
      Array.from({ length: 146 }, (_, i) => row(i, addDays("2025-10-21", Math.floor(i * 2.5)))),
    );
    save({ activitiesFrom: "2025-10-21", activitiesTo: "2026-10-20", activities });
    const out = await dashboard.readCached("2020-01-01", "2026-10-26");
    // 2020-01-01 to 2025-10-20 is 2120 days: 848 sessions, 9 requests, plus 1 for the last days
    expect([out.fillStart, out.fillRequests]).toEqual(["2020-01-01", 10]);
  });

  it("counts a rate above 1 for the days before the cached days", async () => {
    const activities = byId(Array.from({ length: 70 }, (_, i) => row(i, "2026-10-07")));
    save({ activitiesFrom: "2026-10-07", activitiesTo: "2026-10-20", activities });
    const out = await readRange();
    // 5 a day: the 279 days before count 5 a day, 1395 sessions, 14 requests, plus 1 for the last days
    expect([out.fillStart, out.fillRequests]).toEqual(["2026-01-01", 15]);
  });

  it("drops one earlier day", async () => {
    // 3 sessions on the one cached day: the gap is far over the cap, the year alone is 9 requests
    save({
      activitiesFrom: "2020-01-01",
      activitiesTo: "2020-01-01",
      activities: byId([row(1, "2020-01-01"), row(2, "2020-01-01"), row(3, "2020-01-01")]),
    });
    const out = await dashboard.readCached("2026-01-01", "2026-10-26");
    expect([out.fillStart, out.fillRequests]).toEqual(["2026-01-01", 9]); // 299 days, 897 sessions
    expect(out.fillDrops).toEqual({ from: "2020-01-01", to: "2020-01-01" });
  });

  it("leaves a sport that is not empty as the cache has it", async () => {
    save({ activities: byId([row(1, "2026-10-01", { sport: null })]) });
    expect((await readRange()).activities[0].sport).toBeNull();
  });

  it.each([
    ["a gap before the cached days", {}, "2026-01-01"],
    ["cached days that go on from an earlier year", { activitiesFrom: "2025-01-01" }, "2026-10-07"],
    [
      "the last days of an earlier year",
      { activitiesFrom: "2025-01-01", activitiesTo: "2025-12-31" },
      "2025-12-18",
    ],
    ["no cached days", { activitiesFrom: undefined }, "2026-01-01"],
    [
      "cached days that end 14 days after the range",
      { activitiesFrom: "2025-01-01", activitiesTo: "2026-11-30" },
      "2026-01-01",
    ],
  ])("gives the first day of the fill for %s", async (_what, extra, fillStart) => {
    save(extra);
    expect((await readRange()).fillStart).toBe(fillStart);
  });

  it("does not count a row without a type as a row from before the sport field", async () => {
    save({ activities: byId([row(1, "2026-10-01", { type: undefined, sport: undefined })]) });
    // 1 session in 50 days: the 243 days before them count at that rate (5 sessions): 1 request, plus 1
    // for the tail
    expect((await readRange()).fillRequests).toBe(2);
  });

  it("counts the fill from the cached sessions of the covered days only", async () => {
    // 50 covered days, 150 sessions: 3 a day. 243 days before them: 729, so 8 requests; the tail
    // is 7 to 26 October, 20 days: 60, so 1. The 100 rows outside the covered days do not count.
    const held = Array.from({ length: 150 }, (_, i) => row(i, addDays("2026-09-01", i % 50)));
    const outside = Array.from({ length: 100 }, (_, i) => row(500 + i, "2026-08-31"));
    save({ activities: byId([...held, ...outside]) });
    expect((await readRange()).fillRequests).toBe(9);
  });

  it("gives empty rows and no coverage without a cache file, and makes none", async () => {
    expect(await readRange()).toEqual({
      activities: [],
      hrv: [],
      recovery: [],
      zones: undefined,
      coverage: { activities: null, hrv: null, rhr: null },
      fillRequests: 3,
      fillStart: "2026-01-01",
      fillDrops: null,
    });
    expect(existsSync(cacheFile())).toBe(false);
  });

  it.each(["{", '{"activities":7}', '{"activities":{},"hrv":[]}'])(
    "reads the cache file %s, which is not valid, as no cache",
    async (file) => {
      writeFileSync(cacheFile(), file);
      const out = await readRange();
      expect(out.activities).toEqual([]);
      expect(out.coverage).toEqual({ activities: null, hrv: null, rhr: null });
      expect(out.fillRequests).toBe(3);
      expect(readFileSync(cacheFile(), "utf8")).toBe(file);
    },
  );

  it("reads a range of one day", async () => {
    save({
      activities: byId([row(1, "2026-09-30"), row(2, "2026-10-01"), row(3, "2026-10-02")]),
      recovery: Object.fromEntries([recoveryOn("2026-10-01", 50)]),
    });
    const out = await dashboard.readCached("2026-10-01", "2026-10-01");
    const day = { from: "2026-10-01", to: "2026-10-01" };
    expect(out.activities.map((a) => a.id)).toEqual([2]);
    expect(out.coverage).toEqual({ activities: day, hrv: null, rhr: day });
    expect(out.fillRequests).toBe(0);
  });

  it("waits for the update that runs", async () => {
    garminActivities = [activity(1, "2026-10-20")];
    const update = dashboard.getDashboardData(1);
    const out = await readRange();
    expect(out.activities.map((a) => a.id)).toEqual([1]);
    await update;
  });
});

describe("fillActivities", () => {
  const stopped = "The fetch stopped at 20 requests and saved no activities: the days need more.";
  const stopsToo = `${stopped} Another try stops too.`;
  const lessDays = (from: string) =>
    `${stopped} Another try asks for the days from ${from} only: its form names the cached days that it drops.`;

  it("asks only the activity list: the gap by pages of 100, then the days that can change", async () => {
    save({ activities: byId([row(900, "2026-10-01"), row(901, "2026-10-10")]) });
    garminActivities = [...many(150, "2026-03-01"), activity(901, "2026-10-10")];
    expect(await fillFrom()).toEqual({ garminCalls: 3 });
    expect(searches()).toEqual([
      ...pages(2, "2026-01-01", "2026-08-31"),
      ...pages(1, "2026-10-07", "2026-10-26"),
    ]);
    expect(api.getJson).toHaveBeenCalledTimes(3);
    const cache = readCache();
    expect(Object.keys(cache.activities)).toHaveLength(152);
    expect([cache.activitiesFrom, cache.activitiesTo]).toEqual(["2026-01-01", "2026-10-26"]);
    // only a whole update sets the time of the last sync
    expect(cache.syncedAt).toBeUndefined();
    expect(cache.hrv).toBeUndefined();
    expect(cache.recovery).toBeUndefined();
  });

  it("keeps one covered range after the fill of an earlier year", async () => {
    save();
    expect(await fillFrom("2025-01-01")).toEqual({ garminCalls: 2 });
    expect([readCache().activitiesFrom, readCache().activitiesTo]).toEqual([
      "2025-01-01",
      "2026-10-26",
    ]);
  });

  it.each([
    // the days from 1 January (or the gap) and the 14 days that can change are one range
    ["on the day before the year", "2025-12-31", "2025-12-18"],
    ["on 5 January", "2026-01-05", "2025-12-23"],
  ])(
    "fetches a late session of the old year when the cache ends %s",
    async (_at, activitiesTo, first) => {
      save({
        activitiesFrom: "2024-12-30",
        activitiesTo,
        activities: byId([row(1, "2025-12-20")]),
      });
      garminActivities = [activity(1, "2025-12-20"), activity(2, "2025-12-31")];
      await fillFrom();
      expect(searches()).toEqual(pages(1, first, "2026-10-26"));
      const cache = readCache();
      expect(Object.keys(cache.activities)).toEqual(["1", "2"]);
      expect([cache.activitiesFrom, cache.activitiesTo]).toEqual(["2024-12-30", "2026-10-26"]);
    },
  );

  it("replaces the rows of an older summary", async () => {
    save({ activitiesSummary: 2, activities: byId([row(1, "2026-10-19"), row(2, "2026-10-18")]) });
    garminActivities = [activity(1, "2026-10-19"), activity(3, "2026-03-01")];
    expect(await fillFrom()).toEqual({ garminCalls: 1 });
    expect(searches()).toEqual(pages(1, "2026-01-01", "2026-10-26"));
    const cache = readCache();
    expect(Object.keys(cache.activities)).toEqual(["1", "3"]);
    expect([cache.activitiesSummary, cache.activitiesFrom, cache.activitiesTo]).toEqual([
      3,
      "2026-01-01",
      "2026-10-26",
    ]);
  });

  it("keeps the earlier years when it replaces the rows of an older summary", async () => {
    save({
      activitiesSummary: 2,
      activitiesFrom: "2024-01-01",
      activities: byId([row(1, "2024-05-01"), row(2, "2026-10-18")]),
    });
    garminActivities = [activity(1, "2024-05-01"), activity(2, "2026-10-18")];
    await fillFrom();
    expect(searches()).toEqual(pages(1, "2024-01-01", "2026-10-26"));
    const cache = readCache();
    expect(Object.keys(cache.activities)).toEqual(["1", "2"]);
    expect([cache.activitiesFrom, cache.activitiesTo]).toEqual(["2024-01-01", "2026-10-26"]);
  });

  it.each([
    ["no sport number", undefined],
    ["a sport number that the FIT profile does not have", 999],
  ])("stays in the cache after an update, with %s in one row", async (_what, sportTypeId) => {
    garminActivities = [
      activity(1, "2024-05-01"),
      activity(2, "2024-06-01", "running", { sportTypeId }),
      activity(3, "2026-10-20"),
    ];
    await fillFrom("2024-01-01");
    expect(readCache().activities["2"].sport).toBe("");
    await dashboard.getDashboardData(1);
    const cache = readCache();
    expect(Object.keys(cache.activities)).toEqual(["1", "2", "3"]);
    expect([cache.activitiesFrom, cache.activitiesTo]).toEqual(["2024-01-01", "2026-10-26"]);
    // 1 request for the fill, 1 for the last days of the update
    expect(searches()).toEqual([
      ...pages(1, "2024-01-01", "2026-10-26"),
      ...pages(1, "2026-10-13", "2026-10-26"),
    ]);
  });

  it("keeps the mark of a row without a sport in the file, and out of the answers", async () => {
    const unknown = { sportTypeId: undefined };
    garminActivities = [
      activity(1, "2026-10-06", "running", unknown),
      activity(2, "2026-10-20", "running", unknown),
      activity(3, "2026-10-21"),
    ];
    const out = JSON.parse(await dashboard.getDashboardData(1));
    const { activities } = await readRange();
    const all = [...out.activities, ...out.previousActivities, ...activities];
    expect(all.map((a) => [a.id, a.sport, "sport" in a])).toEqual([
      [3, "running", true],
      [2, undefined, false],
      [1, undefined, false],
      [3, "running", true],
      [2, undefined, false],
      [1, undefined, false],
    ]);
    const { activities: saved } = readCache();
    expect([saved["1"].sport, saved["2"].sport, saved["3"].sport]).toEqual(["", "", "running"]);
  });

  it("keeps the other data of the cache", async () => {
    const hrv = { "2026-10-01": { date: "2026-10-01", hrv: 50 } };
    const recovery = { "2026-10-01": { date: "2026-10-01", rhr: 45 } };
    const other = { hrvFrom: "2026-09-01", hrvTo: "2026-10-20", syncedAt: "x", zones: [{}] };
    save({ hrv, recovery, ...other });
    await fillFrom();
    expect(readCache()).toMatchObject({ hrv, recovery, ...other });
  });

  it.each([
    ["", 3, "2025-12-07"],
    [" of an older summary", 2, "2024-01-01"],
  ])(
    "fetches the gap after the cached days%s, so they stay",
    async (_of, activitiesSummary, first) => {
      saveEachDay("2024-01-01", "2025-12-20", { activitiesSummary });
      garminActivities = [activity(1, "2024-01-01"), activity(2, "2026-03-01")];
      expect(await fillFrom()).toEqual({ garminCalls: 1 });
      expect(searches()).toEqual(pages(1, first, "2026-10-26"));
      expect(heldRange()).toEqual(["2024-01-01", "2026-10-26"]);
    },
  );

  it.each([
    ["with a gap after them", 3, "2021-05-18"],
    ["of an older summary", 2, "2026-10-20"],
  ])(
    "covers only the new range when the cached days %s need over 20 requests",
    async (_what, activitiesSummary, to) => {
      saveEachDay("2021-01-01", to, { activitiesSummary });
      garminActivities = [activity(1, "2026-03-01")];
      expect(await fillFrom()).toEqual({ garminCalls: 1 });
      expect(searches()).toEqual(pages(1, "2026-01-01", "2026-10-26"));
      expect(heldRange()).toEqual(["2026-01-01", "2026-10-26"]);
    },
  );

  it("starts again from a cache file that is not valid", async () => {
    writeFileSync(cacheFile(), "{");
    garminActivities = [activity(1, "2026-03-01")];
    expect(await fillFrom()).toEqual({ garminCalls: 1 });
    expect(Object.keys(readCache().activities)).toEqual(["1"]);
  });

  it("leaves the cache file as it was after a failed second page", async () => {
    save({ activities: byId([row(900, "2026-10-19")]) });
    const before = readFileSync(cacheFile(), "utf8");
    garminActivities = many(150, "2026-03-01");
    answer({
      [SEARCH]: (q) => {
        if (q.start === "100") throw rateLimit();
        return fakeGarmin(SEARCH, q);
      },
    });
    expect(await fillFrom()).toEqual({
      garminCalls: 2,
      error: "Garmin answered HTTP 429. Nothing was saved: try again later.",
    });
    expect(readFileSync(cacheFile(), "utf8")).toBe(before);
  });

  it.each([
    ["of an older summary", { activitiesSummary: 2, activitiesFrom: "2024-01-01" }],
    ["before a gap", { activitiesFrom: "2024-01-01", activitiesTo: "2025-12-20" }],
  ])("leaves the cached days %s as they were after a failure", async (_what, extra) => {
    save({ activities: byId([row(900, "2025-12-19")]), ...extra });
    const before = readFileSync(cacheFile(), "utf8");
    answer({
      [SEARCH]: () => {
        throw rateLimit();
      },
    });
    expect(await fillFrom()).toEqual({
      garminCalls: 1,
      error: "Garmin answered HTTP 429. Nothing was saved: try again later.",
    });
    expect(readFileSync(cacheFile(), "utf8")).toBe(before);
  });

  it("stops a fill of a gap with more sessions than its estimate, and saves none of them", async () => {
    save({ activitiesFrom: "2024-01-01", activitiesTo: "2024-12-31", activities: {} });
    const before = readCache();
    garminActivities = many(2000, "2025-03-01", 1000);
    expect(await fillFrom()).toEqual({ garminCalls: 20, error: lessDays("2026-01-01") });
    expect(searches()).toEqual(pages(20, "2024-12-18", "2026-10-26"));
    expect(readCache()).toEqual({ ...before, fillStopped: expect.any(String) });
  });

  describe("with a plan that the cache no longer gives", () => {
    const shown = { fillStart: "2026-01-01", fillRequests: 4, fillDrops: null };
    const drops = { from: "2025-01-01", to: "2025-12-31" };

    it.each([
      ["first day", { ...shown, fillRequests: 2, fillStart: "2026-01-02" }],
      ["requests", shown],
      ["days to drop", { ...shown, fillRequests: 2, fillDrops: drops }],
    ])("makes no request and saves nothing: other %s", async (_what, plan) => {
      save();
      const before = readFileSync(cacheFile(), "utf8");
      expect(await fillShown(plan)).toBeUndefined();
      expect(api.getJson).not.toHaveBeenCalled();
      expect(readFileSync(cacheFile(), "utf8")).toBe(before);
    });

    it("fetches with the plan of the cache", async () => {
      save();
      expect(await fillShown({ ...shown, fillRequests: 2 })).toEqual({ garminCalls: 2 });
    });

    it.each([
      ["another first day", "2025-01-02", "2025-12-31", undefined],
      ["another last day", "2025-01-01", "2025-12-30", undefined],
      ["the same days", "2025-01-01", "2025-12-31", { garminCalls: 1 }],
    ])("compares the days that it drops: %s", async (_what, first, last, done) => {
      // 3 a day in an old cache: too many to keep the days before this year
      const days = daysOf("2025-01-01", "2026-10-20");
      const rows = days.flatMap((d, i) => [0, 1, 2, 3].map((n) => row(4 * i + n, d)));
      save({ activitiesSummary: 2, activitiesFrom: days[0], activities: byId(rows) });
      const plan = await readRange();
      expect(plan.fillDrops).toEqual(drops);
      const { fillStart, fillRequests } = plan;
      const fillDrops = { from: first, to: last };
      expect(await fillShown({ fillStart, fillRequests, fillDrops })).toEqual(done);
    });

    it("compares after an update that came before it in the queue", async () => {
      save();
      const plan = await readRange();
      const update = dashboard.getDashboardData(52);
      const done = fillShown(plan);
      await update;
      const count = callsTo(SEARCH).length;
      expect(await done).toBeUndefined();
      expect(callsTo(SEARCH)).toHaveLength(count);
    });
  });

  describe("after a fill that keeps the cached days and stops at the cap", () => {
    const year = { from: "2022-10-01", to: "2023-09-30" };
    /** 20 cached sessions of one year, then 2 a day to today: 12 requests by the estimate, 23 in fact. */
    const saveYear = (extra: Record<string, unknown> = {}) => {
      const rows = daysOf(year.from, "2022-10-20").map((d, i) => row(i, d));
      save({ activitiesFrom: year.from, activitiesTo: year.to, activities: byId(rows), ...extra });
      garminActivities = daysOf("2023-10-01", "2026-10-26").flatMap((d, i) => [
        activity(1000 + 2 * i, d),
        activity(1001 + 2 * i, d),
      ]);
    };

    it("the next one fetches the asked days only, and names the days that it drops", async () => {
      saveYear();
      expect((await readRange()).fillDrops).toBeNull();
      expect(await fillFrom()).toEqual({ garminCalls: 20, error: lessDays("2026-01-01") });
      const { fillStart, fillDrops, fillRequests } = await readRange();
      expect({ fillStart, fillDrops, fillRequests }).toEqual({
        fillStart: "2026-01-01",
        fillDrops: year,
        fillRequests: 3,
      });
      api.getJson.mockClear();
      // 299 days, 598 sessions
      expect(await fillFrom()).toEqual({ garminCalls: 6 });
      expect(searches()).toEqual(pages(6, "2026-01-01", "2026-10-26"));
      expect(heldRange()).toEqual(["2026-01-01", "2026-10-26"]);
    });

    it("holds for another year, with the first day of that year", async () => {
      saveYear();
      await fillFrom();
      const out = await dashboard.readCached("2025-01-01", "2026-10-26");
      expect([out.fillStart, out.fillDrops]).toEqual(["2025-01-01", year]);
    });

    it("holds for cached days of an older summary too", async () => {
      // 1 a day by the cache: 14 requests for the cached days to today; in fact 3 a day
      const days = daysOf("2022-10-01", "2026-10-26");
      save({
        activitiesSummary: 2,
        activitiesFrom: days[0],
        activities: byId(days.map((d, i) => row(i, d))),
      });
      garminActivities = days.flatMap((d, i) => [0, 1, 2].map((n) => activity(3 * i + n, d)));
      expect(await fillFrom()).toEqual({ garminCalls: 20, error: lessDays("2026-01-01") });
      expect((await readRange()).fillDrops).toEqual({ from: "2022-10-01", to: "2025-12-31" });
      expect(await fillFrom()).toEqual({ garminCalls: 9 }); // 897 sessions
      expect(heldRange()).toEqual(["2026-01-01", "2026-10-26"]);
    });

    it("keeps the cached days again when the cache has other days", async () => {
      saveYear();
      await fillFrom();
      save({ activitiesFrom: "2025-11-01", activitiesTo: "2025-12-20", activities: {} });
      const out = await readRange();
      expect(out.fillDrops).toBeNull();
    });

    it.each([
      ["2022-10-02", year.to],
      [year.from, "2023-09-29"],
    ])(
      "tries again to keep the cached days from %s to %s",
      async (activitiesFrom, activitiesTo) => {
        saveYear();
        await fillFrom();
        saveYear({ activitiesFrom, activitiesTo });
        expect((await readRange()).fillDrops).toBeNull();
      },
    );

    describe("in the file", () => {
      const key = JSON.stringify([year.from, year.to, 3]);
      const others = { zones: [{ sport: "RUNNING" }], keyOfALaterServer: [1], syncedAt: "x" };

      it("is a mark, and all other values stay as they are", async () => {
        saveYear(others);
        const before = readCache();
        await fillFrom();
        expect(readCache()).toEqual({ ...before, fillStopped: key });
      });

      it("holds in another process", async () => {
        saveYear();
        await fillFrom();
        const client = api as unknown as GarminApiClient;
        dashboard = new GarminDashboard(new GarminTools(client, dataDir), client, dataDir);
        expect((await readRange()).fillDrops).toEqual(year);
        expect(await fillFrom()).toEqual({ garminCalls: 6 });
      });

      it("marks the summary of an older cache, so a newer one can keep its days", async () => {
        const days = daysOf("2022-10-01", "2026-10-26");
        const activities = byId(days.map((d, i) => row(i, d)));
        const extra = { activitiesFrom: days[0], activitiesTo: days.at(-1), activities };
        save({ ...extra, activitiesSummary: 2 });
        garminActivities = days.flatMap((d, i) => [0, 1, 2].map((n) => activity(3 * i + n, d)));
        await fillFrom();
        const mark = readCache().fillStopped;
        expect(mark).toBe(JSON.stringify([days[0], days.at(-1), 2]));
        // a server of a later version wrote all the rows again: 1 a day is known to be right
        save({ ...extra, activitiesSummary: 1, fillStopped: mark });
        expect((await readRange()).fillDrops).toBeNull();
      });

      it.each<[string, unknown]>([
        ["no value", undefined],
        ["null", null],
        ["true", true],
        ["the list", [year.from, year.to, 3]],
        ["an object", { from: year.from, to: year.to }],
        ["another first day", JSON.stringify(["2022-10-02", year.to, 3])],
        ["another last day", JSON.stringify([year.from, "2023-10-01", 3])],
        ["another summary", JSON.stringify([year.from, year.to, 2])],
        ["the days alone", JSON.stringify([year.from, year.to])],
        ["an empty text", ""],
      ])("with %s counts as no mark", async (_what, fillStopped) => {
        saveYear({ fillStopped });
        expect((await readRange()).fillDrops).toBeNull();
      });

      it("drops the days with the mark of them", async () => {
        saveYear({ fillStopped: key });
        expect((await readRange()).fillDrops).toEqual(year);
      });

      it("is not there after a fill that another try cannot make shorter", async () => {
        save();
        const before = readFileSync(cacheFile(), "utf8");
        garminActivities = many(2000, "2026-03-01", 1000);
        expect(await fillFrom()).toEqual({ garminCalls: 20, error: stopsToo });
        expect(readFileSync(cacheFile(), "utf8")).toBe(before);
      });

      it("is not there after another failure", async () => {
        saveYear();
        const before = readFileSync(cacheFile(), "utf8");
        api.getJson.mockRejectedValueOnce(rateLimit());
        await fillFrom();
        expect(readFileSync(cacheFile(), "utf8")).toBe(before);
      });

      it("keeps the rows that another process wrote for the same days", async () => {
        saveYear();
        const zones = [{ sport: "CYCLING" }];
        duringFill(() => saveYear({ zones, activities: byId([row(7, "2022-12-01")]) }));
        expect(await fillFrom()).toEqual({ garminCalls: 20, error: lessDays("2026-01-01") });
        expect(readCache()).toMatchObject({ zones, fillStopped: key });
        expect(cachedIds()).toEqual(["7"]);
      });

      it.each<[string, () => void]>([
        ["has other days now", () => save({ activitiesFrom: "2023-01-01" })],
        ["is damaged now", () => writeFileSync(cacheFile(), "{")],
        ["is not there any more", () => rmSync(cacheFile())],
      ])(
        "is not written when the file %s, and the error promises no next try",
        async (_w, change) => {
          saveYear();
          let after: string | undefined;
          duringFill(() => {
            change();
            after = cacheText();
          });
          expect(await fillFrom()).toEqual({ garminCalls: 20, error: stopped });
          expect(cacheText()).toBe(after);
        },
      );

      it("is not there when it cannot be written: the reply stays, and the log says why", async () => {
        saveYear();
        const before = readFileSync(cacheFile(), "utf8");
        vi.mocked(logMock).mockClear();
        vi.mocked(writeAtomically).mockRejectedValueOnce(
          Object.assign(new Error("ENOSPC: /home/me"), { code: "ENOSPC" }),
        );
        expect(await fillFrom()).toEqual({ garminCalls: 20, error: stopped });
        expect(vi.mocked(logMock).mock.calls).toEqual([
          ["WARN", "Activity list not fetched: SearchLimitError"],
          ["WARN", "Stopped fetch not marked: Error ENOSPC"],
        ]);
        expect(readFileSync(cacheFile(), "utf8")).toBe(before);
        // no mark: the next one tries to keep the days again
        expect((await readRange()).fillDrops).toBeNull();
      });

      it("does not count after a fill, and the update keeps the cache", async () => {
        saveYear();
        await fillFrom();
        await fillFrom();
        const { activitiesFrom, activitiesTo, fillStopped } = readCache();
        expect([activitiesFrom, activitiesTo]).toEqual(["2026-01-01", "2026-10-26"]);
        // the mark can stay: it names days that the cache does not hold any more
        expect(fillStopped).toBe(key);
        await get();
        expect(heldRange()).toEqual(["2026-01-01", "2026-10-26"]);
      });
    });

    it("says that another try stops too when the asked days alone need too many", async () => {
      saveYear();
      garminActivities.push(...many(2000, "2026-03-01", 100_000));
      await fillFrom();
      expect(await fillFrom()).toEqual({ garminCalls: 20, error: stopsToo });
      expect((await readRange()).fillDrops).toEqual(year);
    });

    it("does not drop the cached days after another failure", async () => {
      saveYear();
      answer({
        [SEARCH]: () => {
          throw rateLimit();
        },
      });
      await fillFrom();
      expect((await readRange()).fillDrops).toBeNull();
    });
  });

  it("stops at the cap, whatever the estimate said, and saves nothing", async () => {
    save({ activities: byId([row(900, "2026-10-19")]) });
    const before = readFileSync(cacheFile(), "utf8");
    // 20 whole pages of the gap: the next one would be request 21
    garminActivities = many(2000, "2026-03-01", 1000);
    expect(await fillFrom()).toEqual({ garminCalls: 20, error: stopsToo });
    expect(searches()).toEqual(pages(20, "2026-01-01", "2026-08-31"));
    expect(readFileSync(cacheFile(), "utf8")).toBe(before);
  });

  it("saves a fill of exactly the cap", async () => {
    // 18 whole pages and a short one for the gap; the tail is request 20
    save();
    garminActivities = many(1850, "2026-03-01", 1000);
    expect(await fillFrom()).toEqual({ garminCalls: FILL_CAP });
    expect(FILL_CAP).toBe(20);
  });

  it("does not stop a dashboard update at the cap", async () => {
    garminActivities = many(2000, "2026-10-20", 1000);
    const out = await get();
    expect(callsTo(SEARCH)).toHaveLength(21);
    expect(out.sync.newActivities).toBe(2000);
  });

  it.each<[string, unknown, string]>([
    [
      "a status",
      new GarminApiError("GET /x -> HTTP 500: body-SECRET", 500),
      "Garmin answered HTTP 500. Nothing was saved: try again later.",
    ],
    [
      "a refused key",
      // as the API client writes it: with a part of Garmin's answer and the key file
      new KeyRefusedError(
        "Token request failed: HTTP 401 (Content-Type: text/plain, body: SECRET) - the personal " +
          "API key is incorrect, expired or revoked. Put a new key in /home/me/.config/api-key",
      ),
      "Garmin refuses the personal API key: it is incorrect, expired or revoked. Nothing was saved. " +
        "Create a new key at https://connect.garmin.com/app/settings/personalApiToken and put it " +
        "where the server reads it: the key file, or GARMIN_PERSONAL_API_KEY in the MCP client " +
        "configuration (then restart the client).",
    ],
    [
      "an answer that is not JSON",
      new GarminApiError("Response is not JSON: SECRET", 200),
      "The activity list was not fetched or saved. The log of the server tells more.",
    ],
    [
      "a network error",
      new GarminApiError("Network error calling /x: SECRET"),
      "The activity list was not fetched or saved. The log of the server tells more.",
    ],
    [
      "another error",
      new Error("Bearer SECRET"),
      "The activity list was not fetched or saved. The log of the server tells more.",
    ],
    [
      "a value that is no error",
      "SECRET",
      "The activity list was not fetched or saved. The log of the server tells more.",
    ],
  ])("gives %s as a text without Garmin's answer", async (_what, thrown, error) => {
    api.getJson.mockRejectedValue(thrown);
    expect(await fillFrom()).toEqual({ garminCalls: 1, error });
    expect(existsSync(cacheFile())).toBe(false);
  });

  it("gives an answer that is no list as an error without the answer", async () => {
    api.getJson.mockResolvedValue({ secret: "SECRET" });
    expect((await fillFrom())?.error).toBe(
      "The activity list was not fetched or saved. The log of the server tells more.",
    );
  });

  it("gives a cache file that cannot be written as an error without its path", async () => {
    // a folder with a file in it cannot be replaced by a file
    mkdirSync(cacheFile());
    writeFileSync(join(cacheFile(), "x"), "");
    expect(await fillFrom()).toEqual({
      garminCalls: 1,
      error: "The activity list was not fetched or saved. The log of the server tells more.",
    });
  });

  it.each([
    // the messages of the API client, with a part of Garmin's answer
    ["an HTTP error", "GET /x -> HTTP 429: SECRET", 429, "GarminApiError HTTP 429"],
    ["an answer that is not JSON", "Response is not JSON: SECRET", 200, "GarminApiError HTTP 200"],
    [
      "a token request",
      "Token request failed: HTTP 503 (Content-Type: text/plain, body: SECRET) - try again later",
      undefined,
      "Token request failed: HTTP 503",
    ],
    [
      "a token answer",
      "Token response is empty (Content-Type: SECRET)",
      undefined,
      "Token response is empty",
    ],
    [
      "the network",
      "Network error calling /x: fetch failed",
      undefined,
      "Network error calling /x: fetch failed",
    ],
    [
      "the network with a cause",
      "Network error calling /x: fetch failed (getaddrinfo ENOTFOUND connect.example)",
      undefined,
      "Network error calling /x: fetch failed (getaddrinfo ENOTFOUND connect.example)",
    ],
    [
      "a key file without access",
      "API key file cannot be read (EACCES): /k. Check its permissions, or set GARMIN_PERSONAL_API_KEY.",
      undefined,
      "API key file cannot be read (EACCES): /k. Check its permissions, or set GARMIN_PERSONAL_API_KEY.",
    ],
    [
      "the fields of a token answer",
      "Token response has no access token field (Content-Type: text/plain). Fields: SECRET",
      undefined,
      "Token response has no access token field",
    ],
  ])("logs no part of Garmin's answer for %s", async (_what, message, status, reason) => {
    api.getJson.mockRejectedValueOnce(new GarminApiError(message, status));
    await fillFrom();
    expect(vi.mocked(logMock).mock.calls).toEqual([
      ["WARN", `Activity list not fetched: ${reason}`],
    ]);
  });

  it("logs a refused key without the answer and the key file", async () => {
    api.getJson.mockRejectedValueOnce(
      new KeyRefusedError(
        "Token request failed: HTTP 401 (Content-Type: text/plain, body: SECRET) - the personal " +
          "API key is incorrect, expired or revoked. Put a new key in /home/me/.config/api-key",
      ),
    );
    await fillFrom();
    expect(vi.mocked(logMock).mock.calls).toEqual([
      ["WARN", "Activity list not fetched: Token request failed: HTTP 401"],
    ]);
  });

  it("logs only the kind of an error that is not from the API client", async () => {
    api.getJson.mockRejectedValueOnce(new TypeError("Bearer SECRET"));
    await fillFrom();
    api.getJson.mockRejectedValueOnce("SECRET");
    await fillFrom();
    // a file error: its message and its path hold the data folder
    api.getJson.mockRejectedValueOnce(
      Object.assign(new Error("EACCES: /home/me"), { code: "EACCES", path: "/home/me" }),
    );
    await fillFrom();
    api.getJson.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "E2BIG" }));
    await fillFrom();
    const others = [13, ["EACCES"], "Bearer SECRET", "xEACCES", "EACCES ", "ACCES", "E", "ESecret"];
    for (const code of others) {
      api.getJson.mockRejectedValueOnce(Object.assign(new Error("x"), { code }));
      await fillFrom();
    }
    expect(vi.mocked(logMock).mock.calls).toEqual([
      ["WARN", "Activity list not fetched: TypeError"],
      ["WARN", "Activity list not fetched: string"],
      ["WARN", "Activity list not fetched: Error EACCES"],
      ["WARN", "Activity list not fetched: Error E2BIG"],
      ...others.map(() => ["WARN", "Activity list not fetched: Error"]),
    ]);
  });

  it("logs no part of an answer that is not a list", async () => {
    answer({ [SEARCH]: () => ({ headers: { authorization: "Bearer SECRET" } }) });
    expect((await fillFrom())?.error).toBe(
      "The activity list was not fetched or saved. The log of the server tells more.",
    );
    expect(vi.mocked(logMock).mock.calls).toEqual([
      ["WARN", "Activity list not fetched: Unexpected activity list response"],
    ]);
  });

  it("logs the stop at the cap by name", async () => {
    garminActivities = many(2000, "2026-03-01", 1000);
    await fillFrom();
    expect(vi.mocked(logMock).mock.calls).toEqual([
      ["WARN", "Activity list not fetched: SearchLimitError"],
    ]);
  });

  describe("with another process on the same cache file", () => {
    const filled = {
      activitiesFrom: "2025-01-01",
      activitiesTo: "2026-10-26",
      activities: byId([row(1, "2025-05-01"), row(2, "2025-12-31"), row(3, "2026-01-01")]),
    };

    it("keeps the earlier days that the other fill saved", async () => {
      otherSaves(filled);
      await fillFrom();
      // the row of 1 January is in this fill's days: Garmin did not give it
      expect(cachedIds()).toEqual(["1", "2"]);
      expect(heldRange()).toEqual(["2025-01-01", "2026-10-26"]);
    });

    it("takes the earlier days of the other fill as they are, without its own older rows", async () => {
      // rows that an earlier range left: the other fill did not get them again
      const undated = { id: 7, sport: "running" };
      const own = [row(5, "2025-06-01"), row(6, "2025-12-31"), row(8, "2026-01-01"), undated];
      save({ activities: byId(own) });
      otherSaves(filled);
      garminActivities = [activity(8, "2026-01-01")];
      await fillFrom();
      expect(cachedIds()).toEqual(["1", "2", "7", "8"]);
    });

    it("keeps its own older rows when the other fill has no earlier day to give", async () => {
      save({ activities: byId([row(5, "2025-06-01")]) });
      otherSaves({ ...filled, activitiesFrom: "2026-01-01" });
      await fillFrom();
      expect(cachedIds()).toEqual(["5"]);
    });

    it("keeps the earlier days of the other fill after a dashboard update", async () => {
      otherSaves(filled);
      garminActivities = [activity(9, "2026-10-20")];
      const out = JSON.parse(await dashboard.getDashboardData(1));
      expect(cachedIds()).toEqual(["1", "2", "3", "9"]);
      expect(heldRange()).toEqual(["2025-01-01", "2026-10-26"]);
      expect(out.sync).toMatchObject({ cachedActivities: 4, newActivities: 1 });
    });

    it("keeps the earlier days that the other fill saves between the two writes of an update", async () => {
      answer({
        "/biometric-service/heartRateZones/v2": () => {
          save(filled);
          return [];
        },
      });
      await dashboard.getDashboardData(1);
      expect(cachedIds()).toEqual(["1", "2", "3"]);
      expect(heldRange()).toEqual(["2025-01-01", "2026-10-26"]);
    });

    it.each([
      // its last 14 days can still change, and this fill does not ask for those before its first day
      ["ends 13 days after the first day of this one", "2026-01-14", {}, "2025-01-01"],
      ["ends 12 days after the first day of this one", "2026-01-13", {}, "2026-01-01"],
      ["ends on the day before this one", "2025-12-31", {}, "2026-01-01"],
      ["ends on the same day", "2026-10-26", {}, "2025-01-01"],
      ["ends after this one", "2026-10-27", {}, "2025-01-01"],
      ["has an older summary", "2026-10-26", { activitiesSummary: 2 }, "2026-01-01"],
      ["has no start", "2026-10-26", { activitiesFrom: undefined }, "2026-01-01"],
      ["starts on the same day", "2026-10-26", { activitiesFrom: "2026-01-01" }, "2026-01-01"],
    ])("reads a cached range of the other process that %s", async (_what, to, extra, from) => {
      otherSaves({ ...filled, activitiesTo: to, ...extra });
      await fillFrom();
      expect(heldRange()).toEqual([from, "2026-10-26"]);
      expect(cachedIds()).toEqual(from === "2025-01-01" ? ["1", "2"] : []);
    });

    it.each([
      // a fill of some January days: the next update asks again for the same days with or without it
      ["on the same day", "2026-01-10", "2025-01-01"],
      ["on the day after", "2026-01-11", "2025-01-01"],
      ["on the day before", "2026-01-09", "2026-01-01"],
    ])("reads a range that ends %s as a short fill", async (_at, activitiesTo, from) => {
      otherSaves({ ...filled, activitiesTo });
      await fillFrom("2026-01-01", "2026-01-10");
      expect(heldRange()).toEqual([from, "2026-01-10"]);
    });

    // a fill gets only activities: the rest of the file is not its to write
    const others = {
      hrv: { "2026-10-25": { hrv: 61 } },
      hrvFrom: "2026-08-01",
      hrvTo: "2026-10-26",
      recovery: { "2026-10-26": { date: "2026-10-26", rhr: 48 } },
      recoveryTo: "2026-10-26",
      zones: [{ sport: "RUNNING" }],
      units: "statute_us",
      locale: "en-US",
      keyOfALaterServer: [1],
    };
    const old = {
      hrv: { "2026-10-01": { hrv: 50 } },
      hrvTo: "2026-10-01",
      recovery: {},
      recoveryTo: "2026-10-01",
      zones: [],
      units: "metric",
      locale: "it-IT",
    };

    it.each([
      ["when its own copy is older", () => save(old)],
      ["when the cache was empty before", () => rmSync(cacheFile(), { force: true })],
    ])("keeps what the other process saved beside the activities, %s", async (_when, before) => {
      before();
      otherSaves({ ...filled, ...others });
      garminActivities = [activity(9, "2026-10-20")];
      await fillFrom();
      const { activities, activitiesFrom, activitiesTo, activitiesSummary, ...rest } = readCache();
      expect(rest).toEqual(others);
      expect(Object.keys(activities)).toEqual(["1", "2", "9"]);
      expect([activitiesFrom, activitiesTo, activitiesSummary]).toEqual([
        "2025-01-01",
        "2026-10-26",
        3,
      ]);
    });

    it("does not bring back a value that the other process removed", async () => {
      save(old);
      otherSaves({ hrv: {} });
      await fillFrom();
      expect(readCache()).toEqual({
        activitiesSummary: 3,
        activitiesFrom: "2026-01-01",
        activitiesTo: "2026-10-26",
        activities: {},
        hrv: {},
      });
    });

    it("writes its own activities when the other process leaves an outdated list", async () => {
      save(old);
      otherSaves({ ...filled, ...others, activitiesSummary: 2 });
      garminActivities = [activity(9, "2026-10-20")];
      await fillFrom();
      expect(readCache()).toMatchObject({ ...others, activitiesSummary: 3 });
      expect(cachedIds()).toEqual(["9"]);
    });

    it.each([
      ["is damaged", () => writeFileSync(cacheFile(), "{")],
      ["is gone", () => rmSync(cacheFile(), { force: true })],
      ["is no object", () => writeFileSync(cacheFile(), "[]")],
      ["has a block of the wrong type", () => writeFileSync(cacheFile(), '{"hrv":[]}')],
      ["is empty", () => writeFileSync(cacheFile(), "{}")],
    ])("saves its activities and what it read before when the file %s", async (_what, end) => {
      save(old);
      answer({
        [SEARCH]: (q) => {
          end();
          return fakeGarmin(SEARCH, q);
        },
      });
      garminActivities = [activity(9, "2026-10-20")];
      await fillFrom();
      expect(readCache()).toMatchObject({ ...old, activitiesSummary: 3 });
      expect(cachedIds()).toEqual(["9"]);
      expect(heldRange()).toEqual(["2026-01-01", "2026-10-26"]);
    });

    it("takes the file of the other process also when it has one value only", async () => {
      save(old);
      const other = { hrv: { "2026-10-25": { hrv: 61 } } };
      answer({
        [SEARCH]: (q) => {
          writeFileSync(cacheFile(), JSON.stringify(other));
          return fakeGarmin(SEARCH, q);
        },
      });
      await fillFrom();
      const { activities, activitiesFrom, activitiesTo, activitiesSummary, ...rest } = readCache();
      expect(rest).toEqual(other);
      expect([activities, activitiesFrom, activitiesTo, activitiesSummary]).toEqual([
        {},
        "2026-01-01",
        "2026-10-26",
        3,
      ]);
    });

    it("saves its activities when no file can be read before or at the end", async () => {
      rmSync(cacheFile(), { force: true });
      garminActivities = [activity(9, "2026-10-20")];
      await fillFrom();
      expect(Object.keys(readCache()).toSorted()).toEqual([
        "activities",
        "activitiesFrom",
        "activitiesSummary",
        "activitiesTo",
      ]);
      expect(cachedIds()).toEqual(["9"]);
    });

    it("does not need a date in a row of the other process", async () => {
      otherSaves({ ...filled, activities: { 1: null, 2: { id: 2 }, 3: row(3, "2025-05-01") } });
      await fillFrom();
      expect(cachedIds()).toEqual(["3"]);
    });
  });

  it("lets the next call run after a failure", async () => {
    api.getJson.mockRejectedValueOnce(rateLimit());
    expect((await fillFrom())?.error).toBeDefined();
    expect(await fillFrom()).toEqual({ garminCalls: expect.any(Number) });
  });

  it("does not read the cache while an update writes it", async () => {
    garminActivities = [activity(1, "2026-10-20")];
    const [, filled] = await Promise.all([dashboard.getDashboardData(1), fillFrom()]);
    // the update covers the last days: the fill asks for the gap and for the last 14 days
    expect(filled).toEqual({ garminCalls: 2 });
    expect(readCache().hrvFrom).toBe("2026-10-19");
  });
});

describe("a page with the year review", () => {
  it("asks Garmin for the same data as a page without it, and holds the days of the update", async () => {
    garminActivities = [activity(1, "2026-10-20"), activity(2, "2026-10-26")];
    const page =
      "<script>/* garmin-data:start */null/* garmin-data:end */;/* garmin-settings:start */null/* garmin-settings:end */</script>";
    /** The requests and the year of a first update, in a new data folder. */
    const firstUpdate = async (yearReview: boolean) => {
      const dir = mkdtempSync(join(tmpdir(), "garmin-dash-"));
      const client = api as unknown as GarminApiClient;
      const own = new GarminDashboard(new GarminTools(client, dir), client, dir);
      const writer = new DashboardWriter(
        (weeks, workouts, history) => own.getDashboardData(weeks, workouts, history),
        dir,
        async () => '<head><meta name="garmin-template" content="0123456789abcdef"></head>',
        undefined,
        (s) => pageYear(own, s),
      );
      api.getJson.mockClear();
      const { path } = await writer.write({ page, settings: { yearReview } });
      const data = readBlock(readFileSync(path, "utf8"), "data") as { year?: unknown };
      return { requests: api.getJson.mock.calls, year: data.year };
    };
    const without = await firstUpdate(false);
    const on = await firstUpdate(true);
    expect(without.requests.length).toBeGreaterThan(0);
    expect(on.requests).toEqual(without.requests);
    expect(without.year).toBeUndefined();
    // the year is read after the update: it has the session that this update fetched
    expect(on.year).toMatchObject({ year: 2026, totals: { activities: 2 } });
  });
});
