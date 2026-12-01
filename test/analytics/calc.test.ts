import { describe, expect, it, vi } from "vitest";
import {
  type Activity,
  activitiesIn,
  boardOrder,
  dayOf,
  GROUPS,
  groupOf,
  groupsIn,
  isIndoor,
  isLate,
  isRunning,
  mondayOf,
  named,
  seconds,
  consistency,
  implausible,
  sessionSeconds,
  sportOf,
  tabsFor,
  timedDistance,
  weekIndex,
  weeksOf,
} from "../../src/analytics/calc";
import { addDays } from "../../src/dates";
import { formatHash, parseHash } from "../../src/page/state";

describe("activity types", () => {
  // [Garmin type key, SDK sport from sportTypeId, board]
  it.each([
    ["running", "running", "running"],
    ["trail_running", "running", "running"],
    ["treadmill_running", "running", "running"],
    ["strength_training", "training", "strengthTraining"],
    ["strength_training", "fitnessEquipment", "strengthTraining"],
    ["strength_training", undefined, "strengthTraining"],
    ["walking", "walking", "walking"],
    ["hiking", "hiking", "hiking"],
    ["cycling", "cycling", "cycling"],
    ["mountain_biking", "cycling", "cycling"],
    ["lap_swimming", "swimming", "swimming"],
    ["paddelball", "racket", "racket"],
    ["tennis", "racket", "racket"],
    ["pickleball", "hiit", "racket"],
    ["pickleball", undefined, "racket"],
    ["resort_skiing", "alpineSkiing", "alpineSkiing"],
    ["yoga", undefined, "generic"],
    ["running", undefined, "generic"],
    ["running", "all", "generic"],
    ["", "", "generic"],
  ])("%s with the sport %s is on the %s board", (type, sport, board) => {
    expect(groupOf({ type, sport })).toBe(board);
  });

  it("names the sport of a racket type", () => {
    expect(sportOf("paddelball")).toBe("padel");
    expect(sportOf("table_tennis")).toBe("tableTennis");
    expect(sportOf("platform_tennis")).toBe("platformTennis");
    expect(sportOf("tennis")).toBe("tennis");
    expect(sportOf("running")).toBeUndefined();
  });

  it("knows the indoor types", () => {
    expect(
      ["indoor_cycling", "virtual_ride", "treadmill_running", "indoor_rowing"].map(isIndoor),
    ).toEqual([true, true, true, true]);
    expect(isIndoor("running")).toBe(false);
  });
});

describe("time", () => {
  it("reads h:mm:ss and m:ss", () => {
    expect(seconds("1:02:03")).toBe(3723);
    expect(seconds("5:07")).toBe(307);
    expect(seconds("5:07/km")).toBe(307);
    expect(seconds(undefined)).toBe(0);
    expect(seconds("n/a")).toBe(0);
  });

  it("counts elapsed time for strength and racket sports, moving time for the others", () => {
    expect(
      sessionSeconds({ type: "strength_training", duration: "10:00", elapsed: "1:00:00" }),
    ).toBe(3600);
    expect(
      sessionSeconds({
        type: "paddelball",
        sport: "racket",
        duration: "20:00",
        elapsed: "1:30:00",
      }),
    ).toBe(5400);
    expect(
      sessionSeconds({ type: "tennis", sport: "racket", duration: "20:00", elapsed: "1:00:00" }),
    ).toBe(3600);
    expect(sessionSeconds({ type: "running", duration: "30:00", elapsed: "31:30" })).toBe(1800);
    expect(sessionSeconds({ type: "strength_training", duration: "40:00" })).toBe(2400);
  });

  it("counts the elapsed time of a racket type key, whatever its sport", () => {
    const row = { duration: "20:00", elapsed: "1:30:00" };
    expect(sessionSeconds({ ...row, type: "tennis", sport: "tennis" })).toBe(5400);
    expect(sessionSeconds({ ...row, type: "paddelball" })).toBe(5400);
    expect(sessionSeconds({ ...row, type: "running", sport: "running" })).toBe(1200);
  });

  it("gives the day and the Monday of its week", () => {
    expect(dayOf({ start: "2026-10-25 07:00:00" })).toBe("2026-10-25");
    expect(dayOf({})).toBeUndefined();
    expect(mondayOf("2026-10-25")).toBe("2026-10-19");
    expect(mondayOf("2026-10-26")).toBe("2026-10-26");
  });

  it("lists the Mondays from the first to the last week", () => {
    expect(weeksOf("2026-10-07", "2026-10-26")).toEqual([
      "2026-10-05",
      "2026-10-12",
      "2026-10-19",
      "2026-10-26",
    ]);
  });

  it("keeps the activities of the weeks from..to", () => {
    const acts = [
      { start: "2026-10-04 08:00:00" },
      { start: "2026-10-05 08:00:00" },
      { start: "2026-10-18 20:00:00" },
      { start: "2026-10-19 08:00:00" },
      {},
    ];
    expect(activitiesIn(acts, "2026-10-05", "2026-10-12")).toEqual([acts[1], acts[2]]);
  });
});

