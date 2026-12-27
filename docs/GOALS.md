# Research: real goals, and a voice that tells you when to run hard

Checked on 27 December 2026. This is research and a proposal. **Built so far:** a running goal with a
time, with 5 km tests. How it works is in [TRAINING_PLAN.md](TRAINING_PLAN.md). The rest is not built yet.

Before this, the app knew four vague goals (`fitness`, `short`, `long`, `ftp`). It could not work with "5 km at 4:00 per km",
"a triathlon under 2:45" or "raise my VO2max".

The grades are the same as in [RESEARCH.md](RESEARCH.md): strong, moderate, weak, judgement.

## 1. The idea

Every goal goes through the same five questions.

| Step | 5 km at 4:00 per km |
|---|---|
| 1. What does the goal ask? | 20:00, about VO2max 50, threshold about 4:16 per km |
| 2. Where are you now? | A recent all-out 5 km. If there is none, the app asks for a test |
| 3. How big is the gap? | From 24:00 to 20:00 is 17% less time |
| 4. What comes first? | The next milestone, such as 23:00, not the end goal |
| 5. Does it work? | A test every 4 to 6 weeks, then new paces |

**You train at the pace of today, not at the pace of the goal.** Paces follow the latest test. The goal decides which
sessions you get and how far there is to go. Grade: judgement, but it is how the common coaching systems work.

## 2. Running goals

Worked out with the Daniels and Gilbert formula that is already in [physiology.py](../src/vo2ss/physiology.py).
The paces use 65 to 74%, 88% and 97.5% of that VO2max. For 20:00, threshold and intervals match a [published
calculator][vdot] to the second. Its easy pace starts a little slower, at 5:06.

| 5 km | Per km | VO2max needed | Same level on 10 km | Easy | Threshold | Long intervals |
|---|---|---|---|---|---|---|
| 25:00 | 5:00 | 38 | 51:53 | 6:03–6:42 | 5:16 | 4:51 |
| 23:30 | 4:42 | 41 | 48:45 | 5:43–6:20 | 4:58 | 4:35 |
| 22:00 | 4:24 | 45 | 45:37 | 5:22–5:57 | 4:40 | 4:18 |
| 21:00 | 4:12 | 47 | 43:32 | 5:08–5:42 | 4:28 | 4:07 |
| **20:00** | **4:00** | **50** | **41:28** | **4:54–5:27** | **4:16** | **3:56** |
| 19:00 | 3:48 | 53 | 39:24 | 4:41–5:11 | 4:04 | 3:44 |

### What you have to reach for 20:00

Good signs on the way, all from the same formula: 1 km in about 3:28, 3 km in 11:35, 10 km in 41:28.

- **VO2max is not the whole story.** Running economy counts too. Somebody who uses 10% more oxygen per km needs
  about 55 instead of 50 for the same time. In 36 trained runners, speed at VO2max was closely linked to 5 km
  time (r 0.72 to 0.84) [1]. So the app should aim at **pace**, and show VO2max as extra information.
- **A watch is an estimate.** A Garmin Forerunner 265 read about 3 points too high on average in 20 people, and
  predicted a half marathon 7.6 minutes too fast [2]. So never base a goal on the watch alone.
- **From one race to another:** the simple Riegel formula was well calibrated up to a half marathon in 2,303
  recreational runners. For a marathon it was 10 minutes or more too fast for half of them [3].

### What gets you there

| Finding | What the app should do | Grade |
|---|---|---|
| In the same survey the middle 5 km runner did about 45 km a week. The middle time was 20:35 for men and 26:01 for women. Weekly distance, tempo runs and intervals were all linked to faster times [3] | Weekly distance comes first, then one tempo or threshold run and one interval session | Moderate, a link and not proof |
| ~22,000 training seasons: more distance went with higher speed, and faster runners did their training at a lower relative intensity [4] | Keep most of it easy | Moderate, a link and not proof |
| Heavy strength training improved running performance, alone or combined with jumps, without a higher VO2max [5] | Keep strength in a running goal | Moderate |
| A 1st mile 3 to 6% faster than average did no harm in 11 women on a treadmill [6]. Too small to build on | Advise even pace for the first kilometre | Weak |

### Is the goal realistic?

