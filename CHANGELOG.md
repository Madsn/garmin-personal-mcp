# Changelog

All notable changes to this project will be documented in this file.

This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The changelog is generated and managed by [sley](https://github.com/indaco/sley).

## v0.16.0 - 2026-12-01

### Highlights

This release lets you study your weeks more closely and makes your dashboard numbers and updates more reliable.

- **Zoom your weekly charts.** Drag the mouse across a weekly chart to show only those weeks, then double-click or press Esc to show all weeks.
- **Read your weeks in grids.** The Consistency calendar shows your active days and streaks, and sets per movement show as a week grid with totals.
- **Get correct totals.** The page, the year recap and the assistant's answers exclude impossible sessions, such as a run where you forgot to stop the watch.
- **Get fewer failed updates.** `schedule` refuses a file that is not a dashboard page, and on Windows a page update waits while another program holds the file.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **dashboard:** zoom the weekly charts by a mouse drag ([57fda6b](https://github.com/indaco/garmin-personal-mcp/commit/57fda6b)) ([#308](https://github.com/indaco/garmin-personal-mcp/pull/308))
- **dashboard:** sum up the Consistency calendar ([55f07a3](https://github.com/indaco/garmin-personal-mcp/commit/55f07a3)) ([#304](https://github.com/indaco/garmin-personal-mcp/pull/304))
- **dashboard:** show sets per movement as a week grid, fit the calendar ([efeaa42](https://github.com/indaco/garmin-personal-mcp/commit/efeaa42)) ([#302](https://github.com/indaco/garmin-personal-mcp/pull/302))

### 🩹 Fixes

- **tools:** retry a rename on Windows while another process holds the file ([b30d23c](https://github.com/indaco/garmin-personal-mcp/commit/b30d23c)) ([#320](https://github.com/indaco/garmin-personal-mcp/pull/320))
- **schedule:** see the owner of an older Windows job, and refuse a page that is not a dashboard ([450d736](https://github.com/indaco/garmin-personal-mcp/commit/450d736)) ([#318](https://github.com/indaco/garmin-personal-mcp/pull/318))
- **scripts:** escape quotes in site attributes, escape the release regex, and keep the env out of an e2e timeout message ([81f18f0](https://github.com/indaco/garmin-personal-mcp/commit/81f18f0)) ([#317](https://github.com/indaco/garmin-personal-mcp/pull/317))
- **dashboard:** end the Consistency streaks at the window's last week, and one rule for repeated run workouts ([fb0fbde](https://github.com/indaco/garmin-personal-mcp/commit/fb0fbde)) ([#316](https://github.com/indaco/garmin-personal-mcp/pull/316))
- **prompts:** say that the dashboard totals leave out the sessions that no one did ([ceeee71](https://github.com/indaco/garmin-personal-mcp/commit/ceeee71)) ([#315](https://github.com/indaco/garmin-personal-mcp/pull/315))
- **dashboard:** chart zoom drag, zoom line and hover box zeros ([249fbec](https://github.com/indaco/garmin-personal-mcp/commit/249fbec)) ([#314](https://github.com/indaco/garmin-personal-mcp/pull/314))
- **dashboard:** leave out the sessions that no one did, the same way everywhere ([4b80766](https://github.com/indaco/garmin-personal-mcp/commit/4b80766)) ([#311](https://github.com/indaco/garmin-personal-mcp/pull/311))
- **dashboard:** keep the zoom live region on the page before the first zoom ([c4c4f1b](https://github.com/indaco/garmin-personal-mcp/commit/c4c4f1b)) ([#310](https://github.com/indaco/garmin-personal-mcp/pull/310))
- **dashboard:** give each theme its own chart colours ([88f062b](https://github.com/indaco/garmin-personal-mcp/commit/88f062b)) ([#307](https://github.com/indaco/garmin-personal-mcp/pull/307))
- **dashboard:** leave out sessions no one did, on the page and in the year recap ([4d5b6bc](https://github.com/indaco/garmin-personal-mcp/commit/4d5b6bc)) ([#303](https://github.com/indaco/garmin-personal-mcp/pull/303))

### 🏡 Chores

- drop a dead page text and needless exports, cap the token lifetime, and say what the demo waits for ([4a61358](https://github.com/indaco/garmin-personal-mcp/commit/4a61358)) ([#319](https://github.com/indaco/garmin-personal-mcp/pull/319))
- bump cross-spawn from 7.0.6 to 7.1.2 ([8296fa0](https://github.com/indaco/garmin-personal-mcp/commit/8296fa0)) ([#313](https://github.com/indaco/garmin-personal-mcp/pull/313))
- bump the dev-dependencies group with 3 updates ([1e56f3e](https://github.com/indaco/garmin-personal-mcp/commit/1e56f3e)) ([#312](https://github.com/indaco/garmin-personal-mcp/pull/312))
- **dashboard:** give Consistency two columns of the overview row ([90bfb19](https://github.com/indaco/garmin-personal-mcp/commit/90bfb19)) ([#306](https://github.com/indaco/garmin-personal-mcp/pull/306))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)
- [@dependabot[bot]](https://github.com/dependabot[bot])

## v0.15.1 - 2026-11-30

### Highlights

This release corrects numbers on your dashboard and makes your page settings, data paths and scheduled updates work as you expect.

- **See correct numbers.** The dashboard now shows correct load safety, monotony, records, muscle balance and year recovery values, and gets the latest recovery data.
- **Keep your page settings in reviews.** `week-review`, `race-readiness` and `swim-readiness` now leave out the sports and recovery data that your page excludes.
- **Start a path with `~`.** `GARMIN_DATA_DIR` and `GARMIN_API_KEY_FILE` can start with `~`, and each client and the scheduled job use the same folder.
- **Trust your scheduled updates.** `schedule` no longer replaces the job of another data folder or installs a job that cannot start.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

If you use a scheduled update, run `schedule` again once after you update. On Windows, this moves the job's script to your profile folder. On macOS and Linux, the job then makes its log folder before it runs.

If your client configuration has a data folder path that starts with `~`, such as `"GARMIN_DATA_DIR": "~/garmin-data"`, an earlier release made a folder named `~` in the working directory of the client. This release uses your home folder. Your data stays in the old `~` folder: move it to the new folder.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🩹 Fixes

- **schedule:** keep the Windows script in the profile folder, one data folder per job, make the log folder and refuse a missing program ([7d436bb](https://github.com/indaco/garmin-personal-mcp/commit/7d436bb)) ([#299](https://github.com/indaco/garmin-personal-mcp/pull/299))
- **site:** still image with reduced motion, header width and demo page head ([9d9e8d1](https://github.com/indaco/garmin-personal-mcp/commit/9d9e8d1)) ([#298](https://github.com/indaco/garmin-personal-mcp/pull/298))
- **dashboard:** follow the sports and exclude settings of the page in prompts and activity data ([833c623](https://github.com/indaco/garmin-personal-mcp/commit/833c623)) ([#297](https://github.com/indaco/garmin-personal-mcp/pull/297))
- **dashboard:** refetch recovery days before the window and raise a low year fill estimate ([7797672](https://github.com/indaco/garmin-personal-mcp/commit/7797672)) ([#296](https://github.com/indaco/garmin-personal-mcp/pull/296))
- **config:** expand ~ and make the data folder and key file paths absolute ([473130d](https://github.com/indaco/garmin-personal-mcp/commit/473130d)) ([#295](https://github.com/indaco/garmin-personal-mcp/pull/295))
- **dashboard:** correct load safety, monotony, records, muscle balance and year recovery numbers ([917f5f8](https://github.com/indaco/garmin-personal-mcp/commit/917f5f8)) ([#294](https://github.com/indaco/garmin-personal-mcp/pull/294))

### 📖 Documentation

- move the prompt reference from the README to the guide ([a86bc38](https://github.com/indaco/garmin-personal-mcp/commit/a86bc38)) ([#290](https://github.com/indaco/garmin-personal-mcp/pull/290))

### ⚡ Performance

- **dashboard:** find the week of an activity with one date step ([6756f03](https://github.com/indaco/garmin-personal-mcp/commit/6756f03)) ([#293](https://github.com/indaco/garmin-personal-mcp/pull/293))

### ✅ Tests

- **schedule:** run the Windows job in CI through cmd.exe and Task Scheduler ([7ceb434](https://github.com/indaco/garmin-personal-mcp/commit/7ceb434)) ([#292](https://github.com/indaco/garmin-personal-mcp/pull/292))

### 🏡 Chores

- correct orphan comments, stale lists and test names ([fd4f745](https://github.com/indaco/garmin-personal-mcp/commit/fd4f745)) ([#300](https://github.com/indaco/garmin-personal-mcp/pull/300))
- bump oxfmt from 0.78.0 to 0.79.0 in the dev-dependencies group ([f3c4fcf](https://github.com/indaco/garmin-personal-mcp/commit/f3c4fcf)) ([#289](https://github.com/indaco/garmin-personal-mcp/pull/289))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)
- [@dependabot[bot]](https://github.com/dependabot[bot])

## v0.15.0 - 2026-11-24

### Highlights

The end of the year is near, and this release adds your year in review, training block reviews, recovery warning signs and update checks.

- **See your year in review.** The new `year-review` prompt and an optional Year tab show your totals, records, streaks, best 4 weeks and monthly trends.
- **Review a training block.** The new `block-review` prompt compares the load, monotony, intensity and aerobic efficiency of your last 4 to 12 whole weeks.
- **See warning signs early.** The Recovery board, `train-today` and `week-review` show the days when your resting HR, HRV and sleep give two or more signs.
- **Trust your automatic updates.** `info` shows the last run and the last sync, and `doctor` tells you what to do after a late or failed run.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **cli:** show in info and doctor if the automatic update works ([f37e652](https://github.com/indaco/garmin-personal-mcp/commit/f37e652)) ([#287](https://github.com/indaco/garmin-personal-mcp/pull/287))
- **dashboard:** show the Year tab as charts ([02f2117](https://github.com/indaco/garmin-personal-mcp/commit/02f2117)) ([#286](https://github.com/indaco/garmin-personal-mcp/pull/286))
- **site:** show the Year tab and the Recovery trend in the demo ([acffead](https://github.com/indaco/garmin-personal-mcp/commit/acffead)) ([#285](https://github.com/indaco/garmin-personal-mcp/pull/285))
- **dashboard:** a Year tab with the recap of the calendar year ([091662a](https://github.com/indaco/garmin-personal-mcp/commit/091662a)) ([#282](https://github.com/indaco/garmin-personal-mcp/pull/282))
- **dashboard:** add the recap of the year to a page that asks for it ([ad07723](https://github.com/indaco/garmin-personal-mcp/commit/ad07723)) ([#281](https://github.com/indaco/garmin-personal-mcp/pull/281))
- **prompts:** review the calendar year in the chat ([b83afb8](https://github.com/indaco/garmin-personal-mcp/commit/b83afb8)) ([#280](https://github.com/indaco/garmin-personal-mcp/pull/280))
- review a calendar year from the cache, and fill it after a yes ([f9a9cf3](https://github.com/indaco/garmin-personal-mcp/commit/f9a9cf3)) ([#278](https://github.com/indaco/garmin-personal-mcp/pull/278))
- **analytics:** compute the recap of a calendar year ([48c50e5](https://github.com/indaco/garmin-personal-mcp/commit/48c50e5)) ([#277](https://github.com/indaco/garmin-personal-mcp/pull/277))
- **dashboard:** weekly monotony and strain in Load safety, and a Ride efficiency widget ([5a155a5](https://github.com/indaco/garmin-personal-mcp/commit/5a155a5)) ([#276](https://github.com/indaco/garmin-personal-mcp/pull/276))
- **prompts:** review the last weeks as one training block ([84a16c5](https://github.com/indaco/garmin-personal-mcp/commit/84a16c5)) ([#275](https://github.com/indaco/garmin-personal-mcp/pull/275))
- **digest:** give the easy/hard share and the aerobic efficiency of rides ([f5f3499](https://github.com/indaco/garmin-personal-mcp/commit/f5f3499)) ([#273](https://github.com/indaco/garmin-personal-mcp/pull/273))
- **digest:** give each week's monotony and strain ([dee36bc](https://github.com/indaco/garmin-personal-mcp/commit/dee36bc)) ([#272](https://github.com/indaco/garmin-personal-mcp/pull/272))
- **dashboard:** a Warning signs widget on the Recovery board ([13908e4](https://github.com/indaco/garmin-personal-mcp/commit/13908e4)) ([#270](https://github.com/indaco/garmin-personal-mcp/pull/270))
- **prompts:** show the days in a row with warning signs in train-today and week-review ([015fa87](https://github.com/indaco/garmin-personal-mcp/commit/015fa87)) ([#269](https://github.com/indaco/garmin-personal-mcp/pull/269))
- **digest:** name the days in a row with warning signs ([f860eb8](https://github.com/indaco/garmin-personal-mcp/commit/f860eb8)) ([#268](https://github.com/indaco/garmin-personal-mcp/pull/268))
- suggest prompt arguments and ask before changes that have no undo ([d6942d0](https://github.com/indaco/garmin-personal-mcp/commit/d6942d0)) ([#267](https://github.com/indaco/garmin-personal-mcp/pull/267))

### 🩹 Fixes

- **dashboard:** keep unknown excluded names and settle the prompt replies ([6fe2854](https://github.com/indaco/garmin-personal-mcp/commit/6fe2854)) ([#284](https://github.com/indaco/garmin-personal-mcp/pull/284))
- **year-review:** fetch only what the form showed ([8741b7d](https://github.com/indaco/garmin-personal-mcp/commit/8741b7d)) ([#283](https://github.com/indaco/garmin-personal-mcp/pull/283))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.14.0 - 2026-11-17

### Highlights

This release adds a new period choice for your dashboard page and clearer labels on the page.

- **Start your page on a day.** Choose a day, for example the first day of a plan, and each update adds the new week, up to 52 weeks.
- **See the year in your dates.** The week menus, a custom range and the period comparison show the year, and the window buttons say "Last 4 weeks".

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **dashboard:** a page can start on a day and grow each week ([ec97b36](https://github.com/indaco/garmin-personal-mcp/commit/ec97b36)) ([#263](https://github.com/indaco/garmin-personal-mcp/pull/263))

### 🩹 Fixes

- **page:** name the unit of window buttons and show years in dates ([1342d6d](https://github.com/indaco/garmin-personal-mcp/commit/1342d6d)) ([#262](https://github.com/indaco/garmin-personal-mcp/pull/262))

### ✅ Tests

- close the page test contexts, split the dashboard tests, wait for the first Windows logon ([f22216a](https://github.com/indaco/garmin-personal-mcp/commit/f22216a)) ([#264](https://github.com/indaco/garmin-personal-mcp/pull/264))

### 🏡 Chores

- **deps:** update oxlint, playwright-core, tsdown and oxfmt ([56a52ce](https://github.com/indaco/garmin-personal-mcp/commit/56a52ce)) ([#265](https://github.com/indaco/garmin-personal-mcp/pull/265))

### 🎉 New Contributors

- [@robbiece](https://github.com/robbiece) made their first contribution in [#262](https://github.com/indaco/garmin-personal-mcp/pull/262)

### ❤️ Contributors

- [@indaco](https://github.com/indaco)
- [@robbiece](https://github.com/robbiece)

## v0.13.0 - 2026-11-11

### Highlights

This release adds a coach review of your rides, gives more data for your race preparation, and keeps your data files private.

- **Get a coach's view of your rides.** The new `ride-review` prompt shows speed, climbing, power, trail grit and flow, and earlier rides of the same name.
- **Check your race training block.** `race-readiness` shows the easy and hard share of each week, and names each week with a long run over 35% of its km.
- **Get more complete reviews.** A review by activity name now also finds older activities, and `strength-review` marks the rest-pause sets of your plan.
- **Keep your data private.** On macOS and Linux, only you can read new data files, and your coach can still open a new coach page in a shared folder.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **digest:** give each week's run intensity and long-run share, and race-readiness quotes them ([9d7332a](https://github.com/indaco/garmin-personal-mcp/commit/9d7332a)) ([#256](https://github.com/indaco/garmin-personal-mcp/pull/256))
- **prompts:** add ride-review, a coach review of one ride ([2ed90ea](https://github.com/indaco/garmin-personal-mcp/commit/2ed90ea)) ([#251](https://github.com/indaco/garmin-personal-mcp/pull/251))

### 🩹 Fixes

- **files:** the server creates its data files private, 0600 in 0700 folders ([9eb6511](https://github.com/indaco/garmin-personal-mcp/commit/9eb6511)) ([#255](https://github.com/indaco/garmin-personal-mcp/pull/255))
- **tools:** showDashboard is not read-only, and network errors name their cause ([8cead05](https://github.com/indaco/garmin-personal-mcp/commit/8cead05)) ([#254](https://github.com/indaco/garmin-personal-mcp/pull/254))
- **prompts:** a review by name finds older activities, and strength plans mark rest-pause rows ([7b67193](https://github.com/indaco/garmin-personal-mcp/commit/7b67193)) ([#253](https://github.com/indaco/garmin-personal-mcp/pull/253))
- **prompts:** ride-review gaps, and listActivities gives a ride's km/h, ascent per hour and zone shares ([51f1ade](https://github.com/indaco/garmin-personal-mcp/commit/51f1ade)) ([#252](https://github.com/indaco/garmin-personal-mcp/pull/252))

### 🏡 Chores

- bump oxfmt from 0.75.0 to 0.76.0 in the dev-dependencies group ([f250ffe](https://github.com/indaco/garmin-personal-mcp/commit/f250ffe)) ([#258](https://github.com/indaco/garmin-personal-mcp/pull/258))

### 🎉 New Contributors

- [@dependabot[bot]](https://github.com/dependabot[bot]) made their first contribution in [#258](https://github.com/indaco/garmin-personal-mcp/pull/258)

### ❤️ Contributors

- [@dependabot[bot]](https://github.com/dependabot[bot])
- [@indaco](https://github.com/indaco)

## v0.12.0 - 2026-11-09

### Highlights

This release compares your workouts with your plan, adds coach analytics for swimming, and makes your dashboard tidier and more reliable.

- **Follow your plan.** Run and strength reviews, `week-review` and a new Strength board widget show which planned exercises and laps you hit or missed.
- **Get a coach's view of your swims.** The Swim board shows a technique trend, and the new `swim-review` and `swim-readiness` prompts review a swim and check event readiness.
- **Get tidier boards.** Rows have one height, every sport tab has a Records tile, and Auto-arrange in edit mode fills the rows in your widget order.
- **Trust your numbers.** A lift's status now compares recent sessions with the sessions before them, and your assistant gives the same numbers as your page.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **tools:** say what each tool returns and when to use it, and mark the read-only tools ([49f20b5](https://github.com/indaco/garmin-personal-mcp/commit/49f20b5)) ([#249](https://github.com/indaco/garmin-personal-mcp/pull/249))
- **page:** keep the user's widget order in Auto-arrange ([d3c958c](https://github.com/indaco/garmin-personal-mcp/commit/d3c958c)) ([#241](https://github.com/indaco/garmin-personal-mcp/pull/241))
- **page:** show the laps on the planned target in the workout trend ([b4faa4d](https://github.com/indaco/garmin-personal-mcp/commit/b4faa4d)) ([#238](https://github.com/indaco/garmin-personal-mcp/pull/238))
- **digest:** add the run plan verdicts to the dashboard data, the digest and week-review ([d03319a](https://github.com/indaco/garmin-personal-mcp/commit/d03319a)) ([#237](https://github.com/indaco/garmin-personal-mcp/pull/237))
- **page:** add the plan adherence widget to the Strength board ([b7020a4](https://github.com/indaco/garmin-personal-mcp/commit/b7020a4)) ([#236](https://github.com/indaco/garmin-personal-mcp/pull/236))
- **digest:** add the strength plan verdicts to the dashboard data, the digest and week-review ([9b4b637](https://github.com/indaco/garmin-personal-mcp/commit/9b4b637)) ([#235](https://github.com/indaco/garmin-personal-mcp/pull/235))
- **tools:** add the planned-against-done verdict of a run to getActivityLaps ([02982bf](https://github.com/indaco/garmin-personal-mcp/commit/02982bf)) ([#233](https://github.com/indaco/garmin-personal-mcp/pull/233))
- **tools:** add the planned-against-done verdict of a strength session to getActivitySets ([922c399](https://github.com/indaco/garmin-personal-mcp/commit/922c399)) ([#232](https://github.com/indaco/garmin-personal-mcp/pull/232))
- **digest:** add the record progression of the runs to the digest and week-review ([b5854f0](https://github.com/indaco/garmin-personal-mcp/commit/b5854f0)) ([#230](https://github.com/indaco/garmin-personal-mcp/pull/230))
- **digest:** add the page's aerobic efficiency and load safety numbers to the digest ([065055b](https://github.com/indaco/garmin-personal-mcp/commit/065055b)) ([#229](https://github.com/indaco/garmin-personal-mcp/pull/229))
- **dashboard:** align the rows, use one widget order and add Auto-arrange ([b36c896](https://github.com/indaco/garmin-personal-mcp/commit/b36c896)) ([#225](https://github.com/indaco/garmin-personal-mcp/pull/225))
- **dashboard:** add coach analytics for swimming ([9b7a3a4](https://github.com/indaco/garmin-personal-mcp/commit/9b7a3a4)) ([#220](https://github.com/indaco/garmin-personal-mcp/pull/220))

### 🩹 Fixes

- **page:** one rule for the records, the previous period and the long run, with the widget math in analytics ([d910d06](https://github.com/indaco/garmin-personal-mcp/commit/d910d06)) ([#247](https://github.com/indaco/garmin-personal-mcp/pull/247))
- **prompts:** bound the activity search and show a swim plan without verdicts ([4f8f59f](https://github.com/indaco/garmin-personal-mcp/commit/4f8f59f)) ([#246](https://github.com/indaco/garmin-personal-mcp/pull/246))
- **run:** judge a planned lap only from 15 m and 8 s, and drop a pace target of 0 ([4e5c8b5](https://github.com/indaco/garmin-personal-mcp/commit/4e5c8b5)) ([#245](https://github.com/indaco/garmin-personal-mcp/pull/245))
- **strength:** judge planned sessions fairly and give each exercise its planned rest ([3169f60](https://github.com/indaco/garmin-personal-mcp/commit/3169f60)) ([#244](https://github.com/indaco/garmin-personal-mcp/pull/244))
- **page:** keep a Swap only when the drawn rows are more even ([ff9fa05](https://github.com/indaco/garmin-personal-mcp/commit/ff9fa05)) ([#242](https://github.com/indaco/garmin-personal-mcp/pull/242))
- **site:** give the pages descriptive titles and own descriptions ([9ddcac7](https://github.com/indaco/garmin-personal-mcp/commit/9ddcac7)) ([#239](https://github.com/indaco/garmin-personal-mcp/pull/239))
- **dashboard:** make every sport tab work the same way ([1f1beac](https://github.com/indaco/garmin-personal-mcp/commit/1f1beac)) ([#222](https://github.com/indaco/garmin-personal-mcp/pull/222))
- **dashboard:** compare a lift's recent sessions with as many before them ([eb8889a](https://github.com/indaco/garmin-personal-mcp/commit/eb8889a)) ([#221](https://github.com/indaco/garmin-personal-mcp/pull/221))

### 💅 Refactors

- move the shared calculations to src/analytics ([a87729e](https://github.com/indaco/garmin-personal-mcp/commit/a87729e)) ([#228](https://github.com/indaco/garmin-personal-mcp/pull/228))

### 📖 Documentation

- list the ways to update the dashboard ([c04a76c](https://github.com/indaco/garmin-personal-mcp/commit/c04a76c)) ([#240](https://github.com/indaco/garmin-personal-mcp/pull/240))

### 🏡 Chores

- raise the branch floor, gate coverage locally and test the analytics purity ([d5a6ebe](https://github.com/indaco/garmin-personal-mcp/commit/d5a6ebe)) ([#243](https://github.com/indaco/garmin-personal-mcp/pull/243))
- bump deps to latest versions ([d9396ac](https://github.com/indaco/garmin-personal-mcp/commit/d9396ac)) ([#226](https://github.com/indaco/garmin-personal-mcp/pull/226))
- **site:** keep the coach prompts at the bottom of the ask section ([cb174c4](https://github.com/indaco/garmin-personal-mcp/commit/cb174c4)) ([#224](https://github.com/indaco/garmin-personal-mcp/pull/224))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.11.0 - 2026-11-05

### Highlights

This release adds new ways to follow your training and recovery, and it makes the data on your page more reliable.

- **Review your last week.** The new `week-review` prompt compares your last whole week with up to 4 weeks before it and gives a short coach note.
- **See more of your recovery.** The Recovery board now shows stress, and a new `recoveryHistory` setting adds weekly sleep and resting HR trends for the whole period.
- **Compare equal periods.** Period comparison now uses the same number of days in the two periods, so some numbers on your page change after the update.
- **Trust your updates.** Sessions that your watch syncs up to 14 days late now arrive, and the schedule status says when an update has gaps.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **dashboard:** add a Recovery trend widget ([f4a3ffe](https://github.com/indaco/garmin-personal-mcp/commit/f4a3ffe)) ([#204](https://github.com/indaco/garmin-personal-mcp/pull/204))
- **dashboard:** keep the recovery rows of the period, as an option ([6c9981d](https://github.com/indaco/garmin-personal-mcp/commit/6c9981d)) ([#203](https://github.com/indaco/garmin-personal-mcp/pull/203))
- **dashboard:** add a stress widget to the Recovery board ([be3bad6](https://github.com/indaco/garmin-personal-mcp/commit/be3bad6)) ([#200](https://github.com/indaco/garmin-personal-mcp/pull/200))
- **prompts:** add week-review ([0519e4e](https://github.com/indaco/garmin-personal-mcp/commit/0519e4e)) ([#199](https://github.com/indaco/garmin-personal-mcp/pull/199))

### 🩹 Fixes

- **dashboard:** make chart tables and Garmin words read as the page does ([6f01854](https://github.com/indaco/garmin-personal-mcp/commit/6f01854)) ([#217](https://github.com/indaco/garmin-personal-mcp/pull/217))
- **dashboard:** correct freeform and readiness dates and four small numbers ([e3e5f46](https://github.com/indaco/garmin-personal-mcp/commit/e3e5f46)) ([#214](https://github.com/indaco/garmin-personal-mcp/pull/214))
- **dashboard:** keep the calendar tooltip and keyboard focus in view ([e5d1157](https://github.com/indaco/garmin-personal-mcp/commit/e5d1157)) ([#213](https://github.com/indaco/garmin-personal-mcp/pull/213))
- **dashboard:** make Period comparison compare equal periods ([7b0aae1](https://github.com/indaco/garmin-personal-mcp/commit/7b0aae1)) ([#211](https://github.com/indaco/garmin-personal-mcp/pull/211))
- **dashboard:** do not list built-in texts as missing ([6ff90c5](https://github.com/indaco/garmin-personal-mcp/commit/6ff90c5)) ([#210](https://github.com/indaco/garmin-personal-mcp/pull/210))
- **schedule:** say when an update has gaps, and do not reuse its data ([6c99716](https://github.com/indaco/garmin-personal-mcp/commit/6c99716)) ([#209](https://github.com/indaco/garmin-personal-mcp/pull/209))
- **dashboard:** keep good values and stop after a rate limit ([16705ed](https://github.com/indaco/garmin-personal-mcp/commit/16705ed)) ([#208](https://github.com/indaco/garmin-personal-mcp/pull/208))
- **dashboard:** refetch the last 14 days so late data arrives ([b5350c2](https://github.com/indaco/garmin-personal-mcp/commit/b5350c2)) ([#207](https://github.com/indaco/garmin-personal-mcp/pull/207))
- **site:** open the demo from the header in a new tab ([3c42188](https://github.com/indaco/garmin-personal-mcp/commit/3c42188)) ([#201](https://github.com/indaco/garmin-personal-mcp/pull/201))
- **dashboard:** small page fixes and clear errors for damaged blocks ([f367ec1](https://github.com/indaco/garmin-personal-mcp/commit/f367ec1)) ([#197](https://github.com/indaco/garmin-personal-mcp/pull/197))
- **cli:** keep the key out of errors and test the key of the job ([eddcf01](https://github.com/indaco/garmin-personal-mcp/commit/eddcf01)) ([#196](https://github.com/indaco/garmin-personal-mcp/pull/196))
- **prompts:** pin Chart.js in freeform pages and correct the docs ([0229eea](https://github.com/indaco/garmin-personal-mcp/commit/0229eea)) ([#194](https://github.com/indaco/garmin-personal-mcp/pull/194))
- keep settings, widgets and file modes through page writes ([39159eb](https://github.com/indaco/garmin-personal-mcp/commit/39159eb)) ([#193](https://github.com/indaco/garmin-personal-mcp/pull/193))
- **dashboard:** correct the weeks before and start on a Monday ([90b55c2](https://github.com/indaco/garmin-personal-mcp/commit/90b55c2)) ([#192](https://github.com/indaco/garmin-personal-mcp/pull/192))

### 📖 Documentation

- **guide:** correct the request counts and complete the lists ([98c4f43](https://github.com/indaco/garmin-personal-mcp/commit/98c4f43)) ([#216](https://github.com/indaco/garmin-personal-mcp/pull/216))
- replace "nothing to install" in the pitch ([1b05967](https://github.com/indaco/garmin-personal-mcp/commit/1b05967)) ([#205](https://github.com/indaco/garmin-personal-mcp/pull/205))

### ⚡ Performance

- **dashboard:** fetch recovery rows with Garmin's range endpoints ([984d9b0](https://github.com/indaco/garmin-personal-mcp/commit/984d9b0)) ([#202](https://github.com/indaco/garmin-personal-mcp/pull/202))

### 🏡 Chores

- **test:** fail on no tests, and write the tool lists with pnpm guide ([5ca4bfc](https://github.com/indaco/garmin-personal-mcp/commit/5ca4bfc)) ([#215](https://github.com/indaco/garmin-personal-mcp/pull/215))

### 🤖 CI

- **release:** run the macOS and Windows checks before a publish ([e0783bc](https://github.com/indaco/garmin-personal-mcp/commit/e0783bc)) ([#195](https://github.com/indaco/garmin-personal-mcp/pull/195))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.10.1 - 2026-11-04

### Highlights

This release makes new versions easier to follow and corrects two setup problems.

- **Read what is new without GitHub.** The note on your updated dashboard now opens the [What's new](https://garmin-personal-mcp.indaco.dev/whats-new.html) page, which also tells how to update.
- **Keep your key in a file in Claude Desktop.** The guide now gives correct steps, so your configuration file stays valid.
- **See why a schedule fails.** On Linux, when `crontab` refuses a long crontab, the setup of a scheduled refresh now shows the error and does not crash.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🩹 Fixes

- **schedule:** do not crash when a command exits before it reads its input ([6aeb3f1](https://github.com/indaco/garmin-personal-mcp/commit/6aeb3f1)) ([#190](https://github.com/indaco/garmin-personal-mcp/pull/190))

### 📖 Documentation

- **site:** add a What's new page ([05012bb](https://github.com/indaco/garmin-personal-mcp/commit/05012bb)) ([#189](https://github.com/indaco/garmin-personal-mcp/pull/189))
- tell users what each release gives them and how to upgrade ([ce22e47](https://github.com/indaco/garmin-personal-mcp/commit/ce22e47)) ([#188](https://github.com/indaco/garmin-personal-mcp/pull/188))
- **guide:** fix the key file steps in the Claude Desktop setup ([a74825b](https://github.com/indaco/garmin-personal-mcp/commit/a74825b)) ([#187](https://github.com/indaco/garmin-personal-mcp/pull/187))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.10.0 - 2026-11-03

### Highlights

This release lets you save your API key, test your setup and get help for each command in the terminal, on macOS, Linux and Windows.

- **Save your API key with one command.** `setup` tests the key with Garmin and saves it in a file that only you can read.
- **Find and correct problems.** `doctor` tests your setup and tells how to correct a failure. `doctor` and `info` do not show your API key or your user name, so you can share their output.
- **Get help.** Add `--help` to a command to see how to use it. A wrong command or flag now shows an error and the help, and the server does not start.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **cli:** add the setup command ([cf486c1](https://github.com/indaco/garmin-personal-mcp/commit/cf486c1)) ([#184](https://github.com/indaco/garmin-personal-mcp/pull/184))
- **cli:** add the doctor command ([0e40290](https://github.com/indaco/garmin-personal-mcp/commit/0e40290)) ([#183](https://github.com/indaco/garmin-personal-mcp/pull/183))
- **cli:** add a help for each command ([b105065](https://github.com/indaco/garmin-personal-mcp/commit/b105065)) ([#180](https://github.com/indaco/garmin-personal-mcp/pull/180))

### 🩹 Fixes

- **cli:** show the home folder as ~ in info ([83905a0](https://github.com/indaco/garmin-personal-mcp/commit/83905a0)) ([#182](https://github.com/indaco/garmin-personal-mcp/pull/182))
- **cli:** print the help for an unknown command or flag ([25ea6e5](https://github.com/indaco/garmin-personal-mcp/commit/25ea6e5)) ([#179](https://github.com/indaco/garmin-personal-mcp/pull/179))

### 📖 Documentation

- **guide:** explain how to update the page code after a release ([87da09c](https://github.com/indaco/garmin-personal-mcp/commit/87da09c)) ([#178](https://github.com/indaco/garmin-personal-mcp/pull/178))

### 🤖 CI

- test the commands on Linux, macOS and Windows ([37c33e6](https://github.com/indaco/garmin-personal-mcp/commit/37c33e6)) ([#185](https://github.com/indaco/garmin-personal-mcp/pull/185))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.9.0 - 2026-11-03

### Highlights

The new `info` command shows the version, the settings and where your files are, and it does not connect to the network. A sport now gets a dashboard tab only when the page has its activities, and more sports have a matching icon.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **cli:** add info command and document the terminal commands ([4d2fcd0](https://github.com/indaco/garmin-personal-mcp/commit/4d2fcd0)) ([#176](https://github.com/indaco/garmin-personal-mcp/pull/176))
- **dashboard:** add icons for other sports ([6655d87](https://github.com/indaco/garmin-personal-mcp/commit/6655d87)) ([#174](https://github.com/indaco/garmin-personal-mcp/pull/174))

### 🩹 Fixes

- **dashboard:** show a sport tab only when the data has its activities ([7473163](https://github.com/indaco/garmin-personal-mcp/commit/7473163)) ([#173](https://github.com/indaco/garmin-personal-mcp/pull/173))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.8.1 - 2026-11-03

### Highlights

`run-review` now compares each lap with the correct planned step. A page block that a hand edit made too deep now gives an error with the remedy. A new guide shows the setup in Claude Desktop without a terminal.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🩹 Fixes

- **dashboard:** name the page block that is too deep to write back, and keep a new layout as a way out ([bacae28](https://github.com/indaco/garmin-personal-mcp/commit/bacae28)) ([#171](https://github.com/indaco/garmin-personal-mcp/pull/171))
- **prompts:** match run-review laps to planned steps by step index ([b589553](https://github.com/indaco/garmin-personal-mcp/commit/b589553)) ([#170](https://github.com/indaco/garmin-personal-mcp/pull/170))

### 📖 Documentation

- **guide:** add a step-by-step setup in Claude Desktop, without a terminal ([8b028ae](https://github.com/indaco/garmin-personal-mcp/commit/8b028ae)) ([#169](https://github.com/indaco/garmin-personal-mcp/pull/169))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.8.0 - 2026-11-02

### Highlights

The Bike board now shows grit and flow for mountain-bike rides, the vertical speed of each ride and the weekly easy and hard time. A dashboard update with many activities no longer fails.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **dashboard:** coach analyses for rides on the Bike board ([5843f89](https://github.com/indaco/garmin-personal-mcp/commit/5843f89)) ([#167](https://github.com/indaco/garmin-personal-mcp/pull/167))

### 🤖 CI

- **release:** run the CI checks before publish, and wait longer for npm ([90bcfaa](https://github.com/indaco/garmin-personal-mcp/commit/90bcfaa)) ([#166](https://github.com/indaco/garmin-personal-mcp/pull/166))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.7.0 - 2026-11-02

### Highlights

This release adds a daily training verdict, gives the same numbers in the chat and on the page, and tells you what an update adds.

- **A verdict for today.** Use the `train-today` prompt to get a readiness verdict with its inputs and a short coach note.
- **The same numbers everywhere.** Your assistant now quotes the numbers of the server for long runs, race predictions, splits, HR drift, rep fade, top sets and estimated 1RM.
- **New widgets on your boards.** A board that you edited now gets each new preset widget one time, and a widget that you removed stays removed. The page and your assistant tell you what an update added.
- **Fewer problems.** An expired API key now gives the steps to replace it. A rebuild keeps your added languages, and an update keeps edits that you make in the chat at the same time.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- **dashboard:** tell page readers what a refresh added, one time in each browser ([ee2b750](https://github.com/indaco/garmin-personal-mcp/commit/ee2b750)) ([#164](https://github.com/indaco/garmin-personal-mcp/pull/164))
- **dashboard:** give edited boards the new preset widgets of a release and tell the user ([0001652](https://github.com/indaco/garmin-personal-mcp/commit/0001652)) ([#163](https://github.com/indaco/garmin-personal-mcp/pull/163))
- **prompts:** tell the user when an update moves the dashboard to new page code ([1b3dcd5](https://github.com/indaco/garmin-personal-mcp/commit/1b3dcd5)) ([#162](https://github.com/indaco/garmin-personal-mcp/pull/162))
- give each exercise its top set and e1RM in getActivitySets ([a36bc1c](https://github.com/indaco/garmin-personal-mcp/commit/a36bc1c)) ([#157](https://github.com/indaco/garmin-personal-mcp/pull/157))
- give the half split, HR drift and fade of each step in getActivityLaps ([cb473d9](https://github.com/indaco/garmin-personal-mcp/commit/cb473d9)) ([#156](https://github.com/indaco/garmin-personal-mcp/pull/156))
- add readiness to the digest and the train-today prompt ([d80ad6f](https://github.com/indaco/garmin-personal-mcp/commit/d80ad6f)) ([#154](https://github.com/indaco/garmin-personal-mcp/pull/154))
- race-readiness reads its long runs and race predictions from the digest ([1a48048](https://github.com/indaco/garmin-personal-mcp/commit/1a48048)) ([#153](https://github.com/indaco/garmin-personal-mcp/pull/153))

### 🩹 Fixes

- **api-client:** tell the user how to replace an expired Garmin API key ([3dd6fdb](https://github.com/indaco/garmin-personal-mcp/commit/3dd6fdb)) ([#161](https://github.com/indaco/garmin-personal-mcp/pull/161))
- readable widget errors, n/a for missing cycling ascent, and widget value tests ([8bb1a12](https://github.com/indaco/garmin-personal-mcp/commit/8bb1a12)) ([#159](https://github.com/indaco/garmin-personal-mcp/pull/159))
- own data for custom widgets, built-in languages in the prompt, keep chat edits during a refresh, Windows job script ([4e14ed8](https://github.com/indaco/garmin-personal-mcp/commit/4e14ed8)) ([#149](https://github.com/indaco/garmin-personal-mcp/pull/149))
- keep added languages and the first backup on a rebuild; test the late limit and the MCP App in the release ([dc97f7f](https://github.com/indaco/garmin-personal-mcp/commit/dc97f7f)) ([#148](https://github.com/indaco/garmin-personal-mcp/pull/148))

### 💅 Refactors

- build the activity paces with the shared pace text ([a11720c](https://github.com/indaco/garmin-personal-mcp/commit/a11720c)) ([#160](https://github.com/indaco/garmin-personal-mcp/pull/160))

### 📖 Documentation

- **readme:** add glama and mcpservers badges ([adc8621](https://github.com/indaco/garmin-personal-mcp/commit/adc8621)) ([#158](https://github.com/indaco/garmin-personal-mcp/pull/158))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.6.0 - 2026-10-31

### Highlights

This release shows the dashboard in the chat and makes automatic updates and page data more reliable.

- **Dashboard in the chat.** Ask your assistant to show the dashboard inside the chat. Claude Desktop is the tested client, and terminal clients get a text reply.
- **No hidden missed updates.** A page now shows a note when its automatic update is over 1 hour late. On macOS and Windows, an update that the computer missed runs later. A failed crontab read no longer replaces your crontab.
- **Correct numbers.** A missing value now shows n/a or a gap, not 0. A page with fewer than 28 days of data shows n/a for the load ratio.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- warn on a late automatic refresh and run a missed one ([800eb6c](https://github.com/indaco/garmin-personal-mcp/commit/800eb6c)) ([#137](https://github.com/indaco/garmin-personal-mcp/pull/137))
- show the dashboard in the chat as an MCP App ([c57fd2e](https://github.com/indaco/garmin-personal-mcp/commit/c57fd2e)) ([#135](https://github.com/indaco/garmin-personal-mcp/pull/135))
- sticky site header, five strength questions, external links in a new tab ([549802c](https://github.com/indaco/garmin-personal-mcp/commit/549802c)) ([#134](https://github.com/indaco/garmin-personal-mcp/pull/134))

### 🩹 Fixes

- cron steps, prompt arguments as typed, n/a gaps on the page, clean tool errors ([0994cae](https://github.com/indaco/garmin-personal-mcp/commit/0994cae)) ([#144](https://github.com/indaco/garmin-personal-mcp/pull/144))
- keep the crontab, let only the model call tools, and correct the digest load ([51b4d3f](https://github.com/indaco/garmin-personal-mcp/commit/51b4d3f)) ([#143](https://github.com/indaco/garmin-personal-mcp/pull/143))
- keep excluded data out of the coach notes when the chat already has it ([e72a8ee](https://github.com/indaco/garmin-personal-mcp/commit/e72a8ee)) ([#140](https://github.com/indaco/garmin-personal-mcp/pull/140))
- keep the README demo GIF and the website demo in sync ([9477072](https://github.com/indaco/garmin-personal-mcp/commit/9477072)) ([#133](https://github.com/indaco/garmin-personal-mcp/pull/133))

### 📖 Documentation

- rewrite guide and prompt sentences in Simplified Technical English ([e0da21d](https://github.com/indaco/garmin-personal-mcp/commit/e0da21d)) ([#141](https://github.com/indaco/garmin-personal-mcp/pull/141))
- name the clients that show the dashboard in the chat, and add a guide index ([429e429](https://github.com/indaco/garmin-personal-mcp/commit/429e429)) ([#139](https://github.com/indaco/garmin-personal-mcp/pull/139))

### ✅ Tests

- restore and raise the unit coverage ([0b1082f](https://github.com/indaco/garmin-personal-mcp/commit/0b1082f)) ([#138](https://github.com/indaco/garmin-personal-mcp/pull/138))

### 🏡 Chores

- add glama.json ([7483936](https://github.com/indaco/garmin-personal-mcp/commit/7483936)) ([#146](https://github.com/indaco/garmin-personal-mcp/pull/146))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.5.0 - 2026-10-30

### Highlights

This release adds coach analyses for running and strength training, and prompts that review your sessions.

- **Running.** The dashboard shows HR drift, the weekly 5 km and 10 km pace, fitness, fatigue and form. `run-review` judges one run, and `race-readiness` judges your readiness for a race.
- **Strength.** The Strength board shows which lifts do not improve. `strength-review` compares the sets that you did with the plan.
- **Better answers in the chat.** Your assistant now reads the totals from the server and gets much shorter sleep data. Tool results do not contain your Garmin user ID or name.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- compact getSleep and no Garmin user ids in tool results ([a347c81](https://github.com/indaco/garmin-personal-mcp/commit/a347c81)) ([#130](https://github.com/indaco/garmin-personal-mcp/pull/130))
- coach analyses for the Strength board ([8878806](https://github.com/indaco/garmin-personal-mcp/commit/8878806)) ([#129](https://github.com/indaco/garmin-personal-mcp/pull/129))
- compare the running form of intervals on their reps ([0ad16e0](https://github.com/indaco/garmin-personal-mcp/commit/0ad16e0)) ([#127](https://github.com/indaco/garmin-personal-mcp/pull/127))
- add run coaching analytics and the run-review and race-readiness prompts ([027c62f](https://github.com/indaco/garmin-personal-mcp/commit/027c62f)) ([#123](https://github.com/indaco/garmin-personal-mcp/pull/123))
- add the digest to the getDashboardData result ([f1bf7ad](https://github.com/indaco/garmin-personal-mcp/commit/f1bf7ad)) ([#122](https://github.com/indaco/garmin-personal-mcp/pull/122))

### 🩹 Fixes

- say what strength-review compares without an e1RM or in another form ([e216211](https://github.com/indaco/garmin-personal-mcp/commit/e216211)) ([#131](https://github.com/indaco/garmin-personal-mcp/pull/131))
- offer at most 4 options in the language question of training-dashboard ([a8fbff5](https://github.com/indaco/garmin-personal-mcp/commit/a8fbff5)) ([#125](https://github.com/indaco/garmin-personal-mcp/pull/125))
- count the .FIT downloads of getDashboardData and skip empty laps ([5e178f1](https://github.com/indaco/garmin-personal-mcp/commit/5e178f1)) ([#126](https://github.com/indaco/garmin-personal-mcp/pull/126))

### 📖 Documentation

- list the coach prompts and more strength questions on the website ([93fc566](https://github.com/indaco/garmin-personal-mcp/commit/93fc566)) ([#128](https://github.com/indaco/garmin-personal-mcp/pull/128))

### 🏡 Chores

- switch coverage to v8 and link the website from the package ([29a185a](https://github.com/indaco/garmin-personal-mcp/commit/29a185a)) ([#121](https://github.com/indaco/garmin-personal-mcp/pull/121))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.4.0 - 2026-10-29

### Highlights

The dashboard has two new themes, Munich and Munich dark, and the project has a website. When you rebuild a page that updates automatically, your assistant now tells you the schedule and the next run.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- add the project website and its build ([830c4e5](https://github.com/indaco/garmin-personal-mcp/commit/830c4e5)) ([#117](https://github.com/indaco/garmin-personal-mcp/pull/117))
- add the Munich and Munich dark dashboard themes ([4f8290a](https://github.com/indaco/garmin-personal-mcp/commit/4f8290a)) ([#114](https://github.com/indaco/garmin-personal-mcp/pull/114))

### 🩹 Fixes

- tell the schedule when a scheduled page is rebuilt ([041792a](https://github.com/indaco/garmin-personal-mcp/commit/041792a)) ([#113](https://github.com/indaco/garmin-personal-mcp/pull/113))

### 💅 Refactors

- move the page styles to a cascade layer and native nesting ([40434cb](https://github.com/indaco/garmin-personal-mcp/commit/40434cb)) ([#115](https://github.com/indaco/garmin-personal-mcp/pull/115))

### 📖 Documentation

- shorten the README now that the website exists ([78a6b44](https://github.com/indaco/garmin-personal-mcp/commit/78a6b44)) ([#118](https://github.com/indaco/garmin-personal-mcp/pull/118))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.3.2 - 2026-10-29

### Highlights

When you rebuild a dashboard, your assistant now tells you the saved settings and asks if you want to keep them.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🩹 Fixes

- ask to keep the saved settings when the dashboard is rebuilt ([930fe59](https://github.com/indaco/garmin-personal-mcp/commit/930fe59)) ([#108](https://github.com/indaco/garmin-personal-mcp/pull/108))

### 📖 Documentation

- show the README questions as examples ([b677244](https://github.com/indaco/garmin-personal-mcp/commit/b677244)) ([#109](https://github.com/indaco/garmin-personal-mcp/pull/109))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.3.1 - 2026-10-29

### Highlights

`--version` and `--help` now show their text in the terminal, and the server does not start.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🩹 Fixes

- print the version and the help without starting the server ([71698c8](https://github.com/indaco/garmin-personal-mcp/commit/71698c8)) ([#106](https://github.com/indaco/garmin-personal-mcp/pull/106))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.3.0 - 2026-10-29

### Highlights

This release updates your dashboard on a schedule and gives you more control of what each page shows.

- **Automatic updates.** Set a schedule, and the dashboard updates without your assistant and without tokens.
- **Filter by activity name.** See only the sessions of a training plan, on the dashboard or in the chat.
- **Your own page.** Each page gets your custom widgets, in the languages of the page. You can also set the title and the headline of a preset or blank page.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- ask for the title and headline of a preset or blank dashboard ([1baef2f](https://github.com/indaco/garmin-personal-mcp/commit/1baef2f)) ([#102](https://github.com/indaco/garmin-personal-mcp/pull/102))
- update dashboard pages on a schedule ([9f26b38](https://github.com/indaco/garmin-personal-mcp/commit/9f26b38)) ([#101](https://github.com/indaco/garmin-personal-mcp/pull/101))
- filter activities by name in listActivities and on the dashboard ([e586189](https://github.com/indaco/garmin-personal-mcp/commit/e586189)) ([#99](https://github.com/indaco/garmin-personal-mcp/pull/99))
- show the server version in the dashboard footer ([88900d9](https://github.com/indaco/garmin-personal-mcp/commit/88900d9)) ([#96](https://github.com/indaco/garmin-personal-mcp/pull/96))
- local widget library, widget languages and catalogue search ([04bad92](https://github.com/indaco/garmin-personal-mcp/commit/04bad92)) ([#95](https://github.com/indaco/garmin-personal-mcp/pull/95))

### 🩹 Fixes

- show the server version on demo pages, keep search dialogs still ([4110dc9](https://github.com/indaco/garmin-personal-mcp/commit/4110dc9)) ([#98](https://github.com/indaco/garmin-personal-mcp/pull/98))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.2.0 - 2026-10-29

### Highlights

This release shows the dashboard in your language and units, and gives your assistant more Garmin data.

- **Your language and units.** The dashboard now uses the units and the language of your Garmin profile. German, French, Spanish and Portuguese are new.
- **More data.** Ask your assistant about your weight, your Body Battery and the planned workout of an activity.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🚀 Enhancements

- dashboard languages from the Garmin profile, and four more languages ([51a3b23](https://github.com/indaco/garmin-personal-mcp/commit/51a3b23)) ([#93](https://github.com/indaco/garmin-personal-mcp/pull/93))
- show the dashboard in the units of the Garmin profile ([11ab4a3](https://github.com/indaco/garmin-personal-mcp/commit/11ab4a3)) ([#89](https://github.com/indaco/garmin-personal-mcp/pull/89))
- add getWeight, getBodyBattery and getActivityWorkouts ([1202b2b](https://github.com/indaco/garmin-personal-mcp/commit/1202b2b)) ([#88](https://github.com/indaco/garmin-personal-mcp/pull/88))

### 📖 Documentation

- **tools:** remove weight from the data the Personal API does not have ([3e5cbae](https://github.com/indaco/garmin-personal-mcp/commit/3e5cbae)) ([#92](https://github.com/indaco/garmin-personal-mcp/pull/92))
- lead the README with the MCP server, then the dashboard ([b01d14b](https://github.com/indaco/garmin-personal-mcp/commit/b01d14b)) ([#91](https://github.com/indaco/garmin-personal-mcp/pull/91))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.1.1 - 2026-10-28

### Highlights

The README now tells how to connect Codex and other stdio MCP clients. The dashboard page and the prompts say "your assistant" in place of Claude.

#### Upgrading

If your client configuration has `@latest`, restart the client to get this release:

- Claude Code: start a new session.
- Claude Desktop: quit the client, then start it again.

If the configuration has a fixed version after the package name, the client keeps that version. Change the version to `@latest`, then restart the client.

A release can add functions to the dashboard and correct problems in it. These changes also apply to your existing pages. To get them, update the page. Use the `/mcp__garmin-personal__training-dashboard-update` prompt or this command:

```bash
npx -y @indaco/garmin-personal-mcp@latest refresh
```

This command updates `garmin-dashboard.html`. For another page, add its file name to the command. A scheduled refresh does the same update.

The update keeps your layout, custom widgets, languages and page settings. For more data, see [Update the page code after a release](https://github.com/indaco/garmin-personal-mcp/blob/main/guide/dashboard.md#update-the-page-code-after-a-release).

If you are new to garmin-personal-mcp, see the [quick start](https://github.com/indaco/garmin-personal-mcp#quick-start).

---

### 🩹 Fixes

- name the assistant, not Claude, in page and prompt texts ([1a5ae6a](https://github.com/indaco/garmin-personal-mcp/commit/1a5ae6a)) ([#84](https://github.com/indaco/garmin-personal-mcp/pull/84))

### 📖 Documentation

- connect Codex and other stdio clients ([397b82f](https://github.com/indaco/garmin-personal-mcp/commit/397b82f)) ([#83](https://github.com/indaco/garmin-personal-mcp/pull/83))
- add AGENTS.md for coding agents ([13ca4cd](https://github.com/indaco/garmin-personal-mcp/commit/13ca4cd)) ([#85](https://github.com/indaco/garmin-personal-mcp/pull/85))
- run the npm package with @latest in the install commands ([70b4606](https://github.com/indaco/garmin-personal-mcp/commit/70b4606)) ([#82](https://github.com/indaco/garmin-personal-mcp/pull/82))

### ❤️ Contributors

- [@indaco](https://github.com/indaco)

## v0.1.0 - 2026-10-28

### 🏡 Chores

- Initial Release

### ❤️ Contributors

- [@indaco](https://github.com/indaco)