const on = (...days: string[]) => days.map((d) => ({ type: "running", start: `${d} 07:00:00` }));

describe("consistency", () => {
  const weeks = ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02"];
  // week 1: 3 days (two sessions on one day count once), week 2: 1, weeks 3-4: 3 and 4, week 5 (in progress): 1
  const acts = [
    ...on("2026-10-05", "2026-10-05", "2026-10-07", "2026-10-09"),
    ...on("2026-10-14"),
    ...on("2026-10-19", "2026-10-21", "2026-10-25"),
    ...on("2026-10-26", "2026-10-27", "2026-10-28", "2026-11-01"),
    ...on("2026-11-03"),
    // outside the weeks
    ...on("2026-09-30"),
  ];

  it("counts the days of each week, the average of the done weeks and the runs of good weeks", () => {
    expect(consistency(acts, weeks, "2026-11-04")).toEqual({
      days: [3, 1, 3, 4, 1],
      average: 11 / 4,
      current: 2,
      longest: 2,
    });
  });

  it("adds the week in progress to the run once it is good, never to the average", () => {
    const more = [...acts, ...on("2026-11-04", "2026-11-05")];
    expect(consistency(more, weeks, "2026-11-05")).toMatchObject({ average: 11 / 4, current: 3 });
  });

  it("ends the runs at the last week of the window, and still counts the weeks before it", () => {
    const r = consistency(acts, weeks, "2026-11-08", "2026-10-19", "2026-10-19");
    expect(r).toMatchObject({ current: 1, longest: 1 });
  });

  it("looks back before the window", () => {
    const r = consistency(acts, weeks, "2026-11-08", "2026-10-12", "2026-10-26");
    expect(r).toMatchObject({ current: 2, longest: 2 });
  });

  it("keeps a week in progress out of the run when it is not good, also as the window's last week", () => {
    const three = ["2026-10-19", "2026-10-26", "2026-11-02"];
    expect(consistency(acts, three, "2026-11-04", "2026-10-19", "2026-11-02")).toMatchObject({
      current: 2,
      longest: 2,
    });
  });

  it("ends a 1-week window at that week, in the past or at the last week", () => {
    expect(consistency(acts, weeks, "2026-11-08", "2026-10-26", "2026-10-26")).toMatchObject({
      current: 2,
      longest: 2,
    });
    expect(consistency(acts, weeks, "2026-11-08", "2026-10-12", "2026-10-12")).toMatchObject({
      current: 0,
      longest: 1,
    });
    expect(consistency(acts, weeks, "2026-11-08", "2026-11-02", "2026-11-02")).toMatchObject({
      current: 0,
      longest: 2,
    });
  });

  it("gives no run for a window that ends before the first week, or without activities", () => {
    expect(consistency(acts, weeks, "2026-11-08", "2026-09-28", "2026-09-28")).toMatchObject({
      current: 0,
      longest: 0,
    });
    expect(consistency([], weeks, "2026-11-08", "2026-10-26", "2026-10-26")).toMatchObject({
      days: [0, 0, 0, 0, 0],
      current: 0,
      longest: 0,
    });
  });

  it("ends a run at a done week below the goal, and averages only the window", () => {
    const r = consistency(acts, weeks, "2026-11-08", "2026-10-12", "2026-10-19");
    expect(r).toMatchObject({ average: 2, current: 1, longest: 1 });
    expect(consistency(acts, weeks, "2026-11-04", "2026-11-02", "2026-11-02").average).toBeNull();
    expect(consistency([], [], "2026-11-04")).toEqual({
      days: [],
      average: null,
      current: 0,
      longest: 0,
    });
  });
});