| Study | Who | Result on 5 km |
|---|---|---|
| 5 weeks of easy runs and intervals [7] | 22 recreational men | 5 to 7% faster, no control group |
| 6 weeks of hill intervals [8] | 20 well-trained runners | 2% faster |
| 4 weeks of strength [9] | 16 well-trained men | 1.6 to 1.7% faster |
| 4 weeks of intervals twice a week [10] | 16 recreational men | No clear change |

So 2 to 7% in one block is possible, and it gets slower as you improve. We found no study that follows people for a year
towards a goal time. Proposed labels, all **judgement**:

- Up to 3% per 6 weeks until race day: **realistic**
- 3 to 5%: **ambitious**
- More: **too soon**. The app then shows the nearest realistic time for that date, and a date for the goal
- After 12 weeks these numbers are halved. The studies are not longer than that, and gains get smaller
- In total never more than 10% realistic or 15% ambitious. Without this limit the sum went to 15 and 24% in a year, and no
  study supports that. See [research/plan.md](research/plan.md)

The safety rules stay stronger than the goal. A run may still not be over 110% of the longest in 30 days.

## 3. Triathlon goals

A triathlon time is a **time budget**. The app fills it in, the person can move minutes around.

Example: Olympic distance under 2:45.

| Part | Budget | Asks for |
|---|---|---|
| Swim 1.5 km | 31:15 | 2:05 per 100 m |
| Changing, twice | 5:00 | Practice |
| Ride 40 km | 80:00 | 30 km/h: about 140 W on a flat road without wind |
| Run 10 km | 48:20 | 4:50 per km on tired legs |
| **Total** | **2:44:35** | |

- **Swim.** Critical swim speed from an all-out 400 m and 200 m: 8:00 and 3:50 gives 2:05 per 100 m. It reads a
  little high: in 8 trained swimmers it was about 5% above the speed they could really hold steady [11]. The best ten men
  of a 10 km open-water race held 93% of it [12]. The app cannot see the open water, a wetsuit or navigation.
- **Ride.** A model of air, rolling and climbing predicted real power with an error of 2.7 W [13], when every
  input is measured. The app has to guess the air resistance, and that matters: at 30 km/h we get about 123 W on aero
  bars, 141 W low on the bars and 169 W upright (81 kg with bike). So show a range, and correct it with real rides.
- **Run.** After 30 minutes of hard cycling, top young and elite triathletes ran 3 km about 1 to 5% slower than fresh [14].
  Most amateurs will lose more. With 4% for this example, 4:50 per km asks for a fresh 10 km in 46:28, about 22:25 on 5 km.
- **How hard on the bike:** we found no good study with a fixed share of FTP for amateurs. Common coaching numbers
  (judgement): about 90 to 95% for a sprint, 85 to 90% for Olympic, 75 to 85% for a half and 65 to 75% for a full.
- **Which sport first?** In 7 recreational triathletes, running speed was most closely linked to the total time, and
  more hard training went with less progress [15]. Too small to be a rule.

What the plan needs for this:

- **Hard days count across all sports.** Two a week in total, not two per sport. That is already so.
- **Minutes go to the biggest win.** Work out how much total time each sport can still gain, and give that one more.
- **A combined session** (ride, then run at once) every 1 to 2 weeks in the last 8 weeks. The app does not have it yet.
- **Race day:** targets per part, with the first kilometre of the run held back.

## 4. VO2max as a goal

| Finding | Rule | Grade |
|---|---|---|
| 53 trials: intervals of 2 minutes or more, at least 15 minutes of work, for 4 to 12 weeks worked best [16] | Give sets of 15 to 20 minutes of work in total | Moderate: for athletes, 15 minutes was not clearly better than less |
| 4 × 4 minutes, 3 times a week for 8 weeks: +7.2%. Easy or threshold work with the same total did less [17] | 4 × 4 min at 90 to 95% of maximum heart rate becomes a session | Moderate |
| Cyclists, 10 weeks: 30 s hard and 15 s easy gave +8.7%, long intervals +2.6% [18] | Offer both, and let the person choose | Weak, 16 people |
| 78 people: who did not improve on 1 to 3 hours a week did improve with 2 hours more [19] | No progress and well recovered? Add easy time first | Moderate |

