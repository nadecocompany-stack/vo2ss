# Checking the claims about the training plan and goals

Checked on 27 December 2026. It covers the texts under "Your plan and your goal" in `web/research.js` and the rules behind them
in `plan.py`, `target.py`, `library.py`, `TRAINING_PLAN.md` and `GOALS.md`.

**How to read this.** "Full" means methods, results tables and limits were read. "Partly" means only some of those parts.
"Abstract" means only the summary, because no free full text was found or it could not be fetched. Numbers come from the
texts themselves. Several records and abstracts came from PubMed; every paper has its DOI link. "SMD" or "ES" is an effect
in standard deviations: about 0.2 is small, 0.5 medium, 0.8 large. In brackets is the 95% confidence interval.

## In one table

| # | Claim | Verdict | Grade | App says now |
|---|---|---|---|---|
| 1 | Taper: 41 to 60% less, up to 21 days | Holds with other words | Moderate | Strong |
| 2 | Strength makes runners and cyclists faster | Holds with other words; no promise on injuries holds | Weak for race times | Moderate |
| 3 | 3% in 6 weeks realistic, 5% ambitious | Not proven; the long-range sum is likely too high | Judgement | Judgement |
| 4 | Riegel good to half marathon, marathon too fast | Holds with other words | Moderate | Moderate |
| 5 | More running goes with faster times | Holds as a link only | Moderate | Moderate |
| 6 | No interval format is clearly best | Holds with other words; the cited review cannot show it | Weak | (list of own choices) |
| 7 | 10%, 65% week, half long, quarter hard | Not proven (only the single-run 10% has data) | Judgement | Judgement |
| 8 | Test every 35 days, none in last 14 days | Not proven | Judgement | Judgement |

## 1. Less training before a race

**Verdict: holds with other words.** Easing off helps a little. That 41 to 60% is the best amount is not shown.

