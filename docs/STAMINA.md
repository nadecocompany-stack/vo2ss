# What we take from Stamina

Checked on 26 December 2026, from their App Store page, website and press.

[Stamina](https://www.joinstamina.com/) is a triathlon app from London with Belgian investors. It
[raised US$2 million](https://endurance.biz/2026/industry-news/greg-van-avermaet-backs-triathlon-training-app-stamina-in-us2m-seed-round/)
in November 2026 and costs $19.99 a month. Fixed rules make its plans, not generative AI.

**It does not appear to use biometrics.** Its [App Store page](https://apps.apple.com/us/app/stamina-triathlon-training/id6737915514)
names no HRV, sleep, resting heart rate or readiness. It works from finished workouts. VO-2SS can add
that part, because Garmin gives people this data.

| Stamina feature | In VO-2SS | Step |
|---|---|---|
| Plan from race, level, days and hours | Yes, also without a race | 4 |
| Availability grid and fixed commitments (club run, group ride) | Yes | 4 |
| Extra races on the way to the main one | Yes | 4 |
| Swap a session for an easier or harder one | Yes | 3 |
| Plan eases off when ill, then builds up | Yes, and HRV and resting heart rate can suggest it | 3 |
| Holiday mode | Yes | 4 |
| Estimates FTP, run threshold pace and VO2max; tells you when they change | Yes | 2 |
| Fitness, fatigue and form | Yes | 2 |
| Pace corrected for hills, laps, weekly summary | Yes | 2 |
| Reason and coach note with each workout | Yes, with the evidence behind it | 3 |
| Merge double activities | Yes | 1 |
| Calendar subscription | Yes, as a calendar file (.ics) | 6 |
| Workouts to watch or trainer | Partly, see below | 6 |
| Swimming | Later. Runs and rides first | 8 |
| Strength plans, injury help, race pacing (announced, not live) | Strength and mobility yes. Pacing later. Injury: stop and see a professional | 5, 8 |

We take ideas, not material: no texts, workouts, coach notes, name or design from Stamina.

## What VO-2SS adds

- Recovery from HRV, sleep and resting heart rate against the person's own baseline
- Sleep, breathing and mobility advice
- Personal AI analysis over all of the person's data
- Free, open source, and the data stays on the person's own computer

## Rules behind these features

| Feature | Evidence | Rule |
|---|---|---|
| Easing off before a race | 14 studies: up to 21 days, 41–60% less volume, same intensity and frequency. [1] | 7–14 days by race length, volume about halved, short hard efforts stay |
| After illness | 114 infections: 8 days (median) to full training, 11 to full performance. Amateurs, flu and COVID took longer. [2] | No fixed date. Symptoms gone first, then easy days, then build up |
| After time off | Fitness drops when training stops. A small amount limits the loss. [3] | Holiday mode offers short sessions, and the first week back is lighter |
| Marathon prediction | Critical speed from training data of 25,000 runners: about 8% error. [4] | Show a range, never one exact time |

The number of taper days and the size of the comeback week are coaching judgement.

## Workouts to devices

- Garmin's personal key can only read, so VO-2SS cannot send workouts to a watch directly.
- intervals.icu accepts planned workouts and lists Garmin, Wahoo, Zwift and MyWhoosh. Users report that
  workouts made through its API do not always reach Garmin. Test this before promising it.
- MyWhoosh's Workout Builder accepts imported files. A third-party guide says `.zwo` works. Test this too.

## Sources

Sources 1–4 were read as abstracts.

1. [Tapering in endurance athletes, meta-analysis, 2023](https://doi.org/10.1371/journal.pone.0282838)
2. [Return to sport after respiratory infection, 2026](https://doi.org/10.1136/bjsports-2025-111446)
3. [Detraining in endurance athletes, 2023](https://doi.org/10.3389/fphys.2023.1334766)
4. [Critical speed in recreational marathon runners, 2020](https://doi.org/10.1249/mss.0000000000002412)