- Three hard sessions a week, as in [17], is too much for most people here. Two is the limit in the app, one for beginners.
- Our long running intervals are now 3 to 6 × 3 minutes. With 3 or 4 of them there is under 15 minutes of work, so this
  goal needs 4 minutes, or at least 5 repeats.
- Work in blocks of 6 to 8 weeks, then test. One point up or down on a watch means nothing.
- VO2max differs per sport, so the goal needs a sport: "VO2max running".

## 5. Other goals with the same five questions

| Goal | Now | Test |
|---|---|---|
| FTP or W/kg | Best 20 minutes | 20-minute test |
| Ride a distance or climb in a time | Power needed from the same model | FTP |
| Swim 1 km in a time | Critical swim speed | 400 m and 200 m |
| Run 5 or 10 km without walking | Longest run | None |
| Marathon in a time | 10 km or half, plus weekly distance [3] | Half marathon |

## 6. The voice

"Get ready: 3 minutes hard, 2 of 5", three short beeps, and a long beep on the second.

**It is possible.** Every session in the app is already a list of steps with seconds and effort, so the timing is there.
The difficulty is the phone: in a pocket, locked, with music on.

| | Web app, one audio file | Garmin watch | Small iPhone app |
|---|---|---|---|
| Locked screen | Should work, to be tested | Yes | Yes |
| Over Spotify | Probably not: Spotify pauses | Yes, the watch vibrates | Yes, music gets softer |
| Says your real pace | No | Yes | Yes |
| Own words, any language | Yes | No | Yes |
| Cost and work | Small | Medium, and depends on others | Large, and an Apple account |

### Web app: make one audio file

- A timer in a web page is not safe on a locked phone. Web Audio is treated as background sound and gets blocked [w1].
- A normal audio player does keep playing in a home-screen app since iOS 15.4 [w1]. So we should not start sounds from a
  timer. We make **one file as long as the workout**, with silence in between. Then the phone only has to play it.
- iOS 26 has an open bug: sound can fail after the app is closed and opened again [w2]. This needs a real iPhone.
- **Tried on 27 December:** a 49-minute session became a file of 0.8 MB, and every beep was on time after compressing. That
  was made on a Mac, not in a browser. A browser needs a small extra library to compress, or the file is over 100 MB. The two samples are not in this repository, because Apple's licence for the voice is not checked yet.
- **Music:** a player normally asks for the sound alone, so other apps pause [w3]. A mode that plays on top exists, but
  people report silence with it on iOS 18 [w4]. Second mode to try: **screen on**, with softer cues over the music.
- **Pace:** a web page gets no GPS on a locked screen. The voice can say "about 4:50 per km", not "you go too fast".
- **Voice:** browsers cannot save their own voice to a file. We need recorded words, or a voice with a free licence. The voices of
  macOS are fine for a test, but check Apple's licence before sharing them.

### Garmin

- The free personal key only reads. It cannot send a workout to a watch [w5].
- intervals.icu can send planned workouts to Garmin. For pace targets the person must fill in a threshold pace there [w6].
  Garmin is tightening its rules for such apps [w7], so this can stop. Do not build only on this.
- Some watches speak workout alerts through headphones or phone, but owners report that steps are sometimes skipped [w8].

### iPhone app

Apple has a setting made for this: music gets softer during a short prompt, meant for navigation and exercise apps [w9].
This is the best result, and the most work. Only do it if the first test shows that Spotify is a must.

### What the voice can do beyond running

| When | What it says |
|---|---|
| Ride | The same intervals, with watts |
| Strength | Sets, rest, and the next exercise |
| Tests | A 5 km or 20-minute test: warm-up, start, time left, "do not start too fast" |
| Race day | Even splits as a guide: "10 minutes, you should be near 2.5 km" |
| Triathlon training | "Get off, shoes on, first 5 minutes easy" |
| Breathing and mobility | In, out, change sides |
| Swim | No voice in the water. A short list for the edge of the pool |

Rules for the voice: warn 10 seconds before, beep exactly on time, say one thing at a time, and let people choose
between only beeps, short and full. If the plan makes a session easier, the voice follows.

**Safety:** hear the traffic, so use one earbud or open headphones outside. The last words never push somebody on who feels unwell.

## 7. Proposed order