**Main source.** Wang et al. 2023, [10.1371/journal.pone.0282838](https://doi.org/10.1371/journal.pone.0282838). Full.
Meta-analysis, 14 studies, 174 trained athletes of 17 to 32, mostly men, running and cycling.

- Time trial, before against after the taper: SMD -0.45 (-0.68 to -0.23). Against a control group: -0.73 (-1.25 to -0.21).
  Negative means faster. Section "Time trial performance".
- Table 2, by length: up to 7 days -0.36 (-0.63 to -0.08, 105 people); 8 to 14 days -1.47 (-2.75 to -0.19, 18 people);
  15 to 21 days -0.78 (-1.43 to -0.14, 28 people); 22 days or more 0.69 (-0.22 to 1.60, 10 people).
- Table 2, by volume cut: up to 20% -0.25; 21 to 40% -0.45; 41 to 60% -0.77 (-1.23 to -0.30); 60% or more -0.21. The
  groups do not differ significantly (p = 0.32).
- Table 2: keeping intensity -0.55, lowering it 0.25 (p between = 0.10). Keeping the number of days -0.53, fewer days
  -0.32 (p between = 0.42).

**Weak points.** Study quality only 5 to 6 of 10 (PEDro). No rating of certainty and no preregistration found. Small
groups. The text and the table disagree on the result for fewer training days. **No swimming study is in the list, and no
results per sport are given.** Chinese public project funding.

**Other papers.**

- Smyth and Lawlor 2021, [10.3389/fspor.2021.735220](https://doi.org/10.3389/fspor.2021.735220). Full. 158,117
  recreational marathon runners (Strava data, observational, volume only). A strict 3-week taper went with a median 5 min
  32 s (2.6%) faster finish than a minimal one. **Agrees**, and suggests up to 3 weeks for a marathon. It cannot show cause.
- Bosquet et al. 2007, [10.1249/mss.0b013e31806010e0](https://doi.org/10.1249/mss.0b013e31806010e0). Abstract. 27 studies in
  competitive athletes: best was 2 weeks with 41 to 60% less and the same intensity (ES 0.72 for that volume band).
  **Agrees.**
- Against: a taper study in 15 cyclists, [10.14814/phy2.70302](https://doi.org/10.14814/phy2.70302) (2025, partly), found no
  difference at the end in peak power, VO2max or sprint. In 26 elite swimmers
  ([10.3389/fspor.2024.1353817](https://doi.org/10.3389/fspor.2024.1353817), abstract) the result depended on how tired they were
  before: +1.80% after being very tired, -0.49% after overreaching.

**Grade: moderate.** Two meta-analyses and one very large data set point the same way, but the trials are small, of modest
quality and mostly in trained athletes.

**Text for the app.**

- Found: "14 small studies of trained runners and cyclists: much less training for one to three weeks, with the same hard
  work and days, made them a bit faster."
- In the app: "The plan eases off in the last 7 to 14 days and keeps the hard sessions. The exact days are our choice."

**Rule: keep.** 7 to 14 days and a cut that grows from 35% to 65% fit the data. Do not present 41 to 60% as proven best.
Because hard sessions keep at least 40 minutes, the real weekly cut is smaller than the factor suggests (not measured
here). Up to 3 weeks before a marathon would be a defensible choice, not a needed one.

## 2. Strength training

**Verdict: holds with other words.** Heavy strength work can make runners and cyclists a bit faster. The proof is thinner
than "made them faster" sounds. "No promise of fewer injuries" holds.

**Running, main source.** Llanos-Lagos et al. 2024,
[10.1007/s40279-024-02018-z](https://doi.org/10.1007/s40279-024-02018-z). Full. 38 studies, 894 runners (651 men, 243 women),
17 to 40 years; registered before analysis; no funding.

- Heavy loads (80% of the one-repetition maximum or more): race performance ES -0.469 (-0.872 to -0.066), p = 0.029, 8
  studies, 72 against 65 people, moderate certainty (Table 4), mean length 8.1 weeks.
- Heavy plus jumps: -1.035 (-1.967 to -0.103), very low certainty. Jumps alone: -0.210 (-0.433 to 0.014), not significant.
- No change in VO2max or threshold. Studies ran 6 to 40 weeks, 1 to 4 sessions a week; neither explained the differences.
- Table 2, heavy programmes: mostly 2 to 3 a week, 6 to 14 weeks, 3 to 5 leg exercises, 2 to 5 sets of 3 to 10 at 75 to 93%,
  2 to 5 minutes rest.

**Cycling, main source.** Llanos-Lagos et al.,
[10.1007/s00421-025-05883-2](https://doi.org/10.1007/s00421-025-05883-2). Full. **Same research group as the running review,
so not independent of it.** 17 studies, 262 cyclists (60 women): performance ES 0.463 (0.109 to 0.817), low certainty, mean
study quality 5.5 of 10. The protocol was registered after the analysis. About 2 a week, roughly 4 exercises at about 84%,
for at least 8 weeks is advised; 1 a week is said to maintain. Several performance trials come from one Norwegian group. The
interval printed for efficiency has the wrong sign, and the paper is unclear whether strength was added or replaced riding.

**Other papers.**

- Eihara et al. 2022, [10.1186/s40798-022-00511-1](https://doi.org/10.1186/s40798-022-00511-1). Partly. 22 running studies,
  Japanese group. Heavy lifting on time trial g = -0.24 with an interval that crosses zero; jumps -0.17 (-0.27 to -0.06);
  economy with heavy lifting -0.32 (-0.55 to -0.10). Heavier (90% or more) and 10 to 14 weeks did more. **Partly against:**
  better economy, unclear race time.
- Blagrove et al. 2018, [10.1007/s40279-017-0835-7](https://doi.org/10.1007/s40279-017-0835-7). Partly. 24 running studies:
  economy 2 to 8% better, time trial often but not always better; 2 to 3 sessions a week. **Agrees.**
- Eihara et al. 2024, [10.1002/ejsc.12197](https://doi.org/10.1002/ejsc.12197). Partly. 20 middle-aged recreational runners,
  twice a week for 10 weeks: economy +2.0%, 5 km time unchanged. **Against** for race time.
- Aagaard et al. 2011, [10.1111/j.1600-0838.2010.01283.x](https://doi.org/10.1111/j.1600-0838.2010.01283.x). Abstract. 14
  young elite cyclists, 16 weeks: 45-minute performance +8% with strength, not without. **Agrees.**
- Levin et al. 2009, [10.1519/JSC.0b013e3181b990c2](https://doi.org/10.1519/JSC.0b013e3181b990c2). Abstract. 14 cyclists,
  3 a week for 6 weeks: no gain in 30 km time trial, last sprint worse. **Against.**
- Bastiaans et al. 2001, [10.1007/s004210100507](https://doi.org/10.1007/s004210100507). Abstract. 14 cyclists, 9 weeks,
  explosive strength replacing part of riding: no difference in time trial after 9 weeks. **Against.**

**Does strength training prevent running injuries? Not proven.**

- Wu et al. 2024, [10.1007/s40279-024-01993-7](https://doi.org/10.1007/s40279-024-01993-7). Partly. 9 trials, 1,904 runners.
  Injury risk (log risk ratio) -0.21 (-0.46 to 0.047), p = 0.11. In 3 supervised trials, looked at afterwards, -0.77 (-1.18
  to -0.37). 7 of 9 trials had a high risk of bias.
- Leppänen et al. 2024, [10.1136/bjsports-2023-107926](https://doi.org/10.1136/bjsports-2023-107926). Full (accepted
  version). 325 new runners, 24 weeks, hip and core work led by a physiotherapist against stretching: leg injuries hazard
  ratio 0.66 (0.45 to 0.97). An ankle and foot programme did not help and had more acute injuries.
- Toresdahl et al. 2020, [10.1177/1941738119877180](https://doi.org/10.1177/1941738119877180). Abstract. 720 first-time
  marathon runners on their own, 10 minutes 3 times a week: serious overuse injury 7.1% against 7.3%.

So supervised hip and core work may help new runners; a self-run programme did not. That is not the app's session.

**Grade: weak** for faster race times (small studies, mixed results, low certainty for cycling). Running economy is better
supported (moderate).

**Is the app's session like the studies?** Partly. It is whole body, 20 to 40 minutes, 2 or 3 sets of 5 to 10 with 2
repetitions in reserve. That is probably heavy enough (our estimate). The studies used mostly legs, often more sets and long
rests, added load over many weeks and sometimes jumps. Upper-body work was not studied for race times, and 20 minutes is
tight for heavy lifting.

**Text for the app.**

- Found: "On average, heavy leg training made runners and cyclists a bit faster, without raising VO2max. Studies are small,
  and some found no gain."
- In the app: "Strength comes twice a week. Expect at least eight weeks before it helps, and no promise of fewer injuries."

**Rule: keep twice a week; change the session.** Put heavy legs first (squat, one-leg press or lunge, hinge, calf raise), 3
or 4 sets, add weight over time, and keep upper body as an extra. "Eight weeks" rests on the cycling review's advice, so it
is partly our judgement.

## 3. How much faster in how many weeks

**Verdict: not proven.** The 6-week limits are reasonable guesses. Carrying them on for up to a year is not supported.

**Main source.** Figueiredo et al. 2023, [10.1519/JSC.0000000000004452](https://doi.org/10.1519/JSC.0000000000004452).
**Abstract only; no free copy.** 22 recreational men, 5 weeks, two training groups and no control: 5 km 5.1% and 6.8% faster
(each with a spread of 3.0).

**Other papers.** All agree that gains happen; the size differs widely.

| Paper | People and length | Result | Read |
|---|---|---|---|
| Figueiredo 2023, same group, [10.1080/02640414.2023.2191082](https://doi.org/10.1080/02640414.2023.2191082) | 36 men, 5 weeks | 5 km 6.0 to 12.8% faster, no control | Abstract |
| Nuuttila 2022, [10.1249/MSS.0000000000002968](https://doi.org/10.1249/MSS.0000000000002968) | 30 runners, 12 weeks | 10 km 2.9% (fixed plan) and 6.2% (adjusted plan) | Full |
| Muñoz 2014, [10.1123/ijspp.2012-0350](https://doi.org/10.1123/ijspp.2012-0350) | 30 runners, 10 weeks | 10 km 5.0% and 3.6% | Abstract |
| Carnes 2019, [10.1123/ijspp.2018-0040](https://doi.org/10.1123/ijspp.2018-0040) | 21 runners, 12 weeks | 5 km 6.2% and 5.5% | Abstract |
| Eihara 2024, [10.1002/ejsc.12197](https://doi.org/10.1002/ejsc.12197) | 20 runners, 10 weeks, strength added | 5 km unchanged | Partly |
| Rosenblat 2021, [10.1007/s40279-021-01457-2](https://doi.org/10.1007/s40279-021-01457-2) | 29 interval studies, meta-analysis | Trained about 2%, less trained up to 6% | Abstract |

**Long-term data.**

- Stevinson and Hickson 2014, [10.1093/pubmed/fdt082](https://doi.org/10.1093/pubmed/fdt082). Abstract. 7,308 parkrun
  runners: 5 km improved 10.2% since joining on average, 15.8% for those who did not run before; over different lengths of
  time.
- Gilburn 2023, [10.3390/ijerph20043602](https://doi.org/10.3390/ijerph20043602). Partly. Over 1.5 million Scottish parkrun
  results: people get faster with more runs. No usable percentage per year.
- We found no study that follows recreational runners for a year towards a goal time, and no meta-analysis of percent gained.

**What the code does over long periods** (`target.py`, computed from the rule): "realistic" adds up to 9.2% over 26 weeks and
15.0% over 52; "ambitious" to 23.9% over 52. A 30:00 runner is told 25:30 is realistic in a year, an 18:00 runner 15:18. The
parkrun average of 10.2% and the smaller gains of trained runners make this too high for many people.

**Grade: judgement.** Small, short trials, mostly young men, without untrained controls, with a large spread between people.

**Text for the app.**

- Found: "Short studies of recreational runners found 5 or 10 km gains from nothing to over 10%, mostly without a comparison
  group. No study followed a goal for a year."
- In the app: "3% in six weeks is called realistic, 5% ambitious. These limits are our own choice, and long goals are even
  less certain."

The `GAIN` text in `target.py` ("0 to 7% on 5 km") fits the studies it names, but one group reported up to 12.8%.

**Rule: keep the 6-week numbers, change the long sum.** Stop adding after about 26 weeks, or cap "realistic" near 10% and
"ambitious" near 15% in total. Consider smaller numbers for fast runners (for example, two thirds for a 5 km under 20
minutes). Both changes are judgement; the data only say the direction.

## 4. From one race to another

**Verdict: holds with other words.** "Well up to a half marathon" is true on average, not for each runner.

**Main source.** Vickers and Vertosick 2016,
[10.1186/s13102-016-0052-y](https://doi.org/10.1186/s13102-016-0052-y). Full. Online survey of 2,303 recreational runners,
self-reported times.

- Riegel's formula matched on average for 10 km and half marathon (calibration, p = 0.9 and 0.3; plots in the supplement, not
  read) and not for the marathon (p < 0.0001).
- Marathon check in 156 runners (Table 4): the typical (median) finish was 10:09 slower than predicted; for a quarter it was
  19:47 or more. So about half were at least 10 minutes off.
- Weak points: readers of one web article, own reports, small marathon check group. US public funding, no conflicts.

**Other papers.**

- Blythe and Király 2016, [10.1371/journal.pone.0157257](https://doi.org/10.1371/journal.pone.0157257). Partly (results).
  164,746 British runners, official results. Riegel was clearly less accurate than a model that allows each runner their own
  curve: error in log time 0.098 against 0.052, about 10% against 5% (Table 2, includes sprints, so hard on Riegel). Among
  the fastest quarter 0.068. **Agrees that one formula misses individuals.**
- Valencia marathon study 2026, [10.3389/fphys.2025.1718298](https://doi.org/10.3389/fphys.2025.1718298). Full. 8,261 runners
  who ran the half and, six weeks later, the marathon. Daniels' VDOT, **the formula family the app uses**, missed by 7.9% on
  average, their own equation by 5.7%. VDOT was better for fast runners and worse for slower ones (10.4% under 5 hours,
  14.4% under 5:30). **Agrees.**
- Emig and Peltonen 2020, [10.1038/s41467-020-18737-6](https://doi.org/10.1038/s41467-020-18737-6). Full. Watch data: a model
  fitted per runner predicted race times with 2.0% mean error, and the marathon from shorter races within about 10%.

**The app uses Daniels and Gilbert, not Riegel.** We computed both for 5 km times of 20 to 30 minutes. The survey tested
Riegel with exponent 1.07; the app predicts **faster** times than that: 1.3 to 1.6% for the half marathon and 2.4 to 3.5%
(about 5 to 10 minutes) for the marathon. So the warning about the marathon applies to the app at least as much. From a 1:40
half marathon the app gives 3:28, Riegel 1.07 gives 3:30, and the Valencia equation 3:42 for men and 3:36 for women (one
fast, flat course).

**Grade: moderate.** Large data sets agree; the main one is a self-report survey.

**Text for the app.**

- Found: "2,303 runners: one race predicted another well on average up to a half marathon. Half ran a marathon at least 10
  minutes slower than predicted."
- In the app: "Your best hard run says where you stand. A marathon usually takes longer than predicted, often ten minutes or
  more."

**Rule: keep the formula up to the half marathon.** For a marathon, show the slower time too, or at least the "ten minutes or
more" warning with its number.

## 5. More running and faster times

**Verdict: holds as a link.** It does not prove that adding kilometres makes a given runner faster.

**Main sources.** Vickers 2016 (above, full): weekly distance, tempo runs and intervals each went with faster times. Emig
2020 (above, full): about 19,000 people and 21,605 training seasons; speed at maximal aerobic power rose roughly in a line
with total training distance, levelling off a little. The authors say the direction of cause is not clear.

**Other papers.**

- Fokkema et al. 2020, [10.1111/sms.13725](https://doi.org/10.1111/sms.13725). Partly. 556 half and 441 full marathon runners:
  over 32 km a week (half) or over 65 km (marathon) went with faster times. **Agrees.**
- Doherty et al. 2020, [10.1016/j.jsams.2019.09.013](https://doi.org/10.1016/j.jsams.2019.09.013). Abstract. Meta-regression,
  85 studies: more distance and runs went with faster marathons. **Agrees.**
- Montero and Lundby 2017, [10.1113/JP273480](https://doi.org/10.1113/JP273480). Abstract. 78 healthy adults, 1 to 5 hours a
  week: more hours raised fitness in more people. An experiment, but not in runners. A correction was published in 2018
  (not read).
- Against: Enoksen et al. 2011, [10.1519/JSC.0b013e3181cc2291](https://doi.org/10.1519/JSC.0b013e3181cc2291). Abstract. 26
  well-trained middle-distance runners, 10 weeks: 70 km a week of easy running was not better than 50 km with more hard work.

**Grade: moderate.** A very consistent link in large data sets; little experimental proof in runners.

**Text for the app.**

- Found: "In large studies, people who run more race faster. That is a link, not proof that extra kilometres will make you
  faster."
- In the app: "The plan builds up your weekly running slowly. How much faster that makes you, we cannot say."

**Rule: keep.** `MORE_RUNNING` in `target.py` already says "a link, not proof".

## 6. Which intervals

**The two sources do not really disagree, because they measure different things.**

- The 2026 review, [10.1186/s13102-026-01891-7](https://doi.org/10.1186/s13102-026-01891-7) (full; 19 studies, 240 athletes),
  measured **only the time spent near VO2max during one session**. It did not measure whether anyone got fitter or faster. No
  format differed clearly from long intervals, certainty was very low, and 1:1 intervals (such as 30 seconds hard, 30 easy)
  ranked last. It cannot carry "no format is best" for training results.
- Wen et al. 2019, [10.1016/j.jsams.2019.01.013](https://doi.org/10.1016/j.jsams.2019.01.013) (full, free accepted version;
  53 trials, 1,514 adults), measured VO2max after weeks of training. Its advice (bouts of 2 minutes or more, 15 minutes or
  more of work, 4 to 12 weeks) comes from which subgroups were significant, not from a direct test between them. In athletes
  (Table 1): long bouts SMD 0.79 (0.05 to 1.53), middle bouts 1.01 (0.22 to 1.80); 15 minutes or more 0.90 (0.16 to 1.64),
  5 to 15 minutes 0.79 (0.35 to 1.23). So "at least 15 minutes is best" is **not shown for athletes**.

**Verdict.** "No format is clearly best" for race times holds, on other evidence. "Long bouts and 15 minutes are best for
VO2max" holds as advice, not as proof.

**Other papers.**

- Rosenblat et al. 2020, [10.1007/s40279-020-01264-1](https://doi.org/10.1007/s40279-020-01264-1). Abstract. Time trial: no
  difference between high-intensity and sprint intervals overall; bouts of 4 minutes or more 2% better than sprints.
- Rosenblat et al. 2021 (abstract): the time-trial gain depended on bout length, not on intensity.
- Wiesinger et al. 2025, [10.3389/fphys.2024.1486526](https://doi.org/10.3389/fphys.2024.1486526). Partly. 34 studies in
  highly trained athletes: more sprint-like work did less for VO2max (-2.6%); for time trials the format made no clear
  difference. **Agrees with both, in part.**
- Seiler et al. 2013, [10.1111/j.1600-0838.2011.01351.x](https://doi.org/10.1111/j.1600-0838.2011.01351.x). Abstract. 35
  cyclists: 4 x 8 minutes did more than 4 x 4 or 4 x 16.
- Rønnestad et al. 2015, [10.1111/sms.12165](https://doi.org/10.1111/sms.12165). Abstract. 16 cyclists: short intervals did
  more than long ones. **Against "long is best".**

**Grade: weak.** Small trials, mixed winners, very low certainty in the only network review of formats.

**Text for the app.**

- Found: "For VO2max, hard bouts of two minutes or more work well, and short ones can too. For race times, no format is
  proven best."
- In the app: "Interval days mix longer and shorter bouts. The longer ones are the safer choice for raising VO2max."

**Rule: keep both kinds; fix the reason.** The note at the top of `library.py` cites the 2026 review as showing that no format
is better; it should cite training studies instead. In `GOALS.md` the 15-minute line is graded "Strong"; make it moderate at
most. Three or four 3-minute bouts give 9 to 12 minutes of work, so favour 5 or 6 where the time allows.

## 7. How fast to build up

**Verdict: not proven**, except that very long single runs compared with recent ones go with more injuries.

**Weekly +10%.**

- Buist et al. 2008, [10.1177/0363546507307505](https://doi.org/10.1177/0363546507307505). Abstract. Trial, 532 new runners:
  a 13-week plan using the 10% rule gave 20.8% injured, a standard 8-week plan 20.3%. **Against** the rule as protection.
- Schuster Brandt Frandsen et al. 2025, [10.1136/bjsports-2024-109380](https://doi.org/10.1136/bjsports-2024-109380). Full.
  5,205 runners, 18 months, watch data. Week-to-week increases were **not** linked to more overuse injuries (Table 3).
- Damsted et al. 2018, [PMC6253751](https://pmc.ncbi.nlm.nih.gov/articles/PMC6253751/). Abstract. Review: very limited proof;
  over 30% more went with more injuries in one study (not significant), 24% against 10% did not differ in another.

**A single run over 10% longer than the longest of the past 30 days** (same 2025 study, main table): hazard ratio 1.64 (1.31
to 2.05) for 10 to 30% longer, 1.52 for 30 to 100%, 2.28 for more than double. Observational, self-reported injuries,
runners with Garmin watches. The app's rule matches this. Grade moderate.

**Easier week of 65% after three.** No trial in endurance athletes found.

- Bell et al. 2023, [10.1186/s40798-023-00633-0](https://doi.org/10.1186/s40798-023-00633-0). Partly. Expert agreement in
  strength and physique sports only.
- Coleman et al. 2024, [10.7717/peerj.16777](https://doi.org/10.7717/peerj.16777). Abstract. Strength trial, 39 people: a full
  week off halfway gave less strength gain. A full week off is not a 65% week.
- Walther et al. 2026, [10.1123/ijspp.2025-0552](https://doi.org/10.1123/ijspp.2025-0552). Abstract. 20 junior skiers: a heavy
  week followed by lighter weeks was no better than even training.

**Long session up to half of the week.** No study of the share found. Fokkema 2020 found no link between the longest run and
injuries. In its marathon runners a longest run under 25 km went with a 13.4 minute slower finish (5.3 to 21.6) than 30 to
35 km. The app's 135 minutes before a marathon is under 25 km for anyone whose easy pace is slower than 5:24 per km. This is
a link, and slower runners run shorter; it is not proof that longer is better for them.

**At most a quarter hard.** No study tests this number.

- Esteve-Lanao et al. 2007, [10.1519/R-19725.1](https://doi.org/10.1519/R-19725.1). Abstract. 12 runners, 5 months: about 80%
  easy beat about 67% easy.
- Silva Oliveira et al. 2024, [10.1007/s40279-024-02034-z](https://doi.org/10.1007/s40279-024-02034-z). Partly. 17 studies:
  mostly-easy "polarised" training was a little better for VO2peak, not for time trials.
- Rosenblat et al. 2025, [10.1007/s40279-024-02149-3](https://doi.org/10.1007/s40279-024-02149-3). Abstract. Individual data,
  348 athletes: no clear difference between intensity mixes.

These studies count time in heart-rate zones; the app counts whole hard sessions. They are not the same measure.

**Grade: judgement.**

**Text for the app.**

- Found: "No study proves a weekly 10% limit or an easier fourth week. One large study linked injuries to single runs over 10%
  longer than your recent longest."
- In the app: "Training grows slowly, with an easier week after three, and stays mostly easy. These limits are our own careful
  choice."

**Rule: keep.** They are cautious. Do not say the weekly 10% or the easier week prevents injury.

## 8. When to test

**Verdict: not proven.** We found no study that compares how often to test, or that shows a test in the last 14 days harms.

**What can be said.**

- Laursen et al. 2007, [10.1249/mss.0b013e31806010f5](https://doi.org/10.1249/mss.0b013e31806010f5). Abstract. 8 trained men:
  a repeated 5 km time trial on a treadmill varied by 2.0% (typical error).
- Hopkins and Hewson 2001, [10.1097/00005768-200109000-00023](https://doi.org/10.1097/00005768-200109000-00023). Abstract.
  Race to race, the faster quarter of men varied 1.2 to 1.9% in road and cross-country races; slower runners more.

So a change of 1 or 2% between two tests may be chance, and the hoped-for 3% in six weeks is not far above it. On the last
two weeks: the taper studies keep hard work in, so one short effort is not clearly harmful; an all-out 5 km is close to a
race. Leaving it out is a sensible choice.

**Grade: judgement.**

**Text for the app.**

- Found: "No study says how often to test. The same runner's 5 km easily differs by 1 or 2% between tries, so small changes
  mean little."
- In the app: "A 5 km test about every five weeks, none in the last two weeks before a race. This is our own choice."

**Rule: keep.** Consider calling a change under about 2% "no clear change" (judgement).

## Also noticed

Not changed here.

- `TRAINING_PLAN.md` says the long ride before a long race grows to 4.5 hours. In the code `MINUTES["ride"]["long"]` in
  `advice.py` caps it at 240 minutes. Seen by reading, not run.
- `library.py` cites the 2026 interval review for something it did not measure (claim 6).

## What could not be verified

- No free full text: Figueiredo 2023 (the main source of claim 3), Bosquet 2007, Stevinson 2014, Doherty 2020, Buist 2008 (the
  repository page did not serve the file), Rosenblat 2021 (same).
- Taper in swimmers and results per sport: not found in any free meta-analysis.
- The Vickers calibration plots are in a supplement that was not read.
- The corrections to Montero 2017 were not read. OpenAlex showed no retraction for the papers checked there; not every paper
  in this file was checked.
- No search found testing-frequency trials, endurance deload trials, or a study of the long session's share of the week.
  Searches were not exhaustive; "no study found" does not mean none exists.
- The comparisons of the app's formula with Riegel, and the long-range percentages, are our own calculations.

## All papers

Full: Wang 2023; Smyth and Lawlor 2021; Llanos-Lagos 2024 (running); Llanos-Lagos (cycling); Leppänen 2024; Nuuttila 2022;
Vickers 2016; Valencia 2026; Emig 2020; 2026 interval review; Wen 2019; Schuster Brandt Frandsen 2025.

Partly: Wu 2024; Blythe 2016; the cyclist taper study 2025; Eihara 2022; Eihara 2024; Blagrove 2018; Gilburn 2023; Fokkema 2020; Wiesinger 2025;
Bell 2023; Silva Oliveira 2024.

Abstract only: Bosquet 2007; swimmer taper 2024; Aagaard 2011; Levin 2009; Bastiaans 2001; Toresdahl 2020; Figueiredo 2023
(both); Muñoz 2014; Carnes 2019; Rosenblat 2020, 2021 and 2025; Stevinson 2014; Doherty 2020; Montero 2017; Enoksen 2011;
Seiler 2013; Rønnestad 2015; Buist 2008; Damsted 2018; Coleman 2024; Walther 2026; Esteve-Lanao 2007; Laursen 2007; Hopkins
2001.