describe("implausible", () => {
  const run = { type: "running", sport: "running" };
  const walk = { type: "walking", sport: "walking" };

  it("flags a run slower than 20:00/km", () => {
    expect(implausible({ ...run, km: 8.15, duration: "49:40:00" })).toBe(true);
    expect(implausible({ ...run, km: 3, duration: "1:00:01" })).toBe(true);
    expect(implausible({ ...run, km: 3, duration: "1:00:00" })).toBe(false);
    // a 100-mile race of 30 hours is slow, not wrong
    expect(implausible({ ...run, km: 161, duration: "30:00:00" })).toBe(false);
  });

  it.each([
    ["12 h at under 1 km/h", "12:00:00", 1, false],
    ["1 second over 12 h at under 1 km/h", "12:00:01", 1, true],
    ["13 h at 1 km/h", "13:00:00", 13, false],
    ["13 h at just under 1 km/h", "13:00:00", 12.99, true],
    ["13 h and 1 second with 13 km", "13:00:01", 13, true],
    ["a 30 h hike of 120 km", "30:00:00", 120, false],
    ["an hour without km", "1:00:00", undefined, false],
    ["a short walk at under 1 km/h", "1:00:00", 0.5, false],
    ["a long session without km", "14:00:00", undefined, true],
    ["a session of 8 km without a time", undefined, 8, false],
    ["a long session of 0 km", "14:00:00", 0, true],
    ["a long session with a negative km", "14:00:00", -1, true],
    ["a long session with a km that is no number", "14:00:00", Number.NaN, true],
    ["a time with no end", `${"9".repeat(400)}:00`, undefined, false],
  ])("flags a walk of %s: %s", (_name, duration, km, out) => {
    expect(implausible({ ...walk, duration, km })).toBe(out);
  });

  it("keeps a session whose moving time has a Garmin load: a steep climb, a long hike", () => {
    // a vertical-km race: 2 km in 50 minutes
    expect(implausible({ ...run, km: 2, duration: "50:00", trainingLoad: 180 })).toBe(false);
    expect(implausible({ ...walk, km: 6, duration: "36:00:00", trainingLoad: 300 })).toBe(false);
    // a load of 0 is no load
    expect(implausible({ ...run, km: 2, duration: "50:00", trainingLoad: 0 })).toBe(true);
  });

  it("reads the elapsed time of a strength or racket session, which a load does not save", () => {
    const left = { duration: "20:00", elapsed: "14:00:00", trainingLoad: 80 };
    expect(implausible({ type: "strength_training", ...left })).toBe(true);
    expect(implausible({ type: "paddelball", sport: "racket", ...left })).toBe(true);
    // a run counts its moving time
    expect(implausible({ ...run, km: 5, duration: "40:00", elapsed: "14:00:00" })).toBe(false);
    expect(implausible({ type: "walking" })).toBe(false);
  });
});

describe("named", () => {
  it("keeps the activities with one of the names, all without names", () => {
    const acts = [{ name: "Tempo" }, { name: "tempo" }, {}, { name: "Long run" }];
    expect(named(acts, ["Tempo", "Long run"])).toEqual([acts[0], acts[3]]);
    expect(named(acts, [])).toBe(acts);
    expect(named(acts, undefined)).toBe(acts);
  });
});

