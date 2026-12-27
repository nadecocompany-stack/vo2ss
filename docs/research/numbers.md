# Research check: the numbers the app calculates

Checked on 27 December 2026. It covers the claims under "Your numbers" in `web/research.js`
and the rules behind them in `src/vo2ss/physiology.py`, `src/vo2ss/metrics.py` and
`docs/METRICS.md`.

"Full text" means methods, results and limits were read, in the published version or a legal
free author version. "Abstract only" means exactly that, and no more should be read into it.
"Own calculation" is arithmetic done here, not a number from a paper. A number of records and
full texts came through PubMed; every paper has its DOI link.

## Summary

| # | Claim | Verdict | Grade |
|---|---|---|---|
| 1 | FTP = 95% of best 20 minutes | Holds with other words | Weak |
| 2 | Run threshold = critical speed from 400 m, 800 m, 5 km | Holds with other words | Moderate |
| 3 | Hill correction with the Minetti curve | Holds with other words (downhill too cheap) | Weak |
| 4 | Maximum heart rate = 208 − 0.7 × age | Holds, on average | Strong for the average, weak for one person |
| 5 | VO2max from 5 minutes of riding or a 5 km run | Not proven | Weak |
| 6 | Fitness 42 days, fatigue 7 days | Not proven | Judgement |
| 7 | Threshold heart rate 88%; one hour at threshold = 100 | Holds with other words | Weak / judgement |
| 8 | Easy below 76% power, 89% heart rate, 87% speed | Power and heart rate hold; speed is probably too high | Weak |

---

## 1. FTP is 95% of the best 20 minutes

**Verdict:** holds with other words. It is a fair group estimate. It is not the same as
critical power or as the maximal lactate steady state (MLSS), and it is not "one-hour power".

