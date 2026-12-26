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

## 2. What the training science supports

The grades are ours: **strong** (consistent trials), **moderate** (some trials, or one very large
cohort), **weak** (small, mixed or observational), **judgement** (normal coaching practice).

| Topic | Finding | Rule in the app | Grade |
|---|---|---|---|
| Easy versus hard | 13 studies, 348 athletes: no overall difference between polarized and pyramidal. Recreational athletes may gain more VO2max from pyramidal, competitive ones from polarized. [1] | Mostly easy for everybody. Pyramidal by default, polarized for competitive athletes | Moderate |
| Longest run | 5,205 runners: a run more than 10% longer than the longest of the past 30 days came with 52–128% more overuse injuries. [2] | Cap a run at 110% of the 30-day longest | Moderate |
| Weekly 10% rule and ACWR | The same study found no link for week-to-week change, and a higher ACWR did not mean more injuries. [2] | Never shown as an injury risk | Moderate |
| HRV | HRV-guided training is at best slightly better than a fixed plan. Three trials used a 7-day average against baseline ± 0.5 SD. [3][4] | Below that range: easy or rest. Needs about 4 weeks of data first | Moderate |
| FTP test | 95% of 20-minute power is close to critical power on average, but limits of agreement ran from −19 to +33 W. [5] | Show FTP as an estimate with its date and source | Moderate |
| Strength, cycling | 17 studies, 262 cyclists: heavy lifting (≥80% 1RM) 1–3 times a week improved efficiency and performance, not VO2max. Low certainty. [6] | Suggest 2 short sessions a week, after a learning period | Moderate |
| Strength, running | Heavy lifting and plyometrics improve running economy. [7] Fewer injuries is not proven | Same, without promising fewer injuries | Moderate |