describe("URL hash", () => {
  const tabs = ["all", "running", "strengthTraining", "alpineSkiing"];
  const weeks = ["2026-10-05", "2026-10-12", "2026-10-19"];

  it("reads tab, window and item", () => {
    expect(parseHash("#running@2026-10-12_2026-10-19", tabs, weeks)).toEqual({
      tab: "running",
      from: "2026-10-12",
      to: "2026-10-19",
    });
    expect(parseHash("#strengthTraining/back-squat", tabs, weeks)).toEqual({
      tab: "strengthTraining",
      from: "2026-10-05",
      to: "2026-10-19",
      item: "back-squat",
    });
  });

  it("reads the names between the window and the item", () => {
    expect(parseHash("#running@2026-10-12_2026-10-19~Tempo%205k,a%2Cb%2Fc/x", tabs, weeks)).toEqual(
      {
        tab: "running",
        from: "2026-10-12",
        to: "2026-10-19",
        names: ["Tempo 5k", "a,b/c"],
        item: "x",
      },
    );
    expect(parseHash("#all~Easy,%E0,", tabs, weeks)).toEqual({
      tab: "all",
      from: "2026-10-05",
      to: "2026-10-19",
      names: ["Easy"],
    });
    expect(parseHash("#all~", tabs, weeks)).toEqual({
      tab: "all",
      from: "2026-10-05",
      to: "2026-10-19",
    });
  });

  it("drops an item that is not valid URI text", () => {
    expect(parseHash("#strengthTraining/%E0", tabs, weeks)).toEqual({
      tab: "strengthTraining",
      from: "2026-10-05",
      to: "2026-10-19",
    });
  });

  it("falls back to the All tab and every week", () => {
    const all = { tab: "all", from: "2026-10-05", to: "2026-10-19" };
    expect(parseHash("", tabs, weeks)).toEqual(all);
    expect(parseHash("#running!x", tabs, weeks)).toEqual(all);
    expect(parseHash("#swimming@1999-01-04_2026-10-19", tabs, weeks)).toEqual(all);
    expect(parseHash("#running@2026-10-19_2026-10-05", tabs, weeks)).toEqual({
      ...all,
      tab: "running",
    });
  });

  it("writes the hash that it reads", () => {
    const s = { tab: "alpineSkiing", from: "2026-10-12", to: "2026-10-19", item: "x" };
    expect(parseHash(formatHash(s), tabs, weeks)).toEqual(s);
    const n = { ...s, names: ["Tempo 5k", "a,b/c~d"] };
    expect(parseHash(formatHash(n), tabs, weeks)).toEqual(n);
    expect(formatHash({ ...s, names: [] })).toBe("#alpineSkiing@2026-10-12_2026-10-19/x");
    expect(formatHash({ tab: "all", from: "2026-10-05", to: "2026-10-19" })).toBe(
      "#all@2026-10-05_2026-10-19",
    );
  });
});

describe("boards in tab order", () => {
  it("puts other sports, sorted, between the type boards and Other", () => {
    expect(boardOrder(new Set(["rowing", "running", "alpineSkiing"]))).toEqual([
      ...GROUPS.slice(0, -1),
      "alpineSkiing",
      "rowing",
      "generic",
    ]);
  });

  it("lists the boards of the activities in tab order, other sports included", () => {
    expect(
      groupsIn([
        { type: "yoga" },
        { type: "rowing", sport: "rowing" },
        { type: "running", sport: "running" },
      ]),
    ).toEqual(["running", "rowing", "generic"]);
  });

  it("has a tab only for the sports with activities, or that the settings name", () => {
    const acts = [
      { type: "running", sport: "running" },
      { type: "boxing", sport: "boxing" },
    ];
    expect(tabsFor(acts, {})).toEqual(["all", "recovery", "running", "boxing"]);
    expect(tabsFor(acts, { sports: ["cycling", "boxing"], exclude: ["recovery"] })).toEqual([
      "all",
      "cycling",
      "boxing",
    ]);
    expect(tabsFor([], {})).toEqual(["all", "recovery"]);
  });

  it.each([
    [{ yearReview: true }, ["all", "recovery", "year", "running"]],
    [{ yearReview: true, exclude: ["recovery"] }, ["all", "year", "running"]],
    [{ yearReview: true, sports: ["cycling"] }, ["all", "recovery", "year", "cycling"]],
    [{ yearReview: false }, ["all", "recovery", "running"]],
    [{}, ["all", "recovery", "running"]],
  ])("has the Year tab right after Recovery only with the setting on: %j", (settings, tabs) => {
    expect(tabsFor([{ type: "running", sport: "running" }], settings)).toEqual(tabs);
  });

  it.each([["yes"], [1], [null]])("has no Year tab for a setting edited to %j", (value) => {
    // the settings block of a page file, edited by hand
    const settings = JSON.parse(JSON.stringify({ yearReview: value }));
    expect(tabsFor([], settings)).toEqual(["all", "recovery"]);
  });

  it("has the Year tab without any activity", () => {
    expect(tabsFor([], { yearReview: true })).toEqual(["all", "recovery", "year"]);
  });
});

