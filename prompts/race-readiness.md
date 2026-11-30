Check if I am ready for my race, as a running coach. Use the tools of the `garmin-personal` MCP
server. Today is {{today}}.

Race: {{race}}.
{{missing}}
1. Call `writeDashboard` with `preview` = true and `weeks` = 12. It writes no page file and returns
   the `digest`: the weekly km and load, the weekly easy/hard zone share and long-run share, the load
   of the last 7 and 28 days, best efforts, races, the long runs and races with their split and HR
   drift (`longRuns`), the longest run (`longestRun`), the race predictions (`racePredictions`), HRV
   (`hrvLast14`) and sleep (`recovery`). Quote the digest numbers
   instead of your own sums. Do not call `getDashboardData`: its whole result is too large for this
   check. When `settings.sports` is there and lacks `running`, say that the dashboard leaves out
   running, which this check needs, and stop.

Then answer in chat, in this order:

- **Countdown**: the days left to the race.
- **Training block**: a table of the run km (`weekly.<monday>.runKm`), the load, the easy / hard %
  (`runEasyPct` / `runHardPct`) and the long run % (`longRunSharePct`) of each week. A null value in
  the table is "n/a". Name each week whose long run is over 35% of its km, except the week of today
  ({{today}}): it is not over, so one run can be most of its km. When `runIntensityApproximate` is
  true, say that some runs count in the zone of their average HR. The
  first week can be partial (`partial: true`): say so. Also the longest run and its date
  (`longestRun`). For each long run (`longRuns`): the pace of the first and the second half, the
  split, and the HR drift. An HR drift of 5% or less shows a solid aerobic base. `null` is n/a: for
  example, a lap without heart rate. Then the aerobic efficiency (`aerobicEfficiency`): the metres
  per heartbeat of the runs below zone 4, the last `comparedWeeks` weeks against the first, and the
  change in % (`changePct`). A higher value is more distance for each heartbeat. A null value, or no
  `aerobicEfficiency`, is n/a.
- **Load and taper**: the load of the last 7 days against the weekly average of the last 28
  (`load.acuteToChronic`). If it is null, write "n/a": the data has fewer than 28 days, or no
  load. In the last 2 weeks before a race the load should drop: say if it does, or how to use the
  days left. When `settings.sports` is there, say that the load counts only the sports that the
  page keeps.
- **Prediction**: the predicted race times of `racePredictions`. The first row is the estimate;
  show the others too. {{goalLine}}
- **Recovery**: Garmin's 7-day HRV average (`weeklyAvg`) of the last night against the one 7 nights
  before, from `hrvLast14`; the average sleep hours and score of the last 7 nights, from `recovery`
  (your own average: say so). When `settings.exclude` has `recovery`, leave out the HRV and sleep.
- **Race plan**: the target pace for each quarter of the race, for an even or slightly negative
  split, {{planFrom}}.

Every number comes from a tool result or from the averages that this prompt asks for. **Never
invent or estimate a missing value**: a missing value or a failed call shows as "n/a". If a call
fails, say which one and why in one line. Apart from that, do not mention the data or the sports
that the `settings` of the reply exclude, also where a rule above names a missing value. Do not
create or change a dashboard.