**Easing off before a race:** 14 studies in endurance athletes. Up to 21 days with 41 to 60% less volume, the same
intensity and the same frequency worked best ([doi](https://doi.org/10.1371/journal.pone.0282838)). Grade: strong.
We found no good studies on the longest run before a marathon, on easier weeks for endurance athletes or on
swim-specific sessions. [TRAINING_PLAN.md](TRAINING_PLAN.md) calls those judgement.

## 3. Mobility

Twenty experts agreed that stretching improves range of motion and reduces stiffness. They also agreed
it is not a general way to prevent injuries and does not speed up recovery after exercise. [8] Foam
rolling gives small gains in flexibility and slightly less muscle pain. [9]

So the app offers short routines (ankles, hips, hamstrings, upper back) to move and feel better, and
never claims they prevent injuries.

## 4. Breathing

| Exercise | Finding | Grade |
|---|---|---|
| Cyclic sighing, 5 min a day | Better mood and slower breathing than mindfulness after a month. Sleep was not a main outcome. [10] | Moderate |
| Slow breathing, 15 min each evening | 64 young adults, 30 days: better self-rated sleep than social media use. [11] | Weak to moderate |
| Breathing-muscle trainer | Stronger breathing muscles, some performance gains, very low to low quality evidence. Needs a device. [12] | Weak |

Breath holds and fast over-breathing are left out: they add risk and no training benefit we need.

## 5. Sleep

Two popular tips are weaker than they sound, so the wording matters.

| Tip | Finding | Wording in the app | Grade |
|---|---|---|---|
| Caffeine | 24 studies: 45 minutes less sleep. Cut-off 8.8 h before bed for a coffee (107 mg), 13.2 h for a pre-workout (217.5 mg). [13] | "Last coffee about 9 hours before bed" | Strong |
| Late hard training | 14,689 people: no link if exercise ended 4 h or more before sleep. [14] An older review of trials saw possible harm only within 1 h. [15] | "Finish hard sessions 4 hours before bed if you can, never in the last hour" | Moderate |
| No food 2 hours before bed | Eating close to bedtime is linked to worse sleep, mostly in observational studies. No trial found that proves a 2-hour limit. [16] | "Big meal 2–3 hours before bed. A small snack after late training is fine" | Weak |
| No blue light | A 2024 expert panel did not agree that screen light harms sleep. It did agree that content before bed can, for young people. [17] | "Put away work, games and feeds before bed", not "blue light ruins your sleep" | Weak for light |
| Sleep longer | Reviews disagree, but one found 46–113 extra minutes useful for athletes who sleep about 7 hours. [18] | Suggest an earlier bedtime when the weekly average is low | Moderate |

Chasing a perfect sleep score can itself cause sleep stress. [19] The app shows weekly trends and does
not judge a single night.

## 6. Safety

- Ask about symptoms and known heart, metabolic or kidney disease before the first hard session. If any
  apply, advise a doctor first. This follows the idea of the ACSM screening model, which also misses
  people, so it is not a clearance.
- Chest pain, fainting, unusual breathlessness, fever or an injury: no workout, whatever the data says.
- No weight-loss or calorie advice. Low energy availability (REDs) is a real risk in endurance sport.
  A fast weight drop leads to a careful message, not praise.
- Adults only in the first version. The app is not a medical device.

## 7. Still open

- The supplemental terms of the Garmin Personal API.
- How far back Garmin's data goes, and its rate limits.
- Whether an open-source app may use personal intervals.icu keys.
- Whether MyWhoosh can import workout files, so the app can hand over intervals.
- Proof for each single workout in the library. Studies compare interval formats and find no clear winner, so
  the sessions stay normal coaching practice. See [ADVICE.md](ADVICE.md).

## Sources

Read in full or in large part: [2], [16], the HRV review [4], the Garmin FAQ and client, the Strava
policy, and most of the intervals.icu terms. Read as abstract: [1], [3], [6], [8]–[15], [19].
Known only from search results: [5], [7], [17], [18], and the ACSM and REDs points in section 6.

1. [Training intensity distribution, network meta-analysis, 2025](https://doi.org/10.1007/s40279-024-02149-3)
2. [How much running is too much?, BJSM 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110)
3. [HRV-guided training in cycling, 2019](https://doi.org/10.1123/ijspp.2018-0122)
4. [HRV-guided training, meta-analysis, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8507742/)
5. [Critical power and the 20-minute FTP test, 2021](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7862708/)
6. [Heavy strength training in cyclists, meta-analysis](https://doi.org/10.1007/s00421-025-05883-2)
7. [Strength training and running economy, 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11052887)
8. [Stretching, Delphi consensus, 2025](https://doi.org/10.1016/j.jshs.2025.101067)
9. [Foam rolling, meta-analysis, 2019](https://doi.org/10.3389/fphys.2019.00376)
10. [Brief structured respiration, 2023](https://doi.org/10.1016/j.xcrm.2022.100895)
11. [30 days of slow breathing and sleep, 2019](https://doi.org/10.3390/jcm8020193)
12. [Respiratory muscle training, meta-analysis, 2025](https://doi.org/10.1016/j.jbmt.2025.01.010)
13. [Caffeine and sleep, meta-analysis, 2023](https://doi.org/10.1016/j.smrv.2023.101764)
14. [Evening exercise and sleep, 2025](https://doi.org/10.1038/s41467-025-58271-x)
15. [Evening exercise, meta-analysis, 2019](https://doi.org/10.1007/s40279-018-1015-0)
16. [Time-restricted eating and sleep, review, 2024](https://www.frontiersin.org/articles/10.3389/fnut.2024.1419811/full)
17. [Screen use and sleep, National Sleep Foundation panel, 2024](https://pure.psu.edu/en/publications/the-impact-of-screen-use-on-sleep-health-across-the-lifespan-a-na/)
18. [Sleep interventions in athletes, review, 2023](https://link.springer.com/article/10.1186/s40798-023-00599-z)
19. [Orthosomnia, 2026](https://doi.org/10.7759/cureus.119332)

[g-faq]: https://developer.garmin.com/gc-developer-program/personal/personal-faq/
[g-client]: https://github.com/garmin/connect-personal-api-python
[s-policy]: https://www.strava.com/legal/api_policy
[i-terms]: https://www.intervals.icu/api-terms/
[mw]: https://github.com/m-diniz/mywhoosh-to-garmin
