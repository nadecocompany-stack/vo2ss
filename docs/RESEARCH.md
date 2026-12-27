# Research: data access and training advice

Checked on 26 December 2026. API rules changed twice this year, so check them again before a release.
This is a reading of the published terms, not legal advice.

## 1. Where the data can come from

| Source | Route | Verdict |
|---|---|---|
| Garmin | Official Personal API, with a free key each person makes | **Main source** |
| MyWhoosh | Ride files (FIT), by hand or through intervals.icu | **Supported** |
| Strava | The person's own bulk export (ZIP) | **Supported, for history** |
| Strava | Live API | **Not used**: its rules do not fit this app |

### Garmin

Garmin opened its developer program to individuals in October 2026.

- Each person makes a key in Garmin Connect. It lasts 30, 90, 180 or 365 days and is shown once.
- The [FAQ][g-faq] allows storing your own data long term, making training recommendations, and using
  AI on it, as long as it is personal and non-commercial.
- It is not meant for commercial apps that serve several end users. So each friend runs **their own
  copy with their own key**. One shared server holding everybody's keys is out.
- The FAQ does not literally mention an open-source app that each person runs. The supplemental terms
  shown when you create a key could not be read here. **Read them when you make the first key.**
- Garmin's [official Python client][g-client] (Apache 2.0) reads: activities and original files, sleep,
  HRV, heart rate, heart rate zones, Body Battery, stress, VO2max, weight, steps, SpO2, hydration,
  food logs, fitness age and menstrual cycle.
- Not in that client: Training Readiness, and sending workouts to a watch.
- Rate limits exist, but Garmin gives no numbers.

### Strava

The [API policy][s-policy] of 1 June 2026 gets in the way in five places:

- API data may be cached for 7 days at most (§6.2). A progress chart needs months.
- API data may not be used for analytics, or combined with other customer data (§5.4). The text makes no
  clear exception for showing people their own numbers.
- API data may not be used in any AI application, including as context for a model (§5.3).
- Apps may not compete with or copy Strava features (§5.2).
- Making an app needs a paid Strava subscription, and a new app starts with one athlete.

Every Strava user can download their own archive for free. Our reading is that this is the person's own
copy and not API data, so it is the route for old activities. For new ones, Garmin already has the
original recording.

If live Strava matters, ask developers@strava.com whether a self-hosted, personal app is allowed.

### MyWhoosh

No official public API turned up. Tools that log in with a MyWhoosh password exist, but they are
unofficial, so they are left out. Two routes remain:

1. **By hand:** download the FIT file and drop it into the app.
2. **Automatic:** link MyWhoosh to a free intervals.icu account. The app then fetches the original FIT
   file. [An existing project][mw] works this way.

The [intervals.icu terms][i-terms] (effective 31 December 2026) allow a personal key for your own data,
storage and AI use. Apps made for several users must use OAuth. A copy that each person runs alone sits
between those two, so ask intervals.icu before a public release.

A ride may arrive twice, from the watch and from MyWhoosh. The app has to spot this and keep the file
with power.

## 2. What the science supports

On 27 December 2026 every claim was checked again: in the whole paper where there is a free and legal copy, and against
other studies, also ones that say the opposite. The notes per claim are here, with the numbers, where they stand in the
paper, and how each paper was read:

| Notes | About |
|---|---|
| [research/numbers.md](research/numbers.md) | FTP, run threshold, hills, heart rate, VO2max, fitness and fatigue, easy pace |
| [research/today.md](research/today.md) | HRV, easy and hard, the longest run, the 10% rule, a short night, being ill, hard days |
| [research/plan.md](research/plan.md) | Easing off, strength, goals, race times, intervals, building up, tests |
| [research/recovery.md](research/recovery.md) | Coffee, late training, sleep, breathing, stretching, food, screens, sleep scores |

The short version, in the words of the app, is on the Research page ([research.js](../src/vo2ss/web/research.js)). The grades are
ours: **strong** (many studies say the same), **moderate** (some good studies, or one very large one), **weak** (small,
few or mixed studies), **judgement** (our own choice, close to what coaches do).

### What changed after this check

| Was | Now | Why |
|---|---|---|
| An easier week if fatigue was over 1.3 times fitness | The same, but corrected for a short history | Both start at zero. The same week over and over looked like too much for the first months. The 1.3 itself is judgement |
| Easy runs up to 84% of threshold speed, easy until 87% | Up to 80%, easy until 82% | 26 studies: easy ends at 82% of critical speed on average |
| A goal could be "realistic" at 15% faster in a year | Never more than 10%, and 15% for "ambitious" | No study followed runners that long |
| "You could hold it for an hour" at threshold | About 40 minutes on the bike, a 10 km effort in a run | FTP was held for 44 minutes (median), and critical speed is faster than one-hour pace |
| "Leave 48 hours between hard sessions" | "Leave a day" | The app counts days, not hours |
| Chest pain, fainting, breathlessness | Also a racing or skipping heart | Medical advice after an infection |
| Easing off: strong. Longest run, strength, breathing: moderate | Moderate. Weak | Small studies, or only one |

**Not changed:** the hill correction. One study of 29 runners finds it too low downhill, but a larger analysis (not yet
peer reviewed) does not. The strength sessions stay short and for the whole body, while the studies mostly trained heavy
legs: something to look at when strength gets more detail.

### What the later advice may say

- **Coffee:** the 45 minutes less sleep is well supported, an exact hour is not. One coffee until 4 hours before bed did no
  clear harm in 23 men; 400 mg did, even at 12 hours.
- **Late training:** hard sessions 4 hours before bed if you can. Easy ones are usually fine.
- **Food:** the "2 to 3 hours before bed" rule is **not proven**. Only: no heavy meal right before bed, and not hungry.
- **Screens:** experts agreed about the content for children and teenagers only. Nothing about light or adults.
- **Breathing:** a little better mood right after. No promise about sleep.
- **Stretching:** more supple. No promise about injuries or recovery.
- **Sleep scores:** a watch is fair at the total time and poor at sleep stages. Show weeks, not one night. That chasing a
  score causes stress is an opinion, not a finding.

Breath holds and fast over-breathing are left out: they add risk and no training benefit we need.

## 3. Safety

- Ask about symptoms and known heart, metabolic or kidney disease before the first hard session. If any
  apply, advise a doctor first. This follows the idea of the ACSM screening model, which also misses
  people, so it is not a clearance.
- Chest pain, fainting, unusual breathlessness, fever or an injury: no workout, whatever the data says.
- No weight-loss or calorie advice. Low energy availability (REDs) is a real risk in endurance sport.
  A fast weight drop leads to a careful message, not praise.
- Adults only in the first version. The app is not a medical device.

## 4. Still open

- The supplemental terms of the Garmin Personal API.
- How far back Garmin's data goes, and its rate limits.
- Whether an open-source app may use personal intervals.icu keys.
- Whether MyWhoosh can import workout files, so the app can hand over intervals.
- Proof for each single workout in the library. Studies compare interval formats and find no clear winner, so
  the sessions stay normal coaching practice. See [ADVICE.md](ADVICE.md).

[g-faq]: https://developer.garmin.com/gc-developer-program/personal/personal-faq/
[g-client]: https://github.com/garmin/connect-personal-api-python
[s-policy]: https://www.strava.com/legal/api_policy
[i-terms]: https://www.intervals.icu/api-terms/
[mw]: https://github.com/m-diniz/mywhoosh-to-garmin