**Main source:** Karsten et al. 2021, [10.3389/fphys.2020.613151](https://doi.org/10.3389/fphys.2020.613151).
Full text (PMC7862708).

- 17 moderately trained cyclists and triathletes; three lab visits (a ramp test, then the two
  methods in random order). Critical power (CP) from 12, 7 and 3 minute trials; FTP from one
  20 minute trial after a short easy warm-up (not the classic FTP warm-up).
- CP 256 ± 50 W, FTP 249 ± 44 W. CP minus FTP 7 ± 13 W, 95% limits of agreement −19 to
  +33 W; typical error 13 W; r = 0.97 (Results, Figure 1B). The authors say the two should
  not be swapped for each other.
- Weak points: small; no practice trial (riders had done time trials before); the discussion quotes other limits (±24 W, bias
  −12 W) than the results; the app uses efforts from training, not a planned all-out test.
  No conflicts declared.
- The app's sentence "up to 19 watts too high or 33 too low" is wrong: these are 95% limits,
  so about 1 rider in 20 falls outside them.

**Other papers**

| Paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| Inglis 2020, [10.1123/ijspp.2019-0214](https://doi.org/10.1123/ijspp.2019-0214) | Full (accepted manuscript) | 18 trained (12 M, 6 F) | MLSS was 93 ± 5% of 95%-FTP (88.5% of 20-minute power); FTP too high by 17 W on average. After 7 months MLSS rose 12 ± 8 W (10 people), FTP did not | No, against MLSS |
| Wong 2023, [10.1080/02640414.2023.2176045](https://doi.org/10.1080/02640414.2023.2176045) | Full | 13 cyclists (11 M, 2 F) | Time to failure at FTP 33.7 ± 7.6 min; only 7 of 13 reached 40 min (the test stopped there) | No, against "one hour" |
| Sitko 2022, [10.1016/j.jsams.2022.06.007](https://doi.org/10.1016/j.jsams.2022.06.007) | Full | 87 cyclists | Median time at FTP 44 min (35–53); recreational 35, trained 42, well trained 47, professional 51 (Table 2) | No, against "one hour" |
| Borszcz 2018, [10.1055/s-0044-101546](https://doi.org/10.1055/s-0044-101546) | Full | 23 trained men | Time at FTP 50.9 ± 15.7 min; 60 minute power minus 95%-FTP −4 W (−40 to +32) | Partly |
| Borszcz 2019, [10.1123/ijspp.2018-0572](https://doi.org/10.1123/ijspp.2018-0572) | Abstract only | 15 cyclists | FTP against MLSS 1.4 ± 9.2% | Yes on average |
| Valenzuela 2018, [10.1123/ijspp.2018-0008](https://doi.org/10.1123/ijspp.2018-0008) | Abstract only | 20 male cyclists | FTP 240 W against lactate threshold 246 W; recreational riders' FTP was lower than their threshold | Partly; depends on fitness |
| Lillo-Beviá 2022, [10.1519/JSC.0000000000003403](https://doi.org/10.1519/JSC.0000000000003403) | Abstract only | 11 men | 95% of 20-minute power 12 ± 7 W above MLSS | No, against MLSS |
| Galán-Rioja 2020, [10.1007/s40279-020-01314-8](https://doi.org/10.1007/s40279-020-01314-8) | Full (submitted version); letters about it not read | 9 studies, 104 people | CP about 11% above MLSS | CP and MLSS differ |
| Jones 2019, [10.14814/phy2.14098](https://doi.org/10.14814/phy2.14098) | Full (review); comments not read | Review | CP about 7% above MLSS on average; CP can be held about 20–30 min at most; "FTP = one-hour steady state" is a misconception | CP and MLSS differ |
| Pallarés 2020, [10.1139/apnm-2019-0637](https://doi.org/10.1139/apnm-2019-0637) | Abstract only | 14 trained | CP 2% below MLSS; MLSS held 76 ± 14 min | Against the two above |

**Grade:** weak. Several small studies that do not agree on how FTP sits next to CP and MLSS.

**Text for the app**

- Found: "In 17 cyclists this was close to critical power on average, but some riders differed
  by 30 watts. In 87 others, riders held FTP about 44 minutes."
- In the app: "Your FTP is 95% of your best 20 minutes, or your best hour if higher, from 90
  days. It is an estimate. What you enter yourself wins."

**Rule:** keep. Show it as an estimate and never call it one-hour power.

---

## 2. Run threshold is critical speed from 400 m, 800 m and 5 km

**Verdict:** holds with other words. The speed is a sound estimate of critical speed. Critical
speed is not one-hour pace and not the lactate threshold; it is faster.

**Main source:** Smyth & Muniz-Pumares 2020,
[10.1249/MSS.0000000000002412](https://doi.org/10.1249/MSS.0000000000002412). Full text (PMC7664951).

- Strava training logs, 16 weeks before a Dublin, London or New York marathon; 31,190 runners
  (the abstract says more than 25,000).
- Fastest 400, 800 and 5,000 m in training gave CS 3.69 ± 0.57 m/s. It predicted the **time of
  that marathon** with R² = 0.70 and a mean error of 7.67%; all 42 distance combinations gave
  8.01 ± 0.51% (Results, "CS and prediction of marathon performance"). The marathon was run at
  84.8 ± 13.6% of CS.
- Weak points: "best" efforts from training need not be all-out; no lab check of CS; Strava
  data under a research licence. No conflicts declared.
- The app's sentence says the three times "predicted a marathon best". They predicted the
  finish time of the marathon that followed.

**Other papers**

| Paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| Hunter 2023, [10.1123/ijspp.2023-0276](https://doi.org/10.1123/ijspp.2023-0276) | Full (accepted manuscript) | 23 recreational (4 F) | CS from training data 3.44 against 3.42 m/s from time trials; bias 0.02, but 95% limits −0.92 to +0.96 m/s | Yes for groups; one person can be far off |
| Figueiredo 2021, [10.3389/fphys.2021.680790](https://doi.org/10.3389/fphys.2021.680790) | Full | 25 recreational men | CS 12.1 km/h, about the same as 5 km speed (12.0 km/h) (Table 1) | CS is near 5 km pace |
| Nixon 2021, [10.1007/s00421-021-04780-8](https://doi.org/10.1007/s00421-021-04780-8) | Full | 10 well trained men | CS 16.4 against MLSS 15.2 km/h (about 8% higher); just above CS they stopped after 17 ± 5 min | CS is not the lactate steady state |
| Gorostiaga 2022, [10.1111/sms.14074](https://doi.org/10.1111/sms.14074) | Abstract only | — | CS about 95–99% of the speed of the longest test distance | Critical of CS as a threshold |
| Dotan 2022, [10.1007/s00421-022-04922-6](https://doi.org/10.1007/s00421-022-04922-6) | Abstract only | — | Argues CP is too high to be held long | Critical of CS as a threshold |

Jones 2019 (claim 1) also puts CP above MLSS and holdable for about 20–30 minutes at most.

**What this means for the app (own calculation).** With the app's own functions and example
times, critical speed from 400 m, 800 m and 5 km is 97–100% of 5 km speed, and 0–5% faster
than the speed the Daniels formula gives for one hour. So a real one-hour race effort scores
about 91–99 load points from pace, not 100. The 400 m is also shorter than the 2–15 minute
trials normally used to measure CS.

**Grade:** moderate. Very large data set for the prediction, but not a lab check of this exact
method, and smaller lab studies show what CS is and is not.

**Text for the app**

- Found: "In more than 25,000 runners, training bests over 400, 800 and 5,000 metres
  predicted marathon time, about 8% off on average. That speed is too fast to hold an hour."
- In the app: "Your threshold pace comes from those three distances. It is faster than your
  one-hour pace. Without a hard 5 km the app calls it a guess."

**Rule:** keep. Do not invent a factor down to one-hour pace. Fix the words, and set the easy
limit to fit critical speed (claim 8).

---

## 3. Pace corrected for hills with the Minetti curve

**Verdict:** holds with other words. Good enough uphill. Downhill it makes running look
cheaper than it is for ordinary runners.

**Main source:** Minetti et al. 2002,
[10.1152/japplphysiol.01177.2001](https://doi.org/10.1152/japplphysiol.01177.2001). Full text,
read at the publisher's free page (the Geneva archive copy was temporarily unavailable).

- 10 male elite mountain runners, treadmill, slopes from −45% to +45%.
- Energy cost in J/kg/m (Table 2): level 3.40 ± 0.24; −10% 1.93 ± 0.45; −20% 1.73 ± 0.36;
  +10% 5.77 ± 0.60; +20% 8.92 ± 0.84. The fifth-degree curve fits these means (R² = 0.999).
- The authors found downhill cost about 40% lower than studies of untrained people, and real
  downhill race speeds far below what the curve would allow (safety limits, not energy).
- Weak points: very small, very special group; treadmill only. Funded by the Swiss Federal
  Office of Sport and the International Altitude Sport Federation.

**Other papers**

| Paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| Lemire 2021, [10.3389/fphys.2021.697315](https://doi.org/10.3389/fphys.2021.697315) | Full | 29 recreational runners (19 M, 10 F), −20% to +20% | Own calculation from their fitted equations (Table 2), against level = 1: −10%: 0.65–0.70 (app 0.60); −5%: 0.80–0.81 (app 0.76); +5%: 1.26–1.27 (app 1.30); +10%: 1.57–1.62 (app 1.66) | Uphill yes; downhill app too low |
| Pooled analysis 2025 (**preprint, not peer reviewed**), [10.1101/2025.06.05.658094](https://doi.org/10.1101/2025.06.05.658094) | Full | 424 people from 26 studies, plus group data | Minetti error: level −2.4 ± 9.4%, uphill −3.4 ± 11.7%, downhill −1.8 ± 15.0% (Table 3) | Broadly; downhill scatters most |

No study was found that checks this correction outdoors, on real roads or trails with GPS
height data.

**Grade:** weak. Lab treadmill only, small groups.

**Text for the app**

- Found: "Measured on 10 elite mountain runners on a treadmill. Uphill it fits other runners
  well. Downhill it makes running look easier than ordinary runners find it."
- In the app (with the rule change): "Your pace is corrected for hills before the app works out
  load and threshold. Downhill, the app limits how much it corrects."

**Rule:** change `hill_factor` so it never goes below about 0.65. Uphill stays. At −10%,
−15% and −20% the curve gives 0.60, 0.51 and 0.50; the 29 runners gave about 0.65–0.70,
0.57–0.67 and 0.54–0.73. The exact floor is our choice. It only changes slopes steeper than
about −8%.

---

## 4. Maximum heart rate is 208 − 0.7 × age

**Verdict:** holds as an average. For one person the error is about 10 beats (one standard
deviation), sometimes 20 or more.

**Main source:** Tanaka et al. 2001,
[10.1016/s0735-1097(00)01054-8](https://doi.org/10.1016/s0735-1097%2800%2901054-8). Full text,
free at the journal (jacc.org).

- Meta-analysis of 351 studies, 492 groups, 18,712 healthy non-smokers without medication;
  group means. 208 − 0.7 × age, r = −0.90. A lab check in 514 people (18–81 years) gave
  209 − 0.7 × age (Results).
- Standard deviations of 7–11 beats; about 10 beats around the line (Discussion). No
  difference by sex or activity level.
- Weak points: group means make the fit look much tighter than it is for one person. Funded
  by the US National Institutes of Health.

**Other papers**

| Paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| Sarzynski 2013, [10.1002/ajhb.22431](https://doi.org/10.1002/ajhb.22431) | Full (PMC3935487) | 762 inactive adults, 16–65, bike | Mean difference −0.03 ± 11.4 beats; 95% within ±22; from 44 too high to 38 too low. 220 − age: standard error 12.4 | Yes on average; large individual error |
| Lach 2021, [10.3389/fphys.2021.695950](https://doi.org/10.3389/fphys.2021.695950) | Full (PMC8362801) | 3,374 sports clinic clients, mean 37 years | All formulas 7–8 beats mean absolute error; Tanaka second best of those tested; own formula 202.5 − 0.53 × age explains only 19%. One author owned the clinic | Partly; too high in older, too low in younger subgroups |
| Nes 2013, [10.1111/j.1600-0838.2012.01445.x](https://doi.org/10.1111/j.1600-0838.2012.01445.x) | Abstract only | 3,320 healthy adults | 211 − 0.64 × age, standard error 10.8 | Similar size of error; line a bit higher |
| Esco 2015, [10.1519/JSC.0000000000000978](https://doi.org/10.1519/JSC.0000000000000978) | Abstract only | 30 female college athletes | Measured 186, Tanaka 193; limits about ±10 | No, too high here |
| Nikolaidis 2015, [10.4103/2319-4170.131397](https://doi.org/10.4103/2319-4170.131397) | Abstract only | 320 soccer players | Tanaka 3.3 beats too low (field test) | Partly |
| Shookster 2020, [10.70252/XFSJ6815](https://doi.org/10.70252/XFSJ6815) | Abstract only | 99 adults | Wide limits for all nine formulas tested | Yes on individual error |
| Cicone 2019, [10.1080/02701367.2019.1615605](https://doi.org/10.1080/02701367.2019.1615605) | Abstract only | Meta-analysis, under 18 | Tanaka 2.7 beats too low; 220 − age 12.4 too high | Better than 220 − age |

**Grade:** strong for the average, weak for one person.

**Text for the app**

- Found: "351 studies with 18,712 people: 208 minus 0.7 times your age is right on average.
  About 1 person in 3 is more than 10 beats off."
- In the app: "The app uses the highest value it measured, and your age only if that gives
  more. If you know your real maximum, enter it."

("1 in 3" is own calculation from a standard deviation of about 10–11 beats.)

**Rule:** keep. Note one side effect: because the app takes the higher of the two, a person
whose true maximum is below the formula gets a maximum, threshold heart rate and easy limit
that are too high, until they enter their own.

---

## 5. VO2max from 5 minutes of riding, from a 5 km run, or from the watch

**Verdict:** not proven for both of the app's own formulas. The watch is close on average and
can be far off for one person.

### Cycling: 16.6 + 8.87 × W/kg

**Main source:** Sitko et al. 2022,
[10.1123/ijspp.2020-0923](https://doi.org/10.1123/ijspp.2020-0923). **Abstract only** (not free).
46 road cyclists (38 ± 9 years, VO2max 61 ± 9); 5 minute all-out effort; R² between 0.61 and
0.77. No error in ml/kg/min seen.

**Independent check, against:** Borszcz et al. 2024,
[10.1123/ijspp.2023-0330](https://doi.org/10.1123/ijspp.2023-0330), **abstract only**. In 49
other male cyclists the formula read **6.6 ml/kg/min too low** on average (95% interval −8.6
to −4.7); limits of agreement −17.2 to +3.8. The authors propose a new formula, which is not
in the abstract.

### Running: Daniels and Gilbert formula from 5 km

The formula comes from the authors' own tables (a book), which were **not read**; the
constants in the code are therefore unchecked against a source.

| Paper | Read | People | Result |
|---|---|---|---|
| Scudamore 2018, [10.1519/JSC.0000000000001942](https://doi.org/10.1519/JSC.0000000000001942) | Abstract only | 11 college track athletes, 9 recreational | VDOT from 5 km was lower than measured VO2max in both groups, more in recreational runners |
| Lee 2020, [10.14198/jhse.2020.151.08](https://doi.org/10.14198/jhse.2020.151.08) | Abstract only | 8 marathon runners | No relation between VDOT and VO2max (r = 0.07); far too small to say much |
| Mayorga-Vega 2016, [10.1371/journal.pone.0151671](https://doi.org/10.1371/journal.pone.0151671) | Full (PMC4795745) | Meta-analysis; 5,000 m: 19 correlations, 536 people | 5 km time and VO2max correlate r = 0.73 (0.65–0.81). Correlation only, not this formula |

### Garmin watch

| Paper | Read | People | Result |
|---|---|---|---|
| Molina-Garcia 2022 (meta-analysis, INTERLIVE), [10.1007/s40279-021-01639-y](https://doi.org/10.1007/s40279-021-01639-y) | Full (PMC9213394) | 14 studies, 403 people, several brands (five studies Garmin) | Estimates from exercise: bias −0.09 (−1.66 to 1.48), 95% limits about ±9.8 ml/kg/min; estimates at rest: limits −13 to +17. The consortium includes a watch maker (Huawei). **A correction was published in 2026, [10.1007/s40279-026-02547-9](https://doi.org/10.1007/s40279-026-02547-9); it could not be read**, so check it before quoting these numbers |
| Carrier 2025, [10.3390/s25010275](https://doi.org/10.3390/s25010275) | Full | 19 adults, fēnix 6 | Mean error 7.05%, bias +0.75, agreement (CCC) 0.73 (Table 1) |
| Passler 2019, [10.3390/ijerph16173037](https://doi.org/10.3390/ijerph16173037) | Full | 24 adults, Forerunner 920XT | Mean error 3.8 ml/kg/min (7.3%), reads 2.1 low on average (Table 2) |
| Howard 2026, [10.1080/03091902.2026.2741912](https://doi.org/10.1080/03091902.2026.2741912) | Abstract only | 20 runners, Forerunner 265 | Read about 2.6–2.9 ml/kg/min **high**; error under 10% |
| Düking 2024, [10.52082/jssm.2024.351](https://doi.org/10.52082/jssm.2024.351) | Abstract only | 24 youth soccer players, Forerunner 245 | Mean error 5.6% after one run, but poor agreement (ICC 0.37) |

**Grade:** weak. The cycling formula failed its one external test; the running formula has no
good check.

**Text for the app**

- Found: "A 5-minute cycling formula from 46 riders read about 7 points too low in 49 others.
  Watch estimates are often several points off, sometimes 10."
- In the app: "You see your watch's value. Without one, the app makes a rough estimate from
  your best 5 minutes of riding or best 5 km run. It may read low."

**Rule:** keep, and label the estimate "rough, may read low". Do not swap in a new formula
until the Borszcz paper has been read. A best 5 minutes taken from training is often not
all-out, which pushes the number down further (our reasoning, not tested).

---

## 6. Fitness over 42 days, fatigue over 7 days

**Verdict:** not proven. The two-part model can be fitted to past results; 42 and 7 days are
round default numbers, and prediction of new results is poor.

**Main source:** Morton, Fitz-Clarke & Banister 1990,
[10.1152/jappl.1990.69.3.1171](https://doi.org/10.1152/jappl.1990.69.3.1171). **Abstract only**
(not free). A model with fitness and fatigue that decay exponentially, fitted to running
performance. The abstract gives no sample size or time constants.

**Where 42 and 7 come from:** TrainingPeaks (Coggan),
[The Science of the Performance Manager](https://www.trainingpeaks.com/learn/articles/the-science-of-the-performance-manager/).
Full web page; vendor article, not peer reviewed. 42 and 7 are called nominal values taken
from the literature; the article says other values may suit a person better and that the chart
is a relative guide, not a predictor.

**Other papers**

| Paper | Read | People | Result | Agrees with fixed 42/7? |
|---|---|---|---|---|
| Hellard 2006, [10.1080/02640410500244697](https://doi.org/10.1080/02640410500244697) | Full (author manuscript) | 9 elite swimmers, one season | Fit R² 0.79 ± 0.13. Fitness time 38 days (95% interval 17–59), fatigue 19 days (6–32); between people 13–65 and 5–38 (Table 4). Parameters hang together so tightly that they cannot be trusted one by one | No |
| Marchal 2025, [10.1038/s41598-025-88153-7](https://doi.org/10.1038/s41598-025-88153-7) | Full (PMC11779798) | 7 + 14 elite short-track skaters | Adding fatigue did not improve prediction of new data (p = 0.57); fitness time could not be estimated; fatigue 3–9 days | No |
| Wallace 2014, [10.1007/s00421-013-2745-1](https://doi.org/10.1007/s00421-013-2745-1) | Abstract only | 7 runners, 15 weeks | Modelled and real performance correlated 0.60–0.70 within runners | Fit only |
| Vermeire 2021, [10.1123/ijspp.2020-0662](https://doi.org/10.1123/ijspp.2020-0662) | Abstract only | 9 people, 8 weeks | Different load measures give different model results | No |
| Vermeire 2022, [10.1123/ijspp.2021-0494](https://doi.org/10.1123/ijspp.2021-0494) | Abstract only | Commentary | Fixed general constants should be avoided | No |
| Imbach 2022, [10.1186/s40798-022-00426-x](https://doi.org/10.1186/s40798-022-00426-x) | Abstract only | Review | Mixed predictive value | No |
| Wang 2025, [10.1371/journal.pone.0337824](https://doi.org/10.1371/journal.pone.0337824) | Abstract only | 13 people | Original model fitted worse than a changed one; prediction error 4–32% even then | No |

**Grade:** judgement for the day numbers; weak for the model as a predictor.

**Text for the app**

- Found: "A model from 1990 splits training into fitness and fatigue. It can follow past
  results, but is unreliable at predicting new ones."
- In the app: "Fitness is your average load over about 42 days, fatigue over 7. Those numbers
  are habit, not proof. These lines cannot predict a race result."

**Rule:** keep. Use the lines to show how training changes, not to forecast performance.

---

## 7. Threshold heart rate 88% of maximum; one hour at threshold = 100

**Verdict:** holds with other words. 88% is a middle value with a wide spread. "100" is a unit
somebody chose, not a finding, and load scores are not a validated measure of how hard a
session was.

### 88% of maximum

**Main source:** Nuuttila et al. 2025,
[10.1007/s00421-025-05748-8](https://doi.org/10.1007/s00421-025-05748-8). Full text (PMC12354492).
165 recreational runners (64 F, 101 M), treadmill. Second lactate threshold at **90.6 ± 2.5%**
of maximum heart rate (women 91.7, men 89.9) (Table 2). Estimating it as a fixed share gave
95% limits of about ±9 beats (Table 4), using **measured** maximum. Pooled from earlier
studies of one lab.

| Paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| Iannetta 2020, [10.1249/MSS.0000000000002147](https://doi.org/10.1249/MSS.0000000000002147) | Abstract only | 100 adults (46 F, 54 M), cycling | MLSS anywhere from 75% to 97% of maximum heart rate; fixed percentages fit poorly; women higher | Wide spread around 88% |
| Meixner 2025, [10.1155/tsm2/2008291](https://doi.org/10.1155/tsm2/2008291) | Full (PMC11986187) | 50 experienced cyclists | 2.5 mmol/L lactate at 86% of maximum (not the same threshold definition) | Roughly |

### One hour at threshold = 100

The formula in the code for power and pace (time × intensity², 100 per hour) is the Training
Stress Score. It defines the unit.

| Paper | Read | People | Result |
|---|---|---|---|
| Sanders 2017, [10.1123/ijspp.2016-0454](https://doi.org/10.1123/ijspp.2016-0454) | Full (accepted manuscript) | 15 well trained cyclists, 10 weeks | Load from power (TSS) went with gains in power at fixed blood lactate (r = 0.75–0.79, wide intervals); heart rate methods tuned to the person did about as well or better |
| Passfield 2022, [10.1123/ijspp.2021-0536](https://doi.org/10.1123/ijspp.2021-0536) | Partly (open access page, first part) | Review | No load score has been validated as a measure of training dose |
| Kesisoglou 2021, [10.1123/ijspp.2020-0844](https://doi.org/10.1123/ijspp.2020-0844) | Abstract only | 11 runners | Load scores (including running TSS) did not follow how much performance dropped after sessions |
| Kesisoglou 2021, [10.1123/ijspp.2020-0072](https://doi.org/10.1123/ijspp.2020-0072) | Abstract only | 14 cyclists | The same in cycling |

The last three come from one research group. Sanders is independent.

Also note: the app can score the same workout from power, pace, heart rate or clock time.
These are different rulers that share a unit; no source shows they give the same number. The
points per hour used when there is only time (`LOAD_PER_HOUR`) are our own choice. The heart
rate weighting uses Banister's constants; 1.92 for men was seen in Sanders, **the 1.67 for
women was not checked**.

**Grade:** weak (88%); judgement (the unit and the time-only fallback).

**Text for the app**

- Found: "In 100 people, threshold heart rate was anywhere from 75% to 97% of their maximum.
  In 165 runners it averaged about 91%."
- In the app: "The app takes 88% of your maximum; enter your own if you know it. One hour at
  threshold scores 100. That is our yardstick, not a finding."

**Rule:** keep 88%: it sits between the cycling and running values and the spread between
people is far larger than the difference. A later option is 0.90 for running.

---

## 8. "Easy" is below 76% of FTP, 89% of threshold heart rate, 87% of threshold speed

**Verdict:** power and heart rate hold as group averages. The speed limit is probably too high.

**Main source (running speed):** Hunter et al. 2024,
[10.1123/ijspp.2024-0101](https://doi.org/10.1123/ijspp.2024-0101). Full text (accepted
manuscript). Systematic review, 26 studies, 527 runners. The first threshold sat at **82.3% of
critical speed** (95% CI 81.1–83.6); 80.6% in slower and 84.2% in faster groups. **By lactate
it was 87.7%** (86.2–89.3), by breathing 79.5–81.7% (Discussion). The authors call the spread
large and advise testing. Weak points: mixed methods; no risk-of-bias rating reported in the
parts read.

**Independent support**

- Nuuttila 2025 (claim 7), 165 runners: first threshold at 65.7% of top treadmill speed,
  second at 80.8%; at 80.7% and 90.6% of maximum heart rate. Own calculation from these
  group means: the first is **81% of the second for speed** and **89% for heart rate**
  (men 88%, women 91%). Estimating the first threshold's heart rate as a fixed share had 95%
  limits of about ±16 beats (Table 4).
- Meixner 2025 (claim 7), 50 cyclists: first breathing threshold at 81.4 ± 3.9% of maximum
  heart rate. The app's limit is 0.89 × 88% = about 78% of maximum (own calculation), so it
  is on the careful side. Their FTP was not measured.
- Galán-Rioja 2020 (claim 1): critical power is 30% above the first breathing threshold, from
  3 studies of about 50 recreational or untrained people. Own calculation: the threshold is
  about **77% of critical power**, close to the app's 76% of FTP.

**Against:** the lactate-based studies inside Hunter (87.7%) support the app's 87%. The
result depends on how the first threshold is measured.

**Grade:** weak. Averages only; large differences between methods and people; the power value
rests on 3 small studies.

**Text for the app**

- Found: "In 26 running studies, easy running ended near 82% of threshold speed on average.
  Three small cycling studies put it near 77% of power."
- In the app (with the rule change): "Easy means under 76% of FTP, 89% of threshold heart rate
  or 82% of threshold speed. People differ, so it should also feel easy."

**Rule:** `EASY_BELOW`: keep power 0.76 and heart rate 0.89; change speed from 0.87 to
**0.82**. Why: it is the all-methods average, the 165-runner study agrees, and the app's
threshold speed (claim 2) is fast, so 87% of it lets too much moderate running count as easy.
If the owner keeps 0.87, say that it rests on the lactate-based studies only. `advice.py` and
`docs/METRICS.md` use the same number.

---

## Corrections and retractions

OpenAlex (main papers) showed no retraction. Europe PMC records were checked for notices:

- [10.1007/s40279-021-01639-y](https://doi.org/10.1007/s40279-021-01639-y) (watch
  meta-analysis): correction [10.1007/s40279-026-02547-9](https://doi.org/10.1007/s40279-026-02547-9),
  content not read.
- Galán-Rioja 2020, Jones 2019 and Passfield 2022 have published comments, not corrections.
- No notices for the other checked records.
- Not checked this way: the preprint, the TrainingPeaks page and several abstract-only papers
  added late.

## What could not be verified

- Not free in full: Sitko 2022 VO2max formula, its test by Borszcz 2024 (and the new formula
  there), Morton 1990, Iannetta 2020, and every paper marked "abstract only".
- The content of the 2026 correction to the watch meta-analysis.
- The Daniels and Gilbert formula constants (no source read).
- The female heart rate weighting constant (1.67).
- The original proof for 42 and 7 days: none was found.
- No outdoor test of the Minetti correction was found.
- How well any of these hold for swimming: not looked at.
- The searches were not systematic; a study that contradicts a claim may have been missed.

## All papers

**Full text** (published or author version): Karsten 2021, Inglis 2020, Wong 2023, Sitko 2022
(time at FTP), Borszcz 2018, Galán-Rioja 2020, Jones 2019, Smyth 2020, Hunter 2023, Figueiredo
2021, Nixon 2021, Minetti 2002, Lemire 2021, the 2025 preprint, Tanaka 2001, Sarzynski 2013,
Lach 2021, Mayorga-Vega 2016, Molina-Garcia 2022, Carrier 2025, Passler 2019, TrainingPeaks
article, Hellard 2006, Marchal 2025, Nuuttila 2025, Meixner 2025, Sanders 2017, Hunter 2024.

**Partly:** Passfield 2022.

**Abstract only:** Borszcz 2019, Valenzuela 2018, Lillo-Beviá 2022, Pallarés 2020, Gorostiaga
2022, Dotan 2022, Nes 2013, Esco 2015, Nikolaidis 2015, Shookster 2020, Cicone 2019, Sitko
2022 (VO2max), Borszcz 2024, Scudamore 2018, Lee 2020, Howard 2026, Düking 2024, Morton 1990,
Wallace 2014, Vermeire 2021, Vermeire 2022, Imbach 2022, Wang 2025, Iannetta 2020, Kesisoglou
2021 (two papers).

DOI links are in the tables and text of each claim.