1. **Test the audio** on a real iPhone: locked, with Spotify, and after opening the app again. It decides step 4.
2. **Goal with a time** for running: what it asks, where you are, the gap, realistic or not, next milestone. **Done.**
3. **Test sessions** in the plan: 5 km (**done**), 20 minutes, 400 and 200 m. Without them step 2 works with weak numbers.
4. **The voice** in the web app, for every session with steps.
5. **VO2max goal**, with 4 × 4 minutes.
6. **Triathlon goal:** time budget, combined session, minutes per sport.
7. Watch or iPhone app, only if step 1 or real use shows the need.

### Also found

The run threshold comes from the best 400 m, 800 m and 5 km. If those were not all-out, it is too slow, and so are all
paces. The app already warns about it. A test session solves it.

## Sources

From PubMed. [3] and [4] were read in full, the others as abstracts. Mixed results are shown as they are.

1. [Speed at VO2max and 5 km, 2006](https://doi.org/10.1080/02640410500457208)
2. [Garmin Forerunner 265, VO2max and race times, 2026](https://doi.org/10.1080/03091902.2026.2741912)
3. [Race times in 2,303 recreational runners, 2016](https://doi.org/10.1186/s13102-016-0052-y)
4. [Running performance from big data, 2020](https://doi.org/10.1038/s41467-020-18737-6)
5. [Strength training for runners, meta-analysis, 2024](https://doi.org/10.1007/s40279-024-02018-z)
6. [Pacing on 5 km, 2006](https://doi.org/10.1519/R-19275.1)
7. [Two ways to set training paces, 2023](https://doi.org/10.1519/JSC.0000000000004452)
8. [Uphill intervals, 2013](https://doi.org/10.1123/ijspp.8.6.639)
9. [Intervals and strength in trained runners, 2024](https://doi.org/10.1080/02640414.2024.2364425)
10. [Four weeks of intervals and 5 km pacing, 2017](https://doi.org/10.1590/1414-431X20176335)
11. [Critical swim speed, 2005](https://doi.org/10.1055/s-2004-821227)
12. [Critical swim speed in open water, 2025](https://doi.org/10.3390/jfmk10030302)
13. [Model for road cycling power, 1998](https://doi.org/10.1123/jab.14.3.276)
14. [Running after cycling, two seasons, 2012](https://doi.org/10.1519/JSC.0b013e31823a3c6b)
15. [Recreational triathletes before a race, 2022](https://doi.org/10.1556/2060.2022.00181)
16. [Interval formats and VO2max, meta-analysis, 2019](https://doi.org/10.1016/j.jsams.2019.01.013)
17. [4 × 4 minutes against easier training, 2007](https://doi.org/10.1249/mss.0b013e3180304570)
18. [Short against long intervals, cyclists, 2015](https://doi.org/10.1111/sms.12165)
19. [More training for people who do not improve, 2017](https://doi.org/10.1113/JP273480)

Technical, mostly bug reports, blogs and forums:

- [w1] [WebKit bug 198277, sound in home-screen apps](https://bugs.webkit.org/show_bug.cgi?id=198277)
- [w2] [WebKit bug 295518, iOS 26](https://bugs.webkit.org/show_bug.cgi?id=295518)
- [w3] [W3C Audio Session, draft](https://www.w3.org/TR/audio-session/)
- [w4] [WebKit bug 264473, playing on top of other apps](https://bugs.webkit.org/show_bug.cgi?id=264473)
- [w5] [The5kRunner on the Garmin personal key, October 2026](https://the5krunner.com/2026/10/22/garmin-personal-api/)
- [w6] [intervals.icu forum, pace targets, July 2026](https://forum.intervals.icu/t/pace-targets-lost-in-garmin-export-for-api-created-running-workouts-steps-arrive-on-watch-as-no-target-parsed-correctly-in-workout-doc/130706)
- [w7] [The5kRunner on Garmin and other apps, October 2026](https://the5krunner.com/2026/10/14/garmin-api-intervals-third-party-apps/)
- [w8] [Garmin forum, audio prompts](https://forums.garmin.com/sports-fitness/running-multisport/f/forerunner-955-series/426059/audio-prompts-during-structured-workout)
- [w9] [Apple, making other sound softer](https://developer.apple.com/documentation/avfaudio/avaudiosession/categoryoptions-swift.struct/duckothers)

[vdot]: https://the5krunner.com/tools/running-calculators/vdot-calculator/
