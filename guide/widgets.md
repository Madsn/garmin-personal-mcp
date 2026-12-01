# Widget catalogue

The built-in widgets of the dashboard. `pnpm guide` writes this page from the code: do not change
it by hand.

| Widget | Id | Shows | Types | Width |
| ------ | -- | ----- | ----- | ----- |
| Overview | `kpis` | Window totals; the last 7 days against the 4-week average for distance and time; the 7:28 load ratio; last night's HRV against its 7-day average. | all and each type | 3 |
| Readiness today | `readiness` | Today's verdict (go easy, normal, ready to push) from HRV status, sleep score, resting HR and the load ratio. The dashboard's own rule. | - | 2 |
| Warning signs | `warningSigns` | The days in a row with warning signs, up to the newest day: a day has them when 2 or more of resting HR 5 bpm or more above its 7-day average, last night's HRV under its range and a sleep score under 60 are true. One day is a note, 2 in a row a warning. The numbers of that day and a 7-day strip. The dashboard's own rule, not a diagnosis. | - | 3 |
| Fitness age | `fitnessAge` | Garmin fitness age against actual age, the achievable age, and, under Details, its components with Garmin's targets. | - | 1 |
| Period comparison | `periodComparison` | Sessions, distance, time and load of the window against the same number of days right before it, per type and in total. | all and each type | 3 |
| Records | `records` | The longest session of each sport (by distance, else by time; by time for strength and racket sports) and the heaviest set (the most reps when weights are equal). On the all board also best efforts and the best estimated 1RM of each exercise: 4 first, the others under Show all. | all and each type | 3 |
| Weekly volume | `weeklyVolume` | Time, distance, sessions or load of each week, stacked by type, with a 4-week average line. | all and each type | 2 |
| Intensity minutes | `intensityMinutes` | Moderate + 2 x vigorous minutes of the activities each week, against 150 minutes. | all and each type | 1 |
| Load safety | `loadSafety` | Weekly load with its change against the week before (flagged above +10%), and 7-day monotony and strain (Foster). A second chart gives the monotony and strain of each week; a monotony above 2 is red. | - | 3 |
| Fitness, fatigue and form | `fitnessFatigue` | Fitness (42-day) and fatigue (7-day) averages of the daily load, and form: fitness minus fatigue, to time a taper. | - | 3 |
| Consistency | `calendar` | A heatmap of the training minutes of each day, with the months over it and the active days of each week under it; a day shows its activities on hover or touch. Above it: the average active days a week of the window, and the weeks in a row with 3 or more active days, at the end of the window and at best, up to its last week. | all and each type | 3 |
| Load vs recovery | `loadVsRecovery` | Daily load by type (bars) with nightly HRV (line). | all and each type | 3 |
| HRV | `hrv` | Nightly HRV of the last 14 days with its 7-day average and the balanced range. | - | 1 |
| Resting HR | `restingHr` | Resting HR of the last 14 days. | - | 1 |
| Stress | `stress` | Average stress of the last 14 days, from Garmin (0 to 100; lower is calmer). | - | 3 |
| Recovery trend | `recoveryTrend` | Weekly average of sleep, sleep score and resting HR over the week window. Needs the setting recoveryHistory. | - | 3 |
| Sleep | `sleep` | Sleep stages and sleep score of the last 14 nights. | - | 1 |
| Sleep need | `sleepNeed` | Sleep against the sleep need of the last 14 nights, with the average gap. | - | 1 |
| Bedtime | `bedtime` | Bedtimes of the last 14 nights and their spread. | - | 1 |
| Body battery | `bodyBattery` | Body battery high and low of the last 14 days. | - | 1 |
| Activities | `activities` | The activities of the window, 10 rows first; activities with laps open to show them. | all and each type | 3 |
| Coach notes | `coachNotes` | The coach notes that the assistant writes for the data. | - | 3 |
| Summary | `typeKpis` | Sessions, time, distance with pace or speed, HR, Garmin load and its share, and the last 7 days against the 4-week average. | all and each type | 3 |
| Each week | `typeWeekly` | Time, distance or sessions of each week. | all and each type | 2 |
| Time in HR zones | `hrZones` | Minutes in HR zones 1-5 each week. | all and each type | 1 |
| Best efforts | `bestEfforts` | The fastest 1 km, mile, 5 km, 10 km, half marathon and marathon in the window, and the pace of the fastest 5 km and 10 km of each week. | running | 1 |
| Races | `races` | Each race with its time, pace, HR, power and aerobic training effect. | running | 2 |
| Aerobic fitness | `aerobicFitness` | Pace against HR of each run (older runs paler), weekly pace, and the efficiency (metres per heartbeat) of the runs below Z4: each run, the weekly mean and the last weeks against the first. | running | 2 |
| Easy and hard training | `intensityShare` | The share of time in Z1-2 (easy) and Z4-5 (hard) each week, of runs or rides. | running, cycling | 1 |
| Ride efficiency | `rideEfficiency` | The efficiency (normalized power per heartbeat) of the rides below Z4: each ride, the weekly mean and the last weeks against the first. It needs a power meter. | cycling | 3 |
| Running form | `runningForm` | Weekly cadence, ground contact, stride, vertical oscillation and ratio, and power, one small chart for each: 2 in a tile of one column, 3 in one of two, 4 in a full-width one, the others under Show all. | running | 3 |
| Run Walk Run | `runWalk` | Run Walk Run sessions: the pace of the run segments, the overall pace and the walk time. | running | 1 |
| Training effect | `trainingEffect` | Aerobic and anaerobic training effect of each run, and the training effect labels of each week. | running | 2 |
| Race predictor | `racePredictor` | Predicted 5 km, 10 km, half marathon and marathon times (Riegel), from the best effort of 5 km or more. | running | 1 |
| Long runs and pace split | `longRuns` | The share of the longest run in each week's km (flagged above 35%), weekly ascent, and the pace split and HR drift of races and long runs. | running | 2 |
| Workout trend | `workoutTrend` | The same workout (runs with the same name, without the place that Garmin puts before it) across weeks: pace, HR, efficiency, running form and the laps on the planned target, up to 3 workouts side by side; intervals by their work laps. Only on a page with the workout comparison (setting workouts). | running | 3 |
| Sets per movement | `setsPerCategory` | A grid of the completed sets of each movement category each week, most sets first, with the total of each movement and of each week. | strengthTraining | 2 |
| Muscle-group balance | `muscleBalance` | Average weekly sets of each muscle group against 10-20, without the week in progress, the push:pull ratio, and a grid of the sets of each group in the last 12 weeks. | strengthTraining | 1 |
| Planned exercises hit | `planAdherence` | The planned exercises hit and missed each week, from the plan that the watch ran, and the exercises missed most with the reason. Only the sessions you did: a skipped planned session leaves no file and is not counted. | strengthTraining | 3 |
| Exercises | `exercises` | Each exercise by muscle group, with sort, search and group filter, and a tag on a stalled or falling lift; a row opens its trend and its sessions. | strengthTraining | 3 |
| Sessions | `strengthSessions` | Each strength session with its exercises and sets in order, the last 6 first, the others under Show all. | strengthTraining | 3 |
| Pace and walks | `walkDetails` | Weekly pace and average HR, and steps, cadence and body battery change of each walk. | walking, hiking | 2 |
| Daily steps | `steps` | Daily steps against the goal, and floors, for the last 14 days. | - | 1 |
| Vertical speed | `hikeVertical` | Vertical metres per hour of moving time of each activity with ascent, with a note that the route moves the number. | hiking, walking, running, cycling | 3 |
| Rides | `bikeDetails` | Weekly speed and ascent, each ride, and indoor against outdoor time; for mountain-bike rides, the grit and flow of each ride. | cycling | 3 |
| Swims | `swimDetails` | Each swim with pace per 100 m, SWOLF, lengths, strokes, strokes per length, distance per stroke and pool length. | swimming | 3 |
| Swim technique trend | `swimTrend` | Pace and strokes per length of the pool swims of one pool length, swim after swim. Needs a pool swim. | swimming | 3 |
| Sessions and intensity | `racketDetails` | Each racket session: sport, HR, time in Z3+, Z4-5 share, calories per hour, training effect, and its load against a run of the same length. | racket, generic | 3 |
| Totals of the year | `yearTotals` | The calendar year in numbers: sessions, active days, distance, time, ascent, calories and load, with the days that the recap has when some are missing. Needs the setting yearReview. | - | 3 |
| Month by month | `yearMonths` | Each month of the year: its load as a bar (its time when no session has a load), with sessions, active days, distance and time in the folded numbers. A month without data has no bar. Needs the setting yearReview. | - | 3 |
| Sports of the year | `yearSports` | Each sport of the year: its time as a bar, with sessions, distance, time and load in the folded numbers, and the top sport. Needs the setting yearReview. | - | 1 |
| Weekdays and times | `yearRhythm` | The sessions of the year by weekday and by time of day, as bars with the top one marked: night 22:00-4:59, morning 5:00-11:59, afternoon 12:00-17:59, evening 18:00-21:59. Needs the setting yearReview. | - | 2 |
| Highlights of the year | `yearHighlights` | The biggest month and week, the best 4 weeks, the most consistent month, the longest session and the one with the highest load. Needs the setting yearReview. | - | 2 |
| Longest streaks | `yearStreaks` | The most days in a row and the most weeks in a row with a session, with their dates. Needs the setting yearReview. | - | 1 |
| Records of the year | `yearRecords` | The best efforts of the runs of the year, distance by distance: each time that was faster than all before it, as a step of a line. A distance with one such time shows it as a number. Needs the setting yearReview. | - | 3 |
| HRV and resting HR by month | `yearRecovery` | The mean nightly HRV and resting HR of each month of the year, each in its own chart, from the days that the cache has. Needs the setting yearReview. | - | 3 |

