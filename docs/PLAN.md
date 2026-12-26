# Build plan

The reasons behind these choices are in [RESEARCH.md](RESEARCH.md). The features taken from Stamina are in
[STAMINA.md](STAMINA.md).

## Shape of the app

- Every friend has their own copy of the data on their own device, with their own keys. Garmin's rules require
  this, and it means nobody else ever holds their health data.
- Python 3.12 and one SQLite file. The web app runs the same Python in the browser.
- Licence: MIT, so friends can use and change it freely.
- FIT files are read with `fitdecode` (MIT). Garmin's own FIT SDK has a licence that restricts
  redistribution.
- Fixed rules choose the workout, so it can be tested and explained. AI analysis is a separate layer
  on top (see below).
- Keys and data stay outside the repo folder, so they cannot be committed by accident.

### The web app

Built on 27 December 2026 and [online](https://nadecocompany-stack.github.io/VO-2SS/), see [web/README.md](../web/README.md). It is a web page that people open with a link
and add to their home screen, with all data in their own browser. There are four pages: Today, Plan, Progress
and Settings, and a short first start.

- **The rules** run as Python in the browser. In Chrome's and Safari's engines on a Mac they give exactly the
  same results as on the command line. Starting takes 1 to 2 seconds there.
- **Garmin** refuses requests from web pages, so each person runs [a small server](../server/README.md) of their
  own. It passes data on and keeps nothing.
- **intervals.icu** does allow web pages. It gives MyWhoosh rides, or everything from a watch connected there.
- **Plan:** a calendar file with reminders.
- **Progress:** an export of a chosen period, made to give to an AI.
- **Still to prove:** the speed on a real iPhone, and intervals.icu with a real account. Ask intervals.icu for
  permission before many people use it.
- **Still to make easier:** setting up the Garmin server without a terminal.

The command line stays, for people who want no server at all.

## What a person fills in

Age, height, weight, sex (optional), FTP, maximum and threshold heart rate, threshold pace (all optional),
goal, experience, days and hours available, equipment, usual bedtime, and the safety questions.

If FTP is unknown, the app estimates it from the best 20-minute power, or suggests a test.
Without power or threshold data it uses heart rate and perceived effort.

## Progress metrics

- Volume per week, by sport
- Training load per session: from power, else heart rate, else duration × effort
- Fitness, fatigue and form (42-day and 7-day averages of load)
- Time in easy, moderate and hard, over 4 weeks
- FTP and W/kg, best efforts from 5 seconds to 60 minutes, VO2max
- Pace or power at the same heart rate
- Sleep, HRV and resting heart rate against the person's own baseline

TSS, NP and IF are TrainingPeaks names, so the app uses its own.

## How the next workout is chosen

This was the design. [ADVICE.md](ADVICE.md) has the exact rules as built. The strictest rule wins.

1. **Safety:** symptoms, illness or injury → no workout.
2. **Too little data:** under 4 weeks → easy sessions, and at most one moderate one a week.
3. **Recovery:** 7-day HRV below the personal range → easy or rest. One bad night makes a hard session
   shorter, but does not cancel it.
4. **Spacing:** at least 48 hours between hard sessions. Two a week, three for experienced athletes.
5. **Balance:** too little easy time in the past 4 weeks → Z2.
6. **Goal:** choose the hard session that fits the goal and has been missing longest.
7. **Limits:** time available, and no run above 110% of the longest in 30 days.

The 48 hours, the two or three hard sessions and the one-bad-night rule are coaching judgement.

Every piece of advice shows what to do, why, which data was used, how strong the evidence is, and an
easier option.

## Personal AI analysis

The rules answer "what should I do today?". The AI looks at everything together and answers questions
like "why am I tired this month?" or "what changed since my best 10 km?".

- It sees the person's own metrics, workouts, sleep, HRV, profile and the advice the rules gave.
- It may explain, spot patterns and suggest a change. It cannot switch off a safety rule, a rest day or
  the running limit.
- Each person picks a model on their own computer, or an online one with their own key. Before the
  first online question, the app shows what will be sent.
- Every activity keeps its source. Strava's API policy bans AI use. We read a person's own export as
  falling outside it, but that is not certain, so Strava activities stay out unless the person turns
  them on.

## First workout library

The starting point. [ADVICE.md](ADVICE.md) has the sessions as built.

| Session | Ride | Run |
|---|---|---|
| Recovery | 30–45 min under 55% FTP | 20–30 min very easy |
| Z2 | 60–150 min at 56–75% FTP | 30–75 min, able to talk |
| Long | 2–4 h, mostly Z2 | Up to the 110% limit |
| Tempo | 3 × 12 min at 80–90% FTP | 3 × 10 min, comfortably hard |
| Threshold | 4 × 8 min at 95–100% FTP | 4 × 6 min around 1-hour effort |
| VO2max | 5 × 4 min at 106–115% FTP | 5 × 3 min around 5 km effort |
| Strength | 2 × 30–40 min a week | 2 × 30–40 min a week |

Next to it: 10-minute mobility routines, two breathing exercises, and one sleep tip at a time, chosen
from the person's own data.

## Steps

1. **Data in:** Garmin sync, FIT files, Strava archive, MyWhoosh through intervals.icu, duplicates.
   *Built on 26 December 2026. Garmin sync also tested with one real account. MyWhoosh and Strava only with made-up files.*
2. **Metrics:** everything above, plus automatic FTP, run threshold and VO2max, and pace corrected for hills.
   *Built on 26 December 2026, see [METRICS.md](METRICS.md). Tested with made-up data and one real Garmin account.*
3. **Today's advice:** the rules, the library, swaps, and illness mode. A test for each rule.
   *Built on 26 December 2026, see [ADVICE.md](ADVICE.md). Tested with made-up data and one real Garmin account.*
4. **Plan:** sports, free time, race or goal, fixed activities, extra races, easing off, days away.
   *Built on 26 December 2026, see [TRAINING_PLAN.md](TRAINING_PLAN.md). Tested with eight made-up people and one real Garmin account.*
5. **Recovery:** sleep, breathing, mobility and strength.
6. **Out:** workout files. The calendar file is done.
7. **Personal AI analysis.**
8. **Later:** race pacing. Swimming is in the plan already.

The UI starts when the design examples are in. Sharing with friends comes after that: a one-command
install for Mac and Windows, and a guide for the Garmin key.

Until there are screens, everything works from the command line.