describe("distance and time for pace", () => {
  it("adds only the sessions that have both a distance and a time", () => {
    expect(
      timedDistance([
        { km: 10, duration: "50:00" },
        { duration: "1:00:00" }, // no distance: an indoor ride without a sensor
        { km: 5 }, // no time
        { km: 0, duration: "10:00" },
      ]),
    ).toEqual({ km: 10, seconds: 3000 });
  });

  it("gives zero for no session", () => {
    expect(timedDistance([])).toEqual({ km: 0, seconds: 0 });
  });
});

describe("late automatic refresh", () => {
  const due = "2026-10-31T07:00:00.000Z";
  const at = (min: number) => Date.parse(due) + min * 60_000;
  it("is not late up to 60 minutes after the due time", () => {
    expect(isLate(due, at(-120))).toBe(false);
    expect(isLate(due, at(59))).toBe(false);
    expect(isLate(due, at(60) - 1)).toBe(false);
    expect(isLate(due, at(60))).toBe(false);
  });
  it("is late after 60 minutes", () => {
    expect(isLate(due, at(60) + 1)).toBe(true);
    expect(isLate(due, at(61))).toBe(true);
  });
  it("is never late without a due time or with a bad one", () => {
    expect(isLate(undefined, at(600))).toBe(false);
    expect(isLate("", at(600))).toBe(false);
    expect(isLate("tomorrow", at(600))).toBe(false);
  });
});

describe("isRunning", () => {
  it("finds a run by its board, and falls back to the type key without a sport", () => {
    expect(isRunning({ type: "virtual_run", sport: "running" })).toBe(true);
    expect(isRunning({ type: "treadmill_running" })).toBe(true);
    expect(isRunning({ type: "x_running", sport: null } as never)).toBe(true);
    expect(isRunning({ type: "x_running", sport: "" })).toBe(true);
    expect(isRunning({ type: "x_running", sport: 5 } as never)).toBe(true);
    expect(isRunning({ type: "running", sport: "cycling" })).toBe(false);
    expect(isRunning({ type: "cycling", sport: "cycling" })).toBe(false);
    expect(isRunning({})).toBe(false);
  });

  it("does not throw on a type or sport that is not a text", () => {
    expect(isRunning({ type: 5 } as never)).toBe(false);
    expect(isRunning({ type: 5, sport: 5 } as never)).toBe(false);
  });
});

describe("weekIndex", () => {
  const weeks = ["2026-10-12", "2026-10-19"];
  it.each([
    ["the Monday", "2026-10-19 07:00:00", 1],
    ["the Sunday", "2026-10-25 21:00:00", 1],
    ["the first week", "2026-10-12 07:00:00", 0],
    ["before the weeks", "2026-10-11 07:00:00", -1],
    ["after the weeks", "2026-10-26 07:00:00", -1],
    ["no start", undefined, -1],
    ["a start that is not a date", "yesterday", -1],
  ])("finds %s", (_, start, i) => {
    expect(weekIndex({ start } as Activity, weeks)).toBe(i);
  });

  it.each([
    ["the Sunday of the first week", "2026-10-11", 0],
    ["a day in the gap", "2026-10-14", -1],
    ["the Monday after the gap", "2026-10-19", 1],
  ])("finds %s of weeks that are not next to each other", (_, day, i) => {
    const gap = ["2026-10-05", "2026-10-19"];
    // 2026-10-05 is a Monday, so its Sunday is 2026-10-11
    expect(weekIndex({ start: `${day} 07:00:00` } as Activity, gap)).toBe(i);
  });

  it("gives -1 for an empty list", () => {
    expect(weekIndex({ start: "2026-10-12 07:00:00" } as Activity, [])).toBe(-1);
  });

  it("does one date step for 53 weeks", () => {
    const many = Array.from({ length: 53 }, (_, k) => addDays("2025-10-13", 7 * k));
    const spy = vi.spyOn(Date, "parse");
    try {
      expect(weekIndex({ start: `${many[52]} 07:00:00` } as Activity, many)).toBe(52);
      expect(spy.mock.calls.length).toBeLessThanOrEqual(1);
    } finally {
      spy.mockRestore();
    }
  });
});
