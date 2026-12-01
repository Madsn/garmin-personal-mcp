# Languages

The dashboard has English, Italian, German, French, Spanish and Portuguese built in. A page holds
English and the language of your Garmin profile. The [page settings](dashboard.md#page-settings)
choose other built-in languages, for example Italian only. You can add any language, and you can
change the built-in texts.

## When the dashboard does not have your language

When the language of your Garmin profile is not built in and not added, for example Russian, the
page shows English. The assistant tells you after it writes or updates the page, and offers to add
the language. The settings menu of the page also says that the language is not in the page. When you add it, the page opens in your language.

## Add a language through your assistant

Run the `dashboard-language` prompt. Give the language, for example "Dutch". Without a language,
the assistant uses the language of the conversation. For a built-in language, the assistant does
not translate: the [page settings](dashboard.md#page-settings) choose it. For other languages, the
assistant:

1. gets the English texts from the `editDashboard` tool.
2. translates them. Each `{placeholder}` stays as it is.
3. saves them in the page with `editDashboard`.
4. translates your custom widgets too. Their texts stay in your widget library, so each page gets
   them.

Reload the page. The **Language** menu shows the language by its own name, for example
_Nederlands_. A text without a translation shows in English.

The server accepts only the keys of the English texts, with the same placeholders. After a server
update with new texts, the update prompt tells the assistant which texts are missing.

To remove a language that you added, ask your assistant. For example: "Remove the Dutch language
from the page". The assistant calls `editDashboard` with `removeLanguages`. Built-in languages stay:
the [page settings](dashboard.md#page-settings) choose them. When the settings add a built-in
language, the assistant translates your custom widgets into it. Before the server deletes the texts
of a language, your client can ask you to confirm in a form. When you decline, the server deletes
nothing. Claude Code (tested with 2.1.329) and the MCP Inspector (tested with 2.16.0) show this
form. A client without the form deletes the texts at once: Claude Desktop does this (tested with
6.6395.1).

To change one text of a built-in language, ask your assistant. For example: "In Italian, call the
readiness widget _Forma di oggi_".

## Add a built-in language

A built-in language is in every page, unless the [page settings](dashboard.md#page-settings) leave it
out. To add one:

1. Copy `src/page/i18n/locales/it.json` to `src/page/i18n/locales/<code>.json`, for example
   `nl.json`.
2. Translate every text. Keep each `{placeholder}`. A text with `|` has a singular and a plural
   form: keep the `|`.
3. Import the file in `src/page/i18n/built-in.ts` and add it to `BUILT_IN`. The page shows the language by its own name.
4. Run `pnpm test`. The tests make sure that the new language has every key and every placeholder.

## The texts

<!-- keys:start -->
| Key | English text |
| --- | ------------ |
| `title` | Training + Recovery |
| `headline` | Training load, recovery and progress from Garmin Connect |
| `na` | n/a |
| `noData` | This page has no data yet. Ask your assistant to write the dashboard. |
| `period` | {from} to {to} |
| `inProgress` | * week in progress |
| `menu.settings` | Settings |
| `chat.fullscreen` | Full screen |
| `chat.exitFullscreen` | Exit full screen |
| `menu.theme` | Theme |
| `footer.updated` | Data from Garmin Connect, updated {date} |
| `footer.failed` | Days not read from Garmin: {n} (their values show n/a) |
| `footer.license` | MIT License |
| `menu.language` | Language |
| `lang.auto` | Auto |
| `lang.missing` | {language} is not in this page yet. Ask your assistant to add it. |
| `themeGroup.auto` | Auto |
| `themeGroup.dark` | Dark |
| `themeGroup.light` | Light |
| `themeGroup.accessible` | Accessible |
| `theme.system` | System |
| `theme.midnight` | Midnight |
| `theme.graphite` | Graphite |
| `theme.ocean` | Ocean |
| `theme.forest` | Forest |
| `theme.plum` | Plum |
| `theme.light` | Light |
| `theme.paper` | Paper |
| `theme.mist` | Mist |
| `theme.munich` | Munich |
| `theme.munichDark` | Munich dark |
| `theme.hcDark` | High contrast dark |
| `theme.hcLight` | High contrast light |
| `window.label` | Weeks |
| `window.last` | Last {n} weeks |
| `window.all` | All |
| `window.from` | From week |
| `window.to` | To week |
| `names.label` | Activity names |
| `names.all` | All |
| `names.count` | {n} chosen\|{n} chosen |
| `names.search` | Search names |
| `names.noMatch` | No name matches. |
| `names.remove` | Remove {name} |
| `names.clear` | Show all |
| `type.all` | All |
| `type.recovery` | Recovery |
| `type.year` | Year |
| `type.running` | Run |
| `type.strengthTraining` | Strength |
| `type.walking` | Walk |
| `type.hiking` | Hike |
| `type.cycling` | Bike |
| `type.swimming` | Swim |
| `type.racket` | Racket sports |
| `type.generic` | Other |
| `type.transition` | Transition |
| `type.fitnessEquipment` | Fitness equipment |
| `type.basketball` | Basketball |
| `type.soccer` | Soccer |
| `type.tennis` | Tennis |
| `type.americanFootball` | American football |
| `type.training` | Training |
| `type.crossCountrySkiing` | Cross-country skiing |
| `type.alpineSkiing` | Alpine skiing |
| `type.snowboarding` | Snowboarding |
| `type.rowing` | Rowing |
| `type.mountaineering` | Mountaineering |
| `type.multisport` | Multisport |
| `type.paddling` | Paddling |
| `type.flying` | Flying |
| `type.eBiking` | E-bike |
| `type.motorcycling` | Motorcycling |
| `type.boating` | Boating |
| `type.driving` | Driving |
| `type.golf` | Golf |
| `type.hangGliding` | Hang gliding |
| `type.horsebackRiding` | Horseback riding |
| `type.hunting` | Hunting |
| `type.fishing` | Fishing |
| `type.inlineSkating` | Inline skating |
| `type.rockClimbing` | Rock climbing |
| `type.sailing` | Sailing |
| `type.iceSkating` | Ice skating |
| `type.skyDiving` | Skydiving |
| `type.snowshoeing` | Snowshoeing |
| `type.snowmobiling` | Snowmobiling |
| `type.standUpPaddleboarding` | Stand-up paddleboarding |
| `type.surfing` | Surfing |
| `type.wakeboarding` | Wakeboarding |
| `type.waterSkiing` | Water skiing |
| `type.kayaking` | Kayaking |
| `type.rafting` | Rafting |
| `type.windsurfing` | Windsurfing |
| `type.kitesurfing` | Kitesurfing |
| `type.tactical` | Tactical |
| `type.jumpmaster` | Jumpmaster |
| `type.boxing` | Boxing |
| `type.floorClimbing` | Floor climbing |
| `type.baseball` | Baseball |
| `type.diving` | Diving |
| `type.shooting` | Shooting |
| `type.winterSport` | Winter sports |
| `type.grinding` | Grinding |
| `type.hiit` | HIIT |
| `type.videoGaming` | Video gaming |
| `type.wheelchairPushWalk` | Wheelchair push walk |
| `type.wheelchairPushRun` | Wheelchair push run |
| `type.meditation` | Meditation |
| `type.paraSport` | Para sport |
| `type.discGolf` | Disc golf |
| `type.teamSport` | Team sports |
| `type.cricket` | Cricket |
| `type.rugby` | Rugby |
| `type.hockey` | Hockey |
| `type.lacrosse` | Lacrosse |
| `type.volleyball` | Volleyball |
| `type.waterTubing` | Water tubing |
| `type.wakesurfing` | Wakesurfing |
| `type.waterSport` | Water sports |
| `type.archery` | Archery |
| `type.mixedMartialArts` | Mixed martial arts |
| `type.motorSports` | Motorsports |
| `type.snorkeling` | Snorkeling |
| `type.dance` | Dance |
| `type.jumpRope` | Jump rope |
| `type.poolApnea` | Pool apnea |
| `type.mobility` | Mobility |
| `type.geocaching` | Geocaching |
| `type.canoeing` | Canoeing |
| `tabs.label` | Activity types |
| `edit.start` | Edit layout |
| `edit.done` | Done |
| `edit.add` | Add widget |
| `edit.reset` | Reset board |
| `edit.arrange` | Auto-arrange |
| `edit.tip` | Tip: swap {a} and {b} to even out the rows. |
| `edit.tipApply` | Swap |
| `edit.tipFailed` | Swapping {a} and {b} does not even out the rows here, so the board stays as it was. |
| `edit.discard` | Discard |
| `edit.bar` | Edit layout |
| `edit.editing` | Editing · {board} |
| `edit.unsaved` | Unsaved changes |
| `discard.title` | Discard your changes? |
| `discard.text` | The layout goes back to how it was before you selected Edit layout, on every board. |
| `discard.keep` | Keep editing |
| `discard.confirm` | Discard changes |
| `edit.copy` | Copy layout |
| `edit.hide` | Hide {title} |
| `edit.show` | Show {title} |
| `edit.remove` | Remove {title} |
| `edit.move` | Move {title} |
| `edit.moveHint` | Drag to move, or press Space and then the arrow keys |
| `edit.width` | Width of {title} |
| `edit.widthValue` | {n} of {cols} columns |
| `edit.addHidden` | Add widget · {n} hidden |
| `add.addOne` | Add {title} |
| `said.picked` | {title} picked up, position {n} of {count}. The arrow keys move it, Space drops it, Escape puts it back. |
| `said.position` | Position {n} of {count} |
| `said.cancelled` | {title} is back in its place |
| `said.moved` | {title} moved to position {n} of {count} |
| `said.width` | {title}: {n} of {cols} columns |
| `said.hidden` | {title} hidden |
| `said.shown` | {title} shown |
| `said.removed` | {title} removed |
| `said.added` | {title} added |
| `said.saved` | Layout saved |
| `said.unchanged` | No changes to save |
| `said.arranged` | Widgets arranged |
| `said.swapped` | {a} and {b} swapped |
| `said.discarded` | Changes discarded |
| `stale.label` | New layout |
| `stale.text` | Your assistant wrote a new layout for this dashboard. The layout you made in this browser stays until you choose. |
| `stale.keep` | Keep mine |
| `stale.new` | Use the new one |
| `stale.used` | The new layout is in use |
| `stale.kept` | Your layout is in use |
| `add.title` | Add a widget |
| `add.type` | Type |
| `add.add` | Add |
| `add.close` | Close |
| `add.hiddenGroup` | Hidden on this board |
| `add.none` | Every widget is on this board. |
| `add.search` | Search widgets |
| `add.noMatch` | No widget matches. |
| `copy.title` | Copy layout |
| `copy.hint` | This layout is saved in this browser only. To keep it in the page, paste this text to your assistant and ask it to save the dashboard layout. |
| `copy.copy` | Copy |
| `copy.copied` | Copied |
| `board.empty` | This board has no widgets. |
| `board.emptyEdit` | This board has no widgets: use “Add widget” to put some on it. |
| `widget.failed` | This widget failed: {message} |
| `chat.failed` | The dashboard could not open. |
| `widget.unknown` | Unknown widget: {id} |
| `empty.window` | No sessions in the selected weeks. |
| `w.coachNotes` | Coach notes |
| `notes.none` | No notes. |
| `notes.disclaimer` | Training suggestions for the data up to {date}. Not medical advice. |
| `w.kpis` | Overview |
| `kpi.totals` | {distance} · {time} · {n} session\|{distance} · {time} · {n} sessions |
| `kpi.distance` | Distance · last 7 days |
| `kpi.time` | Time · last 7 days |
| `kpi.vs4w` | vs 4-week average |
| `delta.good` | better |
| `delta.bad` | worse |
| `delta.points` | {n} pts |
| `kpi.ratio` | Load ratio 7:28 |
| `kpi.band` | Band 0.8-1.3 |
| `kpi.ratioAll` | Uses all activities, also with a type filter |
| `kpi.hrv` | HRV last night |
| `kpi.vsBaseline` | vs 7-day average {v} ms |
| `w.readiness` | Readiness today |
| `ready.easy` | Go easy |
| `ready.push` | Ready to push |
| `ready.normal` | Normal |
| `ready.hrv` | HRV status |
| `ready.sleep` | Sleep score |
| `ready.rhr` | Resting HR |
| `ready.rhrVs` | 7 days before: {avg} bpm |
| `ready.from` | from {day} |
| `ready.ratio` | Load ratio 7:28 |
| `ready.note` | The dashboard's own rule, not Garmin's readiness. It uses the newest data: the week window does not change it. |
| `w.warningSigns` | Warning signs |
| `ws.flag` | {n} days in a row with warning signs |
| `ws.flagMax` | {n} or more days in a row with warning signs |
| `ws.one` | 1 day with signs: watch the next one |
| `ws.none` | No warning signs |
| `ws.rhr` | Resting HR {rhr}, 7-day average {base} |
| `ws.hrv` | HRV last night {hrv}, range low {low} |
| `ws.sleep` | Sleep score {score} |
| `ws.days` | Last 7 days |
| `ws.daySign` | warning signs |
| `ws.dayClear` | no signs |
| `ws.dayNone` | no data |
| `ws.note` | Signs: resting HR 5 bpm or more above its 7-day average, last night's HRV under its range, a sleep score under 60. A day with 2 or more signs is a sign day; 2 sign days in a row are a warning. The dashboard's own rule, not a diagnosis. |
| `w.fitnessAge` | Fitness age |
| `fa.age` | Fitness age |
| `fa.actual` | Actual age |
| `fa.achievable` | Achievable |
| `fa.details` | Details |
| `fa.component` | Component |
| `fa.value` | Now |
| `fa.target` | Garmin target |
| `fa.potential` | Potential age |
| `fa.bodyFat` | Body fat % |
| `fa.bmi` | BMI |
| `fa.rhr` | Resting HR |
| `fa.vigorousDaysAvg` | Vigorous days / week |
| `fa.vigorousMinutesAvg` | Vigorous minutes / week |
| `today.note` | It shows today: the week window does not change it. |
| `w.periodComparison` | Period comparison |
| `pc.vs` | {from} to {to} against {pfrom} to {pto} |
| `pc.partial` | partial: these weeks start before the data |
| `pc.type` | Type |
| `pc.sessions` | Sessions |
| `pc.distance` | Distance |
| `pc.time` | Time |
| `pc.load` | Load |
| `pc.total` | Total |
| `w.records` | Records |
| `rec.best` | Fastest {d} |
| `d.1k` | 1 km |
| `d.mile` | mile |
| `d.5k` | 5 km |
| `d.10k` | 10 km |
| `d.half` | half marathon |
| `d.marathon` | marathon |
| `rec.longest` | Longest session · {sport} |
| `rec.topSet` | Heaviest set |
| `rec.e1rm` | Best est. 1RM · {name} |
| `rec.none` | No records in the selected weeks. |
| `rec.estimate` | 1RM values are estimates (Epley, sets of 1-12 reps). |
| `w.weeklyVolume` | Weekly volume |
| `m.time` | Time |
| `m.distance` | Distance |
| `m.sessions` | Sessions |
| `m.load` | Load |
| `vol.avg` | 4-week average |
| `w.intensityMinutes` | Intensity minutes |
| `im.guide` | Guideline 150 min |
| `im.note` | Moderate + 2 x vigorous minutes of the activities only, not of the whole day. |
| `w.loadSafety` | Load safety |
| `ls.weekLoad` | Load · last 7 days |
| `ls.monotony` | Monotony · 7 days |
| `ls.monotonyFlag` | Above 2.0 |
| `ls.strain` | Strain · 7 days |
| `ls.flagged` | Weeks above +10% |
| `ls.load` | Weekly load |
| `ls.ramp` | Change vs week before (%) |
| `ls.note` | All activities. Red weeks rose more than 10%; a week in progress is not flagged. Monotony and strain (Foster) are estimates. The second chart shows the monotony and strain of each week; a week in progress and a week before the data have none. |
| `ls.weekStrain` | Weekly strain |
| `ls.weekMonotony` | Weekly monotony |
| `ls.monotonyLimit` | Monotony 2.0 |
| `ls.estimated` | Some loads are estimates: the activity has no Garmin load. |
| `w.fitnessFatigue` | Fitness, fatigue and form |
| `ff.fitness` | Fitness · 42 days |
| `ff.fatigue` | Fatigue · 7 days |
| `ff.form` | Form |
| `ff.note` | All activities. Fitness and fatigue are the daily load averaged over about 42 and 7 days. Form is the fitness minus the fatigue of the day before: below 0 you carry fatigue, above 0 you are fresh, as in a taper before a race. |
| `ff.short` | The data starts less than 6 weeks before this window, so fitness reads low in the first weeks. |
| `w.loadVsRecovery` | Load vs recovery |
| `lvr.hrv` | HRV (ms) |
| `lvr.note` | Daily load by type (bars) and nightly HRV (line). |
| `w.calendar` | Consistency |
| `cal.minutes` | {n} min |
| `cal.rest` | Rest day |
| `cal.label` | Training days, by week; the arrow keys move |
| `cal.less` | Less |
| `cal.more` | More |
| `cal.average` | Active days a week |
| `cal.current` | Weeks in a row with {n}+ days |
| `cal.longest` | Longest streak |
| `cal.days` | Days |
| `cal.week` | Week of {date} |
| `zoom.reset` | Reset |
| `zoom.range` | {from} – {to} ({n} week)\|{from} – {to} ({n} weeks) |
| `cal.activeDays` | {n} active day\|{n} active days |
| `m.label` | Measure |
| `skip` | Skip to the board |
| `w.hrv` | HRV |
| `hrv.low` | Range low |
| `hrv.band` | Balanced range |
| `hrv.nightly` | Nightly HRV |
| `hrv.avg` | 7-day average |
| `rec14` | Last 14 days: the week window does not change it. |
| `rec.board` | The recovery widgets show the last 14 days: the week window does not change them. |
| `w.restingHr` | Resting HR |
| `w.stress` | Stress |
| `w.recoveryTrend` | Recovery trend |
| `rt.note` | Weekly averages: this widget follows the week window. |
| `w.sleep` | Sleep |
| `sl.deep` | Deep |
| `sl.light` | Light |
| `sl.rem` | REM |
| `sl.awake` | Awake |
| `sl.score` | Score |
| `w.sleepNeed` | Sleep need |
| `sn.gap` | Short of need · average |
| `sn.actual` | Slept |
| `sn.need` | Need |
| `w.bedtime` | Bedtime |
| `bt.spread` | Bedtime spread |
| `w.bodyBattery` | Body battery |
| `bb.high` | High |
| `bb.low` | Low |
| `w.activities` | Activities |
| `col.date` | Date |
| `col.type` | Type |
| `col.name` | Name |
| `col.distance` | Distance |
| `col.time` | Time |
| `col.pace` | Pace / speed |
| `col.hr` | Avg HR |
| `col.ascent` | Ascent |
| `col.race` | Race |
| `laps.show` | laps |
| `lap.n` | Lap |
| `lap.intensity` | Intensity |
| `act.more` | Show all {n} |
| `act.less` | Show fewer |
| `one.session` | One session so far: trends start at 2 sessions. |
| `w.typeKpis` | Summary |
| `tk.vs4w` | last 7 days vs 4-week average |
| `tk.sessions` | Sessions |
| `tk.time` | Time |
| `tk.avg` | {v} per session |
| `tk.distance` | Distance |
| `tk.speed` | Average speed |
| `tk.pace` | Average pace |
| `tk.ascent` | Ascent |
| `tk.hr` | Average HR |
| `tk.peak` | Peak {v} bpm |
| `tk.load` | Garmin training load |
| `tk.share` | {v}% of all load |
| `w.typeWeekly` | Each week |
| `w.hrZones` | Time in HR zones |
| `zones.approximate` | Approximate: some activities have no zone time, so all their minutes count in the zone of their average HR. |
| `form.cadence` | Cadence |
| `form.stride` | Stride |
| `form.gct` | Ground contact |
| `form.vertOsc` | Vertical oscillation |
| `form.vertRatio` | Vertical ratio |
| `form.power` | Power |
| `form.normPower` | Normalized power |
| `w.bestEfforts` | Best efforts |
| `be.distance` | Distance |
| `be.activity` | Activity |
| `be.trendNote` | The chart shows the pace of the fastest 5 km and 10 km of each week, from any run: a week without a hard run shows a slower pace. |
| `w.races` | Races |
| `races.none` | No races in the selected weeks. |
| `te.aerobic` | Aerobic TE |
| `te.anaerobic` | Anaerobic TE |
| `teLabel.recovery` | Recovery |
| `teLabel.aerobic_base` | Aerobic base |
| `teLabel.tempo` | Tempo |
| `teLabel.lactate_threshold` | Lactate threshold |
| `teLabel.vo2max` | VO2 max |
| `teLabel.anaerobic_capacity` | Anaerobic capacity |
| `teLabel.speed` | Speed |
| `hrvStatus.BALANCED` | Balanced |
| `hrvStatus.UNBALANCED` | Unbalanced |
| `hrvStatus.LOW` | Low |
| `lapType.active` | Active |
| `lapType.warmup` | Warm-up |
| `lapType.cooldown` | Cool-down |
| `lapType.recovery` | Recovery |
| `lapType.rest` | Rest |
| `lapType.interval` | Interval |
| `w.aerobicFitness` | Aerobic fitness |
| `af.runs` | Runs (older paler) |
| `af.pace` | Pace (min{unit}) |
| `af.weekPace` | Weekly pace |
| `af.efficiency` | Efficiency |
| `af.effUnit` | m per heartbeat |
| `af.aerobicRuns` | Aerobic runs |
| `af.aerobicEff` | Aerobic-run efficiency · last week\|Aerobic-run efficiency · last {n} weeks |
| `af.vsFirst` | vs first week\|vs first {n} weeks |
| `af.aerobicNote` | Efficiency (metres per heartbeat) counts only aerobic runs, with an average HR below zone 4: intervals, tempo runs and races raise HR for other reasons. Higher is better. |
| `af.noZones` | Efficiency (metres per heartbeat) counts every run: the data has no HR zones to pick the aerobic runs. Higher is better. |
| `re.rides` | Aerobic rides |
| `re.effUnit` | W per heartbeat |
| `re.aerobicEff` | Aerobic-ride efficiency · last week\|Aerobic-ride efficiency · last {n} weeks |
| `re.note` | Efficiency (normalized power per heartbeat) counts only aerobic rides, with an average HR below zone 4: intervals and races raise HR for other reasons. Higher is better. |
| `re.noZones` | Efficiency (normalized power per heartbeat) counts every ride with power: the data has no HR zones to pick the aerobic rides. Higher is better. |
| `re.noPower` | The trend needs a power meter: no ride has a normalized power and an average HR. |
| `re.noneBelow` | No ride with power has an average HR below zone 4, so no ride is aerobic. |
| `w.intensityShare` | Easy and hard training |
| `w.rideEfficiency` | Ride efficiency |
| `is.easy` | Z1-2 (easy) |
| `is.hard` | Z4-5 (hard) |
| `w.runningForm` | Running form |
| `w.runWalk` | Run Walk Run |
| `rw.none` | No Run Walk Run sessions in the selected weeks. |
| `rw.runPace` | Run pace |
| `rw.pace` | Overall pace |
| `rw.walk` | Walk time |
| `w.trainingEffect` | Training effect |
| `w.racePredictor` | Race predictor |
| `rp.none` | No best effort of 5 km or more in the selected weeks. |
| `rp.note` | Estimate (Riegel) from the {d} in {time} on {date}. |
| `w.longRuns` | Long runs and pace split |
| `lr.share` | Longest run share of weekly distance |
| `lr.ascent` | Weekly ascent |
| `lr.note` | Red weeks: the longest run is more than 35% of the week's distance. The table shows races and runs over 15 km with laps. HR drift is the drop in distance per heartbeat from the first to the second half: under 5% shows a solid aerobic base. |
| `lr.first` | First half |
| `lr.second` | Second half |
| `lr.split` | Split |
| `lr.gap` | Grade-adjusted pace |
| `lr.drift` | HR drift |
| `lr.positive` | positive |
| `lr.negative` | negative |
| `lr.even` | even |
| `w.workoutTrend` | Workout trend |
| `wt.none` | No run name repeats in this period. Give the sessions of a training plan the same name to compare them across weeks. |
| `wt.pick` | Workouts to compare |
| `wt.metric` | Metric |
| `wt.vsFirst` | vs first session |
| `wt.reps` | Reps |
| `wt.fade` | Fade |
| `wt.plan` | Laps on target |
| `wt.note` | Pick up to 3 workouts: runs with the same name. The place that Garmin puts before " - " does not count: "Riverside - Drill Workout" and "Hillview - Drill Workout" are one workout. The Weeks bar at the top sets the weeks to compare. For a structured workout (laps that mark a warm-up, rest or cool-down), pace, HR, cadence, power and running form come from the work laps; else from the whole run. Fade is the pace of the last rep against the first of the same workout step, when the reps have the same distance or time. Laps on target is the share of the laps with a planned target that were inside it; a lap without a target does not count. Its change is in points: 50% to 75% is 25 points. |
| `wt.left` | {name}: {n} session has no work laps and is left out, so reps compare with reps. The sessions with work laps start on {from}. Each update downloads the laps of the last 8 runs of each workout and keeps them.\|{name}: {n} sessions have no work laps and are left out, so reps compare with reps. The sessions with work laps start on {from}. Each update downloads the laps of the last 8 runs of each workout and keeps them. |
| `w.setsPerCategory` | Sets per movement |
| `ex.sets` | Completed sets |
| `ex.setsN` | Sets: {n} |
| `sp.label` | Completed sets of each movement, by week; the arrow keys move |
| `sp.noSetsDone` | No set in the selected weeks has any reps. |
| `w.muscleBalance` | Muscle-group balance |
| `mb.pushPull` | Push : pull sets |
| `mb.avg` | Average sets per week |
| `mb.perWeek` | sets per week |
| `mb.weeks` | Sets each week |
| `mb.weeksLabel` | Sets of each muscle group, by week; the arrow keys move |
| `mb.note` | A set counts 1 for each primary muscle group and 0.5 for each secondary one. Usual range: 10-20 sets per week (yellow below, red above). The week in progress does not count, unless it is the only one. |
| `w.exercises` | Exercises |
| `ex.groups` | Muscle groups |
| `ex.search` | Search exercises |
| `ex.name` | Exercise |
| `ex.sessions` | Sessions |
| `ex.last` | Last |
| `ex.top` | Last top set |
| `ex.best` | Best est. 1RM |
| `ex.change` | Change |
| `ex.stalled` | stalled |
| `ex.down` | down |
| `ex.stalledHint` | No new best in the last sessions (14 days or more) against as many sessions before them |
| `ex.downHint` | The best of the last sessions (14 days or more) is more than 5% under the best of as many sessions before them |
| `ex.changeNote` | Change: the best of the last 3 sessions against the best of the first 3 (under 6 sessions, the last against the first). The tag compares the last sessions (at least 3, over 14 days or more) with as many sessions before them: stalled when they set no new best, down when their best is more than 5% under. 1RM, max reps or longest set, by exercise; a timed exercise gets no tag, as its set time follows the lap button. |
| `ex.trend` | Trend |
| `ex.groupRow` | {n} exercise · {sets} completed sets\|{n} exercises · {sets} completed sets |
| `ex.reps` | {n} rep\|{n} reps |
| `ex.rest` | median rest {v} |
| `ex.weight` | Top set ({unit}) |
| `ex.e1rm` | Est. 1RM ({unit}) |
| `ex.volume` | Volume ({unit}) |
| `ex.maxReps` | Max reps |
| `ex.totalReps` | Total reps |
| `ex.longest` | Longest set (s) |
| `ex.restAfter` | rest {v} |
| `ex.notDone` | not done |
| `ex.noSets` | {n} strength session has no sets (past the 30 newest without a saved .FIT file, or not readable): it is not counted.\|{n} strength sessions have no sets (past the 30 newest without a saved .FIT file, or not readable): they are not counted. |
| `ex.noSetsWeeks` | {n} strength session has no sets (past the 30 newest without a saved .FIT file, or not readable): its week is left out.\|{n} strength sessions have no sets (past the 30 newest without a saved .FIT file, or not readable): their weeks are left out. |
| `w.strengthSessions` | Sessions |
| `ss.count` | {n} exercise\|{n} exercises |
| `w.planAdherence` | Planned exercises hit |
| `plan.sessions` | Planned sessions |
| `plan.hit` | Exercises hit |
| `plan.miss` | Exercises missed |
| `plan.share` | Hit share |
| `plan.missed` | Missed |
| `plan.of` | {misses} of {sessions} |
| `plan.sets` | Too few sets |
| `plan.reps` | Reps under the plan |
| `plan.none` | No planned strength session in this period. |
| `plan.note` | Only the sessions you did: a skipped planned session leaves no file and is not counted. |
| `mg.chest` | Chest |
| `mg.back` | Back |
| `mg.shoulders` | Shoulders |
| `mg.biceps` | Biceps |
| `mg.triceps` | Triceps |
| `mg.forearms` | Forearms |
| `mg.quads` | Quads |
| `mg.hamstrings` | Hamstrings |
| `mg.glutes` | Glutes |
| `mg.calves` | Calves |
| `mg.abs` | Abs |
| `mg.hips` | Hips |
| `mg.other` | Other |
| `w.walkDetails` | Pace and walks |
| `wd.steps` | Steps |
| `wd.battery` | Body battery change |
| `wd.goal` | Step goal |
| `wd.floors` | Floors |
| `w.steps` | Daily steps |
| `w.hikeVertical` | Vertical speed |
| `hv.vam` | Vertical {unit} per hour |
| `hv.note` | Ascent per hour of moving time over the whole activity, flats and descents included: a hillier route gives a higher number at the same fitness. Compare activities on the same route. |
| `w.bikeDetails` | Rides |
| `bd.outdoor` | Outdoor |
| `bd.indoor` | Indoor |
| `bd.rides` | {n} ride\|{n} rides |
| `bd.where` | Where |
| `bd.grit` | Grit |
| `bd.flow` | Flow |
| `bd.trailNote` | Mountain-bike rides: grit is how hard the ride was (higher is harder), flow how smoothly it was ridden (lower is smoother). Compare the flow of rides with a similar grit. |
| `w.swimDetails` | Swims |
| `sw.pace` | Pace |
| `sw.lengths` | Lengths |
| `sw.strokes` | Strokes |
| `sw.perLength` | Strokes/length |
| `sw.perStroke` | Distance/stroke |
| `sw.pool` | Pool |
| `sw.note` | A stroke is a full cycle of the watch arm. Open water has no lengths, and its distance comes from GPS. |
| `w.swimTrend` | Swim technique trend |
| `st.none` | No pool swims with strokes yet. |
| `st.vsBefore` | vs the {n} swims before |
| `st.note` | Pool swims of {pool} only: {n} swims from {from}. Whole-swim values include drills and other strokes. Read pace and strokes together: fewer strokes at a slower pace is not progress. |
| `st.left` | Swims left out: {n} (open water, another pool length, or no strokes). |
| `w.racketDetails` | Sessions and intensity |
| `pd.peak` | Peak HR |
| `pd.z3` | Time in Z3+ |
| `pd.z45` | Z4-5 share |
| `pd.kcal` | kcal per hour |
| `pd.load` | Load / run of same length |
| `pd.note` | The second load is an estimate: the average Garmin load per minute of your runs, times the length of the session. |
| `col.sport` | Sport |
| `sport.tennis` | Tennis |
| `sport.padel` | Padel |
| `sport.pickleball` | Pickleball |
| `sport.racquetball` | Racquetball |
| `sport.squash` | Squash |
| `sport.badminton` | Badminton |
| `sport.tableTennis` | Table tennis |
| `sport.platformTennis` | Platform tennis |
| `w.yearTotals` | Totals of the year |
| `w.yearMonths` | Month by month |
| `w.yearSports` | Sports of the year |
| `w.yearRhythm` | Weekdays and times |
| `w.yearHighlights` | Highlights of the year |
| `w.yearStreaks` | Longest streaks |
| `w.yearRecords` | Records of the year |
| `w.yearRecovery` | HRV and resting HR by month |
| `yr.board` | The recap of {year}: the week window and the activity names do not change it. |
| `yr.fill` | Some days of the year are missing. To add them, ask your assistant for a year review and say yes in the form, then ask it to update this page. An automatic refresh does not add them. |
| `yr.none` | This page has no recap of the year yet. Ask your assistant to update the page. |
| `yr.covered` | The recap has the days from {from} to {to} only. It counts nothing for the other days. |
| `yr.noDays` | The recap has no day of {year} yet. |
| `yr.noSessions` | No sessions in the days of the recap. |
| `yr.activeDays` | Active days |
| `yr.calories` | Calories |
| `yr.estimates` | {n} estimate\|{n} estimates |
| `yr.estimate` | estimate |
| `yr.unlikely` | {n} session is left out: a run slower than 20:00/km or over 12 hours at under 1 km/h, unless Garmin gives a load for its moving time (strength and racket sports count their total time).\|{n} sessions are left out: runs slower than 20:00/km or over 12 hours at under 1 km/h, unless Garmin gives a load for their moving time (strength and racket sports count their total time). |
| `yr.month` | Month |
| `yr.numbers` | Show the numbers |
| `yr.partDays` | {n} day of data\|{n} days of data |
| `yr.topSport` | Top sport: {sport} |
| `yr.weekday` | Weekday |
| `yr.timeOfDay` | Time of day |
| `yr.night` | Night |
| `yr.morning` | Morning |
| `yr.afternoon` | Afternoon |
| `yr.evening` | Evening |
| `yr.bigMonth` | Biggest month |
| `yr.bigWeek` | Biggest week |
| `yr.block` | Best 4 weeks |
| `yr.consistent` | Most consistent month |
| `yr.daysOf` | {n} of {days} days active ({pct}%) |
| `yr.longest` | Longest session |
| `yr.biggest` | Highest load |
| `yr.byLoad` | The biggest month, the biggest week and the best 4 weeks compare the load. |
| `yr.byTime` | The biggest month, the biggest week and the best 4 weeks compare the time: no session has a load. |
| `yr.sessions` | {n} session\|{n} sessions |
| `yr.dayStreak` | Days in a row |
| `yr.weekStreak` | Weeks in a row |
| `yr.days` | {n} day\|{n} days |
| `yr.weeks` | {n} week\|{n} weeks |
| `yr.streakNote` | A day or a week counts when it has a session. |
| `yr.before` | Before |
| `yr.recordsNote` | Each row is faster than all the runs before it in the days of the recap. The first row of a distance has no time before it. |
| `yr.noRecords` | No best effort of a run in the days of the recap. |
| `yr.noRecovery` | The recap has no HRV and no resting HR. |
| `yr.nights` | Nights |
| `yr.dayCount` | Days |
| `yr.meanNote` | A mean needs 7 values in its month. |
| `due.label` | Refresh missed |
| `due.text` | The automatic refresh has not updated this page since {date}. The computer was perhaps off, or the refresh failed: ask your assistant to check the automatic refresh. |
| `odd.label` | Sessions left out |
| `odd.text` | These sessions are too long for their distance, so the charts and totals leave them out. A Garmin load keeps a session only when its time is a moving time: a strength or racket session counts its total time. The watch probably kept recording: correct or delete them in Garmin Connect. |
| `news.label` | New in this version |
| `news.text` | This page now uses version {version} of garmin-personal-mcp. |
| `news.textNoVersion` | This page now uses a new version of garmin-personal-mcp. |
| `news.widgets` | New widgets on your boards: |
| `news.link` | Read the release notes |
| `news.close` | Close the note about the new version |
| `news.closed` | Note closed |
<!-- keys:end -->
