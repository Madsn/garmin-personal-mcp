/** What each built-in widget shows, in English, for Claude (editDashboard) and the docs. Not in the page. */
export const ABOUT: Record<string, string> = {
  kpis: "Window totals; the last 7 days against the 4-week average for distance and time; the 7:28 load ratio; last night's HRV against its 7-day average.",
  readiness:
    "Today's verdict (go easy, normal, ready to push) from HRV status, sleep score, resting HR and the load ratio. The dashboard's own rule.",
  warningSigns:
    "The days in a row with warning signs, up to the newest day: a day has them when 2 or more of resting HR 5 bpm or more above its 7-day average, last night's HRV under its range and a sleep score under 60 are true. One day is a note, 2 in a row a warning. The numbers of that day and a 7-day strip. The dashboard's own rule, not a diagnosis.",
  fitnessAge:
    "Garmin fitness age against actual age, the achievable age, and, under Details, its components with Garmin's targets.",
  periodComparison:
    "Sessions, distance, time and load of the window against the same number of days right before it, per type and in total.",
  records:
    "The longest session of each sport (by distance, else by time; by time for strength and racket sports) and the heaviest set (the most reps when weights are equal). On the all board also best efforts and the best estimated 1RM of each exercise: 4 first, the others under Show all.",
  weeklyVolume:
    "Time, distance, sessions or load of each week, stacked by type, with a 4-week average line.",
  intensityMinutes:
    "Moderate + 2 x vigorous minutes of the activities each week, against 150 minutes.",
  loadSafety:
    "Weekly load with its change against the week before (flagged above +10%), and 7-day monotony and strain (Foster). A second chart gives the monotony and strain of each week; a monotony above 2 is red.",
  fitnessFatigue:
    "Fitness (42-day) and fatigue (7-day) averages of the daily load, and form: fitness minus fatigue, to time a taper.",
  calendar:
    "A heatmap of the training minutes of each day, with the months over it and the active days of each week under it; a day shows its activities on hover or touch. Above it: the average active days a week of the window, and the weeks in a row with 3 or more active days, at the end of the window and at best, up to its last week.",
  loadVsRecovery: "Daily load by type (bars) with nightly HRV (line).",
  hrv: "Nightly HRV of the last 14 days with its 7-day average and the balanced range.",
  restingHr: "Resting HR of the last 14 days.",
  stress: "Average stress of the last 14 days, from Garmin (0 to 100; lower is calmer).",
  recoveryTrend:
    "Weekly average of sleep, sleep score and resting HR over the week window. Needs the setting recoveryHistory.",
  sleep: "Sleep stages and sleep score of the last 14 nights.",
  sleepNeed: "Sleep against the sleep need of the last 14 nights, with the average gap.",
  bedtime: "Bedtimes of the last 14 nights and their spread.",
  bodyBattery: "Body battery high and low of the last 14 days.",
  activities:
    "The activities of the window, 10 rows first; activities with laps open to show them.",
  coachNotes: "The coach notes that the assistant writes for the data.",
  typeKpis:
    "Sessions, time, distance with pace or speed, HR, Garmin load and its share, and the last 7 days against the 4-week average.",
  typeWeekly: "Time, distance or sessions of each week.",
  hrZones: "Minutes in HR zones 1-5 each week.",
  bestEfforts:
    "The fastest 1 km, mile, 5 km, 10 km, half marathon and marathon in the window, and the pace of the fastest 5 km and 10 km of each week.",
  races: "Each race with its time, pace, HR, power and aerobic training effect.",
  aerobicFitness:
    "Pace against HR of each run (older runs paler), weekly pace, and the efficiency (metres per heartbeat) of the runs below Z4: each run, the weekly mean and the last weeks against the first.",
  intensityShare: "The share of time in Z1-2 (easy) and Z4-5 (hard) each week, of runs or rides.",
  rideEfficiency:
    "The efficiency (normalized power per heartbeat) of the rides below Z4: each ride, the weekly mean and the last weeks against the first. It needs a power meter.",
  runningForm:
    "Weekly cadence, ground contact, stride, vertical oscillation and ratio, and power, one small chart for each: 2 in a tile of one column, 3 in one of two, 4 in a full-width one, the others under Show all.",
  runWalk:
    "Run Walk Run sessions: the pace of the run segments, the overall pace and the walk time.",
  trainingEffect:
    "Aerobic and anaerobic training effect of each run, and the training effect labels of each week.",
  racePredictor:
    "Predicted 5 km, 10 km, half marathon and marathon times (Riegel), from the best effort of 5 km or more.",
  longRuns:
    "The share of the longest run in each week's km (flagged above 35%), weekly ascent, and the pace split and HR drift of races and long runs.",
  workoutTrend:
    "The same workout (runs with the same name, without the place that Garmin puts before it) across weeks: pace, HR, efficiency, running form and the laps on the planned target, up to 3 workouts side by side; intervals by their work laps. Only on a page with the workout comparison (setting workouts).",
  setsPerCategory:
    "A grid of the completed sets of each movement category each week, most sets first, with the total of each movement and of each week.",
  muscleBalance:
    "Average weekly sets of each muscle group against 10-20, without the week in progress, the push:pull ratio, and a grid of the sets of each group in the last 12 weeks.",
  planAdherence:
    "The planned exercises hit and missed each week, from the plan that the watch ran, and the exercises missed most with the reason. Only the sessions you did: a skipped planned session leaves no file and is not counted.",
  exercises:
    "Each exercise by muscle group, with sort, search and group filter, and a tag on a stalled or falling lift; a row opens its trend and its sessions.",
  strengthSessions:
    "Each strength session with its exercises and sets in order, the last 6 first, the others under Show all.",
  walkDetails:
    "Weekly pace and average HR, and steps, cadence and body battery change of each walk.",
  steps: "Daily steps against the goal, and floors, for the last 14 days.",
  hikeVertical:
    "Vertical metres per hour of moving time of each activity with ascent, with a note that the route moves the number.",
  bikeDetails:
    "Weekly speed and ascent, each ride, and indoor against outdoor time; for mountain-bike rides, the grit and flow of each ride.",
  swimDetails:
    "Each swim with pace per 100 m, SWOLF, lengths, strokes, strokes per length, distance per stroke and pool length.",
  swimTrend:
    "Pace and strokes per length of the pool swims of one pool length, swim after swim. Needs a pool swim.",
  racketDetails:
    "Each racket session: sport, HR, time in Z3+, Z4-5 share, calories per hour, training effect, and its load against a run of the same length.",
  yearTotals:
    "The calendar year in numbers: sessions, active days, distance, time, ascent, calories and load, with the days that the recap has when some are missing. Needs the setting yearReview.",
  yearMonths:
    "Each month of the year: its load as a bar (its time when no session has a load), with sessions, active days, distance and time in the folded numbers. A month without data has no bar. Needs the setting yearReview.",
  yearSports:
    "Each sport of the year: its time as a bar, with sessions, distance, time and load in the folded numbers, and the top sport. Needs the setting yearReview.",
  yearRhythm:
    "The sessions of the year by weekday and by time of day, as bars with the top one marked: night 22:00-4:59, morning 5:00-11:59, afternoon 12:00-17:59, evening 18:00-21:59. Needs the setting yearReview.",
  yearHighlights:
    "The biggest month and week, the best 4 weeks, the most consistent month, the longest session and the one with the highest load. Needs the setting yearReview.",
  yearStreaks:
    "The most days in a row and the most weeks in a row with a session, with their dates. Needs the setting yearReview.",
  yearRecords:
    "The best efforts of the runs of the year, distance by distance: each time that was faster than all before it, as a step of a line. A distance with one such time shows it as a number. Needs the setting yearReview.",
  yearRecovery:
    "The mean nightly HRV and resting HR of each month of the year, each in its own chart, from the days that the cache has. Needs the setting yearReview.",
};