_Types_ are the types that the widget can show. A widget without types shows the same thing on
every board. _Width_ is the default width in columns.

## The preset of each board

| Board | Widgets, in order |
| ----- | ----------------- |
| all | `kpis`, `readiness`, `calendar`, `periodComparison`, `weeklyVolume`, `intensityMinutes`, `records`, `loadSafety`, `fitnessFatigue`, `loadVsRecovery`, `activities`, `coachNotes` |
| recovery | `readiness`, `fitnessAge`, `warningSigns`, `loadVsRecovery`, `hrv`, `restingHr`, `sleep`, `sleepNeed`, `bedtime`, `bodyBattery`, `stress`, `recoveryTrend` |
| year | `yearTotals`, `yearMonths`, `yearSports`, `yearRhythm`, `yearHighlights`, `yearStreaks`, `yearRecords`, `yearRecovery` |
| running | `typeKpis`, `typeWeekly`, `hrZones`, `records`, `races`, `racePredictor`, `aerobicFitness`, `bestEfforts`, `trainingEffect`, `intensityShare`, `runningForm`, `longRuns`, `runWalk`, `workoutTrend`, `activities` |
| strengthTraining | `typeKpis`, `typeWeekly`, `hrZones`, `records`, `setsPerCategory`, `muscleBalance`, `planAdherence`, `exercises`, `strengthSessions` |
| walking | `typeKpis`, `typeWeekly`, `hrZones`, `records`, `steps`, `walkDetails`, `activities` |
| hiking | `typeKpis`, `typeWeekly`, `hrZones`, `records`, `hikeVertical`, `activities` |
| cycling | `typeKpis`, `typeWeekly`, `hrZones`, `records`, `intensityShare`, `rideEfficiency`, `hikeVertical`, `bikeDetails`, `activities` |
| swimming | `typeKpis`, `typeWeekly`, `hrZones`, `records`, `swimTrend`, `swimDetails`, `activities` |
| racket | `typeKpis`, `typeWeekly`, `hrZones`, `records`, `racketDetails`, `activities` |
| generic | `typeKpis`, `typeWeekly`, `hrZones`, `records`, `activities` |
