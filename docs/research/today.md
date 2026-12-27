# How hard may today be? The claims checked

Checked on 27 December 2026. It covers the rules in `src/vo2ss/advice.py`, `recovery.py`, `metrics.py` and `plan.py` that decide how hard a day may be, and the matching texts in `web/research.js`.

**Full** means methods, results and limitations were read. **Partly** means parts of the full text. **Abstract** means only the abstract. Papers were found through PubMed, Europe PMC and OpenAlex. Only free, legal copies were used.

## Short answer

| # | Claim | Verdict | Grade | Rule in the code |
|---|---|---|---|---|
| 1 | HRV training is as good as or slightly better than a fixed plan | Holds with other words | Moderate (weak for watch HRV) | Keep |
| 2 | A high resting heart rate is a reason to go easy | Not proven | Weak | Keep as a backup |
| 3 | No mix of easy and hard is best; at least 70% easy | Holds with other words; 70% itself not proven | Moderate / judgement | Keep |
| 4 | A run over 10% longer than the 30-day longest: 52 to 128% more overuse injuries | Holds with other words | Weak | Keep |
| 5 | The 10% weekly rule and the workload ratio do not predict injuries | Holds with other words | Moderate / weak | Keep |
| 6 | A short night: about 8% worse | Holds with other words (less for endurance) | Moderate | Keep, change the text |
| 7 | After illness half needed more than a week | Holds with other words | Weak | Keep, add warning signs |
| 8 | Hard days per week, no two in a row, one day off, easy week after 10 days off | Not proven | Judgement | Keep, change one message |
| 9 | Fatigue over 1.3 times fitness gives an easier week | Not proven | Judgement | **Change: it fires wrongly in the first months** |

## The three most important findings

1. **The fatigue rule misfires for new users.** Fitness and fatigue both start at zero, and fitness fills up much more slowly. With exactly the same week repeated, the rule asks for an easier week after weeks 6 to 8 or longer. No study supports the 1.3 itself. See claim 9.
2. **The HRV evidence is about morning measurements, not a watch at night.** Seven of the eight trials in the meta-analysis measured after waking, one later in the day, none overnight. The gain over a fixed plan was small and not significant.
3. **The long-run result is weaker than "moderate".** It is one exploratory study with self-reported injuries. The risk does not rise with the size of the jump, and 85% of overuse injuries happened in a run within the 10% limit.

---

## 1. Training by HRV

**Verdict: holds with other words.** "Did at least as well" is right. "Slightly better" is a trend that could be chance.

**Main source:** [Manresa-Rocamora 2021](https://doi.org/10.3390/ijerph181910299), full text ([PMC8507742](https://pmc.ncbi.nlm.nih.gov/articles/PMC8507742/)).
- Preregistered meta-analysis, searched to October 2020: 8 studies, 199 people (106 HRV-guided, 93 fixed plan), mean age 31.8, 2 to 8 weeks.
- Section 3.4, standardised difference in favour of HRV (95% CI): VO2max 0.13 (−0.12 to 0.39), maximal aerobic capacity 0.20 (−0.07 to 0.47), second threshold 0.26 (−0.05 to 0.57), endurance performance 0.20 (−0.09 to 0.48), first threshold 0.44 (−0.17 to 1.05). None is significant.
- Vagal HRV 0.15 (−0.38 to 0.68); only the RMSSD/SD1 subgroup is significant, 0.50 (0.09 to 0.91). Resting heart rate 0.04 (−0.34 to 0.43).
- Weak points: small trials; section 3.3 reports that randomisation and concealment were not described and only one study was blinded.
- Funding: Spanish ministry. One author had one-time fees from two HRV app or device firms.

**Is the app's method the one the trials used?** Only partly.

| | Trials (Tables 1 and 2 of the meta-analysis, and the papers below) | App |
|---|---|---|
| When | After waking; 7 of 8. None overnight | Overnight, Garmin |
| Number | RMSSD in 5, SD1 in 1, HF power in 2 | ln RMSSD |
| Compared value | 7-day average in 3, 3-day in 1, single day in 4 | 7-day average, at least 4 days |
| Normal range | mean ±0.5 SD in 3, mean −1 SD in 3, other in 2 | mean ±0.5 SD |
| Baseline | About 4 weeks, sometimes updated | 60 days before, at least 21 |
| Acts when | Below the range; several also above it | Below only |

**Is overnight watch HRV good enough?** For a weekly average it is usable, but no trial tested a Garmin this way. Night values are very repeatable ([Nuuttila 2022](https://doi.org/10.1123/ijspp.2022-0145), abstract: ICC .92 to .97). Against ECG, a Garmin Fenix 6 was less accurate: error 10.52% (above the authors' 10% limit), agreement 0.87, and only 0.77 for how far a night is from the person's own normal ([Dial 2025](https://doi.org/10.14814/phy2.70527), partly, 13 adults). In the same study, rings and watches of other makers did better, except one that did worse. At least 3 nights a week are needed ([Plews 2014](https://doi.org/10.1123/ijspp.2013-0455), abstract); the app asks 4.

| Other paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| [Vesterinen 2016](https://doi.org/10.1249/MSS.0000000000000910) | Full (accepted version) | 40 recreational runners, 31 finished | 3000 m +2.1% (p=0.004) vs +1.1% (p=0.118) with fewer hard sessions (13.2 vs 17.7); difference between groups not significant | Yes |
| [Javaloyes 2019](https://doi.org/10.1123/ijspp.2018-0122), and the first author's thesis | Abstract; thesis partly | 17 well-trained cyclists | HRV group: peak power +5.1%, 40-min test +7.3%; no difference between groups | Yes, weakly |
| [Carrasco-Poyatos 2021](https://doi.org/10.1016/j.physbeh.2021.113654) | Partly | 12 professional runners | Top speed improved in the HRV group | Yes, weakly |
| [Düking 2021](https://doi.org/10.1016/j.jsams.2021.04.012) | Partly | 8 studies, 198 | Performance 0.079 (−0.050 to 0.393); submaximal values 0.296 (0.031 to 0.562), with publication bias. The authors call firm conclusions impossible | Partly |
| [Granero-Gallegos 2020](https://doi.org/10.3390/ijerph17217999) | Abstract | meta-analysis | VO2max in favour of HRV; the 2021 meta-analysis criticises its method | Partly |
| [Nuuttila 2022](https://doi.org/10.1249/MSS.0000000000002968) | Full | 40 recreational runners, 30 analysed | **Night wrist HRV** (Polar), 4-week rolling ±0.5 SD, plus felt recovery and pace-heart rate: 10 km −6.2% vs −2.9% (p=0.002). HRV alone cannot be separated out; partly funded by Polar | Yes |
| [Figueiredo 2022](https://doi.org/10.1080/02640414.2023.2191082) | Abstract | 36 recreational runners, 5 weeks | A questionnaire beat HRV: 5 km −12.8% vs −8.3% vs −6.0% fixed | HRV beat fixed, not the questionnaire |
| [Ranieri 2025](https://doi.org/10.1249/MSS.0000000000003671) | Abstract | 28 recreational runners, 6 weeks | No difference between HRV, pace and heart-rate plans | Yes (no clear gain) |

**Grade:** moderate that HRV guidance is not worse than a fixed plan; weak for the app's own recipe. Small, unblinded trials that agree in direction, none with watch HRV alone.

**Text for the app**
- Found: "8 small studies, 199 people: training by morning HRV did at least as well as a fixed plan. The small extra gain could be chance."
- In the app: "If your 7-day HRV drops below your normal, the day gets easier. Your watch measures at night; the studies mostly measured after waking."

**Rule: keep.** Threshold, 7-day average and ln RMSSD match the trials. The 60-day baseline and the one-sided limit are untested choices, but nothing shows another choice is better. `docs/RESEARCH.md` says three trials used a 7-day average with ±0.5 SD; say "mostly morning measurements" next to it.

---

## 2. High resting heart rate

**Verdict: not proven** as a rule. There is a reason to watch it, but no trial tested going easy because of it.

**Main source:** [Bosquet 2008](https://doi.org/10.1136/bjsm.2007.042200), abstract only; it has a published correction that was not read.
- Meta-analysis in competitive athletes. Overload of up to 2 weeks raised resting heart rate (SMD 0.55, p=0.01); longer overload did not change it.
- The authors say the change is about as large as normal day-to-day variation, so other signs are needed.

| Other paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| [Nuuttila 2024](https://doi.org/10.1002/ejsc.12115) | Abstract | 24 recreational runners, 2 weeks overload | Night heart rate +3.2% in the overreached, −2.8% in those who improved (p=0.002); told them apart well | Yes, for night heart rate |
| [Alavi 2022](https://doi.org/10.1038/s41591-021-01593-2) | Partly | 3,318 people with watches, 84 with COVID-19 | Alerts from night heart rate in 67 of 84 (80%). Alert rule: 2 nights at least 4 beats above baseline. Stress, hard exercise and alcohol also set it off | Yes, but unspecific |
| [Mishra 2020](https://doi.org/10.1038/s41551-020-00640-6) | Abstract | wearable users with COVID-19 | 26 of 32 had changes in heart rate, steps or sleep | Yes |
| [Roete 2021](https://doi.org/10.1123/ijspp.2021-0024) | Abstract | 12 studies of overreaching | Names exercise and recovery heart rate, power and mood as markers; resting heart rate is not named | Does not support it |

Guided-training trials did not change resting heart rate (Manresa-Rocamora 2021, above). Garmin's resting value is the lowest 30-minute average of 24 hours (as described in Dial 2025), not the morning value of most studies.

**Grade:** weak. Physiology and watch studies point the same way; the rise is small and has many causes.

**Text for the app**
- Found: "Very hard weeks and infections can raise resting heart rate, often only a little. Stress and alcohol do too. No study tested going easy because of it."
- In the app: "Without enough HRV data, a high resting heart rate makes the day easy. With low HRV too, only a recovery session is advised. Our choice."

**Rule: keep.** It acts only when HRV is missing, or adds caution when HRV is low. A 7-day average will miss a sudden rise that a 2-night rule would catch; do not present it as illness detection.

---

## 3. Easy and hard

**Verdict: holds with other words.** No mix has been shown best. Most endurance training is easy. No study shows 70% to be a minimum.

**Main source:** [Rosenblat 2025](https://doi.org/10.1007/s40279-024-02149-3), **abstract only** (no free copy found).
- Network meta-analysis of individual data: 13 studies, 348 athletes (150 recreational, 198 competitive; 296 men, 52 women).
- Polarised against pyramidal: VO2max SMD −0.06 (p=0.68), time trial −0.05 (p=0.34). No significant difference against any other mix.
- One subgroup difference: VO2max SMD −0.63 (p<0.05) by level. Competitive athletes may gain more from polarised, recreational from pyramidal.
- No confidence intervals in the abstract. Funding and conflicts could not be checked.

**Time or sessions?** It matters. In 29 elite skiers the same training was 96.1% easy by time and 86.6% by session ([Sylta 2014](https://doi.org/10.1123/IJSPP.2013-0298), abstract). In 11 junior skiers about 75% of sessions were easy ([Seiler & Kjerland 2006](https://doi.org/10.1111/j.1600-0838.2004.00418.x), abstract). So "80% easy" of sessions is far more than 80% of time. The app counts time, which makes 70% a mild limit.

| Other paper | Read | People | Easy share and result | Agrees? |
|---|---|---|---|---|
| [Stöggl & Sperlich 2014](https://doi.org/10.3389/fphys.2014.00033) | Full | 48 well-trained, 9 weeks | Polarised (68% easy) raised VO2peak 11.7%, more than a mix with 43% easy (+4.8%) | Most easy helps; 68 is below 70 |
| [Esteve-Lanao 2007](https://doi.org/10.1519/R-19725.1) | Abstract | 12 sub-elite runners, 5 months | 80.5% vs 66.8% easy by time: 10.4 km −157 vs −121.5 s (p=0.03) | Yes |
| [Muñoz 2014](https://doi.org/10.1123/ijspp.2012-0350) | Abstract | 30 recreational runners, 10 weeks | About 77% vs 46% easy: 10 km 5.0% vs 3.6% better, not significant | Trend only |
| [Festa 2019](https://doi.org/10.3389/fspor.2019.00070) | Full | 38 recreational runners, 8 weeks | About 78% vs 39% easy: **no difference**, with 17% less time in the hard mix | **Against** a minimum |
| [Silva Oliveira 2024](https://doi.org/10.1007/s40279-024-02034-z) | Partly | 17 studies, 437 | Polarised slightly better for VO2peak 0.24 (0.01 to 0.48), only under 12 weeks and in highly trained; time trial −0.01 (−0.28 to 0.25) | Mostly |
| [Li 2026](https://doi.org/10.1519/JSC.0000000000005415) | Abstract | network meta-analysis | Threshold ranked first for VO2max; all intervals include zero. Followed by a [clarification](https://doi.org/10.1519/JSC.0000000000005772) by others (not read) | No mix proven |
| [Muniz-Pumares 2025](https://doi.org/10.1007/s40279-024-02137-7) | Partly (submitted version) | 119,452 marathon runners | Overall 49.0% easy; the fastest about 67% (men) and 57% (women). Observational | Under 70% is common |
| [Bonato 2026](https://doi.org/10.1123/ijspp.2025-0348) | Abstract | 48 recreational runners | 69.1% easy; more moderate work went with faster times | Against strict low-only |

**Grade:** moderate that no mix is clearly best, and that most should be easy for competitive athletes; weak for recreational ones; judgement for 70%.

**Text for the app**
- Found: "13 studies, 348 athletes: no mix of easy and hard clearly won. Most endurance athletes train mostly easy, but no study proves a minimum."
- In the app: "If under 70% of your time in the last 4 weeks was easy, today is easy too. We count time. The 70% is our choice."

**Rule: keep 0.70.** It is a mild safety floor. Do not call it research.

---

## 4. The longest run

**Verdict: holds with other words.** The numbers are right, for overuse injuries. They are not a dose: the smallest jump had a higher rate than the middle one.

**Main source:** [Frandsen 2025](https://doi.org/10.1136/bjsports-2024-109380), full text ([PMC12421110](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110/)).
- 18-month cohort of 5,205 adult runners with Garmin data (77.9% men, mean age 45.8), 588,071 runs; 1,820 injured, 1,311 overuse and 509 traumatic.
- Table 1, overuse, adjusted hazard rate ratio against "shorter, or up to 10% longer":

| Jump over the 30-day longest | Overuse injuries | Rate ratio (95% CI) |
|---|---|---|
| up to 10% or shorter | 1,117 | 1 |
| over 10 to 30% | 81 | 1.64 (1.31 to 2.05) |
| over 30 to 100% | 56 | 1.52 (1.16 to 2.00) |
| over 100% | 24 | 2.28 (1.50 to 3.48) |

- Traumatic injuries (same table): 1.56 (1.07 to 2.26), 1.63 (1.06 to 2.49), 1.79 (0.84 to 3.80). So not only overuse.
- A jump of 1 to 10% was not significantly worse than 1% or less (+19%, −10 to 57).
- Weekly distance (Table 3) showed no link: 0.97, 0.88, 0.91. The workload ratio (Table 2) went the other way for big jumps: 0.75 (0.59 to 0.96).
- Weak points: exploratory, no power calculation; injuries self-reported weekly; distance only, not speed or load; observational. The paper itself asks for trials.
- Funding: Aarhus University Research Foundation, Danish Rheumatism Association, Australian Research Council; Garmin had no role. No conflict statement was in the text read.
- No correction or retraction found, and no published letter found. No independent study of this single-run measure found.

| Other paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| [Fokkema 2020](https://doi.org/10.1111/sms.13725) | Partly | 556 half-marathon and 441 marathon runners | Longest training run and volume were not linked with injuries (questionnaires) | **No** |
| [Nielsen 2014](https://doi.org/10.2519/jospt.2014.5164) (same research group) | Abstract | 874 new runners | Weekly rise over 30%: distance-related injuries 1.59 (0.96 to 2.66); no overall difference | Weakly, other measure |

**Grade:** weak. One large study, not repeated, no clear dose. The app now says moderate.

**Text for the app**
- Found: "5,205 runners: a run over 10% longer than any in 30 days came with 1.5 to 2.3 times the overuse injury rate. Most injuries happened without one."
- In the app: "No run goes more than 10% over your longest run in 30 days. This is a careful limit, not a promise that you stay unhurt."

**Rule: keep.** The limit costs little and follows the only direct data.

---

## 5. The 10% weekly rule and the workload ratio

**Verdict: holds with other words.** "Do not predict well, and studies disagree" is right. "No link" is true only for the single studies that found none.

**Main source for the weekly rule:** [Buist 2008](https://doi.org/10.1177/0363546507307505), **abstract only** (the free PDF was behind a bot check).
- Randomised trial, 532 new runners: a graded 13-week programme built on the 10% rule against a standard 8-week one. Injured: 20.8% vs 20.3% (p=0.90).
- Frandsen 2025 (above, full text, Table 3) found no link with weekly rise either.

| Other paper | Read | People | Result | Finds a link? |
|---|---|---|---|---|
| [Nakaoka 2021](https://doi.org/10.1007/s40279-021-01483-0) | Abstract | 435 runners | Higher ratio went with **lower** injury risk | No (reversed) |
| [Dalen-Lorentsen 2021](https://doi.org/10.1136/bjsports-2020-103003) | Abstract | 482 youth footballers, cluster trial | Steering by the ratio did not help (1.01, 0.91 to 1.12) | No |
| [Impellizzeri 2020](https://doi.org/10.1123/ijspp.2019-0864) | Abstract | critique | The ratio can create false links; no evidence to use it | No |
| [Fredette 2022](https://doi.org/10.4085/1062-6050-0195.21) | Abstract | 36 papers, 23,047 runners | Evidence conflicts | Mixed |
| [Damsted 2018](https://doi.org/10.26603/ijspt20180931) | Abstract | 4 studies | 3 found a link; evidence very limited | Weakly |
| [Toresdahl 2023](https://doi.org/10.1136/bjsports-2022-105670) | Abstract | 735 marathon runners | Days with ratio 1.5 or more: odds 1.06 (1.02 to 1.10) | **Yes** |
| [Cloosterman 2026](https://doi.org/10.4085/1062-6050-0030.25) | Abstract | 461 runners | Time-based ratio 1.33 (1.02 to 1.74); gone without runners already injured; authors call it small | **Yes**, weak |
| [Dijkhuis 2020](https://doi.org/10.1055/a-1171-2331) (has a correction) | Abstract | 23 competitive runners | Ratio related to injury | **Yes**, small |
| [Ding 2026](https://doi.org/10.3389/fpubh.2026.1896651) | Partly | 16 studies, 797 team-sport athletes | g=0.35 (0.16 to 0.54), very mixed (I² 95.8%); about 0.01 for time-loss injuries | **Yes**, not for runners |
| [Murray 2017](https://doi.org/10.1136/bjsports-2016-097152) | Abstract | 59 Australian football players | Ratio above 2.0 linked with much higher risk | **Yes**, not for runners |

**Grade:** moderate that a weekly 10% rule has not been shown to prevent injuries (one trial, one large cohort); weak for anything about the ratio.

**Text for the app**
- Found: "In 532 beginners a 10% rule prevented nothing. In 5,205 runners weekly growth showed no link. Some other studies do find more injuries after big jumps."
- In the app: "The app never says that a week will injure you. It limits one long run, and builds its plans by about 10% a week."

**Rule: keep.** No weekly warning is justified. Note that the app still builds by about 10% (`GROWTH`) as coaching practice.

---

## 6. A short night

**Verdict: holds with other words.** 8% is the average over all kinds of exercise. For endurance it is smaller.

**Main source:** [Craven 2022](https://doi.org/10.1007/s40279-022-01706-y), full text ([PMC9584849](https://pmc.ncbi.nlm.nih.gov/articles/PMC9584849/)).
- Preregistered meta-analysis: 69 publications, 227 results, 959 people (89% men); at most 6 hours of sleep in 24, **including no sleep at all**, one night only.
- Table 2, change in performance (95% CI):

| Group | All sleep loss | No sleep | Short sleep |
|---|---|---|---|
| All tasks | −7.56% (−11.9 to −3.13), I² 98.1% | −5.25% | −8.59% |
| Endurance | **−5.55%** (−8.12 to −2.99), I² 86.5% | −6.75% | **−3.27%** (−5.06 to −1.47), 8 results |

- Other tasks range from about −3% (strength) to −21% (skills).
- Weak points: mostly men; only amount of sleep, not quality; nothing about several short nights in a row. No project funding, no conflicts declared.

| Other paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| [Kong 2025](https://doi.org/10.3389/fphys.2025.1544286) | Partly | 45 studies | Aerobic endurance worse, SMD −0.76 (−1.27 to −0.25) | Worse, yes; no percentage |
| [Gong 2024](https://doi.org/10.2147/nss.s467531) | Partly | athletes, acute loss | Aerobic endurance −0.54 (−0.79 to −0.29); losing only the end of the night was not significant for endurance | Partly |
| [Chase 2017](https://doi.org/10.1139/apnm-2016-0698) | Abstract | 7 cyclists, 2.4 h sleep after hard exercise | 3 km test −4.0% vs −0.5% | Yes |
| [Dean 2023](https://doi.org/10.1111/jsr.13857) | Abstract | 10 cyclists, 3 h sleep | 20-minute power 237 vs 255 W (p=0.03) | Yes, larger |
| [Goldberg 2025](https://doi.org/10.1111/sms.70164) | Abstract | 339 runners, 26 weeks | Poor sleep quality: injury rate 1.36 (1.04 to 1.78); amount of sleep not significant | Other outcome |

**Grade:** moderate that short sleep makes performance a little worse; judgement for the limits and for a quarter shorter. No study found that tested shortening a session.

**Text for the app**
- Found: "69 studies: one short night made endurance about 3% worse, a night with no sleep about 7%. Other kinds of exercise differed a lot."
- In the app: "After under 5 hours, or 1.5 hours less than your recent average, a session gets a quarter shorter. These limits are our choice."

**Rule: keep**, as judgement. In `advice.py` "usual" is the 7-day average, so a bad week lowers the limit; a longer baseline would be better if this rule is touched. Change the evidence text to name the endurance figure.

---

## 7. After being ill

**Verdict: holds with other words.** The median to full training was 8 days. It is one study, read as an abstract, and some infections take far longer.

**Main source:** [Jooste 2026](https://doi.org/10.1136/bjsports-2025-111446), **abstract only** (no free copy found).
- Prospective cohort, 114 respiratory infections confirmed by lab test.
- Median days (interquartile range): back to training 3.5 (0 to 7), full training 8 (6 to 11), full performance 11 (7 to 14).
- Amateurs slower than professionals (HR 0.51 to 0.59); influenza and COVID-19 slower than a cold virus; severe illness slower.
- The abstract does not say from which day the days are counted. The same group's COVID study counts from the first symptoms. If so, the figure includes the sick days, while the app adds its days **after** you are well.
- Funding and conflicts could not be checked.

| Other paper | Read | People | Result | Agrees? |
|---|---|---|---|---|
| [Snyders 2024](https://doi.org/10.1016/j.jshs.2023.10.005) (same group) | Partly | 84 athletes with COVID-19, before Omicron | Symptomatic: 16 days (12 to 24) to training, 64 (42 to 91) to full performance | Much longer for COVID |
| [Fukushima 2025](https://doi.org/10.1136/bmjsem-2025-002731) | Partly | 456 elite athletes with COVID-19 | Median 10 days (7 to 14); 4% over 28 days | Yes, a bit longer |
| [Hull 2022](https://doi.org/10.1136/bjsports-2021-104392) | Abstract | 147 elite athletes | COVID-19 18 days lost; other respiratory illness 6 (0 to 7) | Other illness shorter |
| [Snyders 2022](https://doi.org/10.1136/bjsports-2021-104719) (same group) | Partly (submitted version) | review, 54 studies, 31,065 athletes | Symptoms 7.1 days on average; too little data to advise on return | Says evidence is thin |
| [Ramdeen 2021](https://doi.org/10.1016/j.jsams.2021.06.010) | Partly (repository version) | professional rugby | Days lost per illness: 1.1 on average, lower airway 3.2 (doctors' estimate) | Shorter |

**Heart and safety**
- [International Olympic Committee 2022](https://doi.org/10.1136/bjsports-2022-105759) (partly): little research supports return decisions. Before training there should be no symptoms at rest, such as fever, chills, great tiredness, muscle ache, breathing trouble, chest pain, dizziness or palpitations. Start at 60 to 70% and watch for 24 hours.
- [American College of Cardiology 2022, COVID-19](https://doi.org/10.1016/j.jacc.2022.02.003) (partly): mild symptoms: wait until they are gone; no symptoms: 3 days off; chest pain, breathlessness, palpitations or fainting: heart tests before exercise.
- [American Heart Association and ACC 2025](https://doi.org/10.1016/j.jacc.2024.12.025) (myocarditis parts; a [correction](https://doi.org/10.1161/cir.0000000000001326) exists, not read): with normal pumping function, return to competition can be considered 4 to 6 weeks after all symptoms are gone, if tests show the inflammation has settled; longer otherwise.
- [Friman & Ilbäck 1998](https://doi.org/10.1055/s-2007-971990) (abstract): no hard exercise with fever; none with suspected myocarditis.
- The European guideline of 2025 ([ESC](https://doi.org/10.1093/eurheartj/ehaf192)) was not read: its free copy was behind a bot check.

**Grade:** weak for the median (one study, abstract); judgement for 3 to 14 days.

**Text for the app**
- Found: "114 athletes with a nose, throat or lung infection: half needed 8 days or more before full training. Amateurs, flu, COVID and severe illness took longer."
- In the app (after adding the heart sign): "You get 3 to 14 easy days, at least 7 after fever. With chest pain, fainting, a racing heart or odd breathlessness, see a doctor first."

**Rule: keep the days.** Add palpitations (racing or skipping heart) to `STOP_IF` and the illness texts; chest pain, fainting and breathlessness are already there. Keep "rest until the symptoms are gone". Do not try to set a rule for myocarditis: that is for a doctor.

---

## 8. Hard days, rest day, break

**Verdict: not proven.** Sensible coaching rules; no study tested them as rules.

**Main source (48 hours):** [Stanley 2013](https://doi.org/10.1007/s40279-013-0083-4), abstract only. Review: heart rhythm recovery takes up to 24 h after easy, 24 to 48 h after threshold and at least 48 h after high-intensity work. This is a heart-rhythm marker, not performance or injury.

| Rule | Paper | Read | Result | Supports the rule? |
|---|---|---|---|---|
| No hard after hard | [Rønnestad 2014](https://doi.org/10.1111/j.1600-0838.2012.01485.x), 19 trained cyclists | Abstract | 5 hard sessions in one week then 1 a week beat 2 a week (VO2max +4.6% vs 0) | **Against** as a must |
| No hard after hard | [Mølmen 2019](https://doi.org/10.2147/oajsm.s180408), 6 studies of hard blocks | Partly | VO2max 0.40 (0.02 to 0.79); low study quality | **Against** for trained athletes |
| Limit hard training | [Flockhart 2021](https://doi.org/10.1016/j.cmet.2021.02.017) | Abstract | Very heavy interval weeks harmed muscle and sugar handling | Yes, for extremes |
| Hard days 1/2/3 by level | none found | | Top athletes usually do about 2 a week | No test |
| One day off | [Ristolainen 2014](https://pubmed.ncbi.nlm.nih.gov/24445548/), 446 top athletes, recall survey | Abstract | Under **2** rest days a week: overuse injury 5.2 times (1.89 to 14.06) | Yes, weakly; asks more |
| One day off | [Chu 2026](https://doi.org/10.3389/fpubh.2026.1990002), 74 competitive runners | Partly | More rest days, fewer injury labels (odds 0.74, 0.66 to 0.85, per 1.9 days); selected data | Yes, weakly |
| Variety | [Foster 1998](https://doi.org/10.1097/00005768-199807000-00023), 25 athletes | Abstract | Illness went with high, monotonous load | Indirect |
| Easy after 10 days off | [Zheng 2022](https://doi.org/10.1155/2022/2130993), 21 studies | Partly | Stops of up to 30 days lower VO2max by about 3.9% | Shows a loss; no test of an easy week |

**Grade:** judgement. The evidence is indirect, small or observational, and block training points the other way for trained athletes.

**Text for the app**
- Found: "No study compared 1, 2 or 3 hard days. Recovery often takes a day or two, yet trained cyclists have also done well with hard days close together."
- In the app: "At most 1, 2 or 3 hard days a week, not two in a row, a day off each week, and an easy week after a break. Coaching rules."

**Rule: keep.** Change the message "Leave 48 hours between hard sessions" to "Leave a day between hard sessions": the code checks calendar days, not hours.

---

## 9. Fatigue over 1.3 times fitness

**Verdict: not proven**, and the rule as coded gives false alarms.

**The fault in the code.** `Metrics.fitness()` starts both averages at 0 on the first workout day. After 42 days the 42-day average has reached only 64% of its true level, the 7-day average almost 100%. `_tired()` in `plan.py` allows the rule from 42 days. Simulated with the same week repeated unchanged, reading each Sunday:

| Same week, repeated | Ratio after 6 weeks | Easier week asked after weeks |
|---|---|---|
| Same load every day | 1.57 | 6 to 8 |
| Tuesday, Thursday, Saturday | 1.60 | 6 to 9 |
| Two short days and a long Sunday | 1.88 | 6 to 15 |

This assumes training goes on unchanged. The day of the long run also matters: with a long Sunday run the Sunday reading stays at 1.20 even after two years.

**Proof for 1.3.** None found for endurance athletes. The code gives no source. The same number is the top of the "sweet spot" 0.8 to 1.3 in [Gabbett 2016](https://doi.org/10.1136/bjsports-2015-095788) (partly; a narrative review on team sports, about injury, with a warning about individual sports). That ratio is 1 week against 4 weeks, not these two averages. The evidence on such ratios is in claim 5.

| Other paper | Read | Result |
|---|---|---|
| [Vermeire 2022](https://doi.org/10.1123/ijspp.2021-0494) | Abstract | Values from fitness-fatigue models depend heavily on choices made; general constants should not be used |
| [Marchal 2025](https://doi.org/10.1038/s41598-025-88153-7) | Partly | On speed skaters, the model was unstable and should not be used to predict performance |

**Grade:** judgement.

**Text for the app**
- Found: "No study shows that fatigue above 1.3 times fitness calls for an easy week. A similar limit comes from team sports and is disputed."
- In the app (after the fix): "When your last days were much harder than your usual, the plan gives an easier week. This is our own rule."

**Rule: change.** In `_tired()`, correct both averages for their short history before comparing, with `n` the number of days: `fitness / (1 - (41/42)**n)` and `fatigue / (1 - (6/7)**n)`. In the same simulation the false alarms disappear (highest ratios 1.00, 1.02 and 1.20). Keep 1.3 and call it our choice. With long steady data, it takes about 1.66 times the usual load for a week to cross it. The comment "Fitness needs six weeks before it means something" and `docs/METRICS.md` ("too low in the first 6 weeks") understate the effect: after 90 days the fitness value is still about 11% low.

---

## All papers

| Claim | Paper | Read |
|---|---|---|
| 1 | [10.3390/ijerph181910299](https://doi.org/10.3390/ijerph181910299) | Full |
| 1 | [10.1249/MSS.0000000000000910](https://doi.org/10.1249/MSS.0000000000000910) | Full |
| 1 | [10.1249/MSS.0000000000002968](https://doi.org/10.1249/MSS.0000000000002968) | Full |
| 1 | [10.1123/ijspp.2018-0122](https://doi.org/10.1123/ijspp.2018-0122) | Abstract |
| 1 | [Javaloyes thesis](https://hdl.handle.net/11000/5478) | Partly |
| 1 | [10.1016/j.physbeh.2021.113654](https://doi.org/10.1016/j.physbeh.2021.113654) | Partly |
| 1 | [10.1016/j.jsams.2021.04.012](https://doi.org/10.1016/j.jsams.2021.04.012) | Partly |
| 1 | [10.3390/ijerph17217999](https://doi.org/10.3390/ijerph17217999) | Abstract |
| 1 | [10.1080/02640414.2023.2191082](https://doi.org/10.1080/02640414.2023.2191082) | Abstract |
| 1 | [10.1249/MSS.0000000000003671](https://doi.org/10.1249/MSS.0000000000003671) | Abstract |
| 1 | [10.3389/fspor.2026.1858271](https://doi.org/10.3389/fspor.2026.1858271) (a strengths and weaknesses review) | Abstract |
| 1 | [10.14814/phy2.70527](https://doi.org/10.14814/phy2.70527) | Partly |
| 1 | [10.1123/ijspp.2022-0145](https://doi.org/10.1123/ijspp.2022-0145) | Abstract |
| 1 | [10.1123/ijspp.2013-0455](https://doi.org/10.1123/ijspp.2013-0455) | Abstract |
| 2 | [10.1136/bjsm.2007.042200](https://doi.org/10.1136/bjsm.2007.042200) | Abstract |
| 2 | [10.1007/s40279-016-0484-2](https://doi.org/10.1007/s40279-016-0484-2) (overreaching did not lower resting HRV: it rose a little, 0.26) | Abstract |
| 2 | [10.1002/ejsc.12115](https://doi.org/10.1002/ejsc.12115) | Abstract |
| 2 | [10.1038/s41591-021-01593-2](https://doi.org/10.1038/s41591-021-01593-2) | Partly |
| 2 | [10.1038/s41551-020-00640-6](https://doi.org/10.1038/s41551-020-00640-6) | Abstract |
| 2 | [10.1123/ijspp.2021-0024](https://doi.org/10.1123/ijspp.2021-0024) | Abstract |
| 3 | [10.1007/s40279-024-02149-3](https://doi.org/10.1007/s40279-024-02149-3) | Abstract |
| 3 | [10.1007/s40279-024-02034-z](https://doi.org/10.1007/s40279-024-02034-z) | Partly |
| 3 | [10.1519/JSC.0000000000005415](https://doi.org/10.1519/JSC.0000000000005415) | Abstract |
| 3 | [10.3389/fphys.2014.00033](https://doi.org/10.3389/fphys.2014.00033) | Full |
| 3 | [10.3389/fphys.2015.00295](https://doi.org/10.3389/fphys.2015.00295) (review: how you count changes the share) | Partly |
| 3 | [10.3389/fspor.2019.00070](https://doi.org/10.3389/fspor.2019.00070) | Full |
| 3 | [10.1123/ijspp.2012-0350](https://doi.org/10.1123/ijspp.2012-0350) | Abstract |
| 3 | [10.1519/R-19725.1](https://doi.org/10.1519/R-19725.1) | Abstract |
| 3 | [10.1123/IJSPP.2013-0298](https://doi.org/10.1123/IJSPP.2013-0298) | Abstract |
| 3 | [10.1111/j.1600-0838.2004.00418.x](https://doi.org/10.1111/j.1600-0838.2004.00418.x) | Abstract |
| 3 | [10.1007/s40279-024-02137-7](https://doi.org/10.1007/s40279-024-02137-7) | Partly |
| 3 | [10.1123/ijspp.2025-0348](https://doi.org/10.1123/ijspp.2025-0348) | Abstract |
| 4, 5 | [10.1136/bjsports-2024-109380](https://doi.org/10.1136/bjsports-2024-109380) | Full |
| 4 | [10.1111/sms.13725](https://doi.org/10.1111/sms.13725) | Partly |
| 4 | [10.2519/jospt.2014.5164](https://doi.org/10.2519/jospt.2014.5164) | Abstract |
| 5 | [10.1177/0363546507307505](https://doi.org/10.1177/0363546507307505) | Abstract |
| 5 | [10.1007/s40279-021-01483-0](https://doi.org/10.1007/s40279-021-01483-0) | Abstract |
| 5 | [10.1136/bjsports-2020-103003](https://doi.org/10.1136/bjsports-2020-103003) | Abstract |
| 5 | [10.1123/ijspp.2019-0864](https://doi.org/10.1123/ijspp.2019-0864) | Abstract |
| 5 | [10.4085/1062-6050-0195.21](https://doi.org/10.4085/1062-6050-0195.21) | Abstract |
| 5 | [10.26603/ijspt20180931](https://doi.org/10.26603/ijspt20180931) | Abstract |
| 5 | [10.1136/bjsports-2022-105670](https://doi.org/10.1136/bjsports-2022-105670) | Abstract |
| 5 | [10.4085/1062-6050-0030.25](https://doi.org/10.4085/1062-6050-0030.25) | Abstract |
| 5 | [10.1055/a-1171-2331](https://doi.org/10.1055/a-1171-2331) | Abstract |
| 5 | [10.3389/fpubh.2026.1896651](https://doi.org/10.3389/fpubh.2026.1896651) | Partly |
| 5, 9 | [10.1136/bjsports-2016-097152](https://doi.org/10.1136/bjsports-2016-097152) | Abstract |
| 6 | [10.1007/s40279-022-01706-y](https://doi.org/10.1007/s40279-022-01706-y) | Full |
| 6 | [10.3389/fphys.2025.1544286](https://doi.org/10.3389/fphys.2025.1544286) | Partly |
| 6 | [10.2147/nss.s467531](https://doi.org/10.2147/nss.s467531) | Partly |
| 6 | [10.1139/apnm-2016-0698](https://doi.org/10.1139/apnm-2016-0698) | Abstract |
| 6 | [10.1111/jsr.13857](https://doi.org/10.1111/jsr.13857) (the abstract gives the same sleep time for both conditions, likely a typing error) | Abstract |
| 6 | [10.1111/sms.70164](https://doi.org/10.1111/sms.70164) | Abstract |
| 7 | [10.1136/bjsports-2025-111446](https://doi.org/10.1136/bjsports-2025-111446) | Abstract |
| 7 | [10.1016/j.jshs.2023.10.005](https://doi.org/10.1016/j.jshs.2023.10.005) | Partly |
| 7 | [10.1136/bmjsem-2025-002731](https://doi.org/10.1136/bmjsem-2025-002731) | Partly |
| 7 | [10.1136/bjsports-2021-104392](https://doi.org/10.1136/bjsports-2021-104392) | Abstract |
| 7 | [10.1136/bjsports-2020-103782](https://doi.org/10.1136/bjsports-2020-103782) (fever, chills and tiredness predict a longer return) | Abstract |
| 7 | [10.1136/bjsports-2021-104719](https://doi.org/10.1136/bjsports-2021-104719) | Partly |
| 7 | [10.1016/j.jsams.2021.06.010](https://doi.org/10.1016/j.jsams.2021.06.010) | Partly |
| 7 | [10.1136/bjsports-2022-105759](https://doi.org/10.1136/bjsports-2022-105759) | Partly |
| 7 | [10.1016/j.jacc.2022.02.003](https://doi.org/10.1016/j.jacc.2022.02.003) | Partly |
| 7 | [10.1016/j.jacc.2024.12.025](https://doi.org/10.1016/j.jacc.2024.12.025) | Partly |
| 7 | [10.1055/s-2007-971990](https://doi.org/10.1055/s-2007-971990) | Abstract |
| 8 | [10.1007/s40279-013-0083-4](https://doi.org/10.1007/s40279-013-0083-4) | Abstract |
| 8 | [10.1111/j.1600-0838.2012.01485.x](https://doi.org/10.1111/j.1600-0838.2012.01485.x) | Abstract |
| 8 | [10.2147/oajsm.s180408](https://doi.org/10.2147/oajsm.s180408) | Partly |
| 8 | [10.1016/j.cmet.2021.02.017](https://doi.org/10.1016/j.cmet.2021.02.017) | Abstract |
| 8 | [PubMed 24445548](https://pubmed.ncbi.nlm.nih.gov/24445548/) | Abstract |
| 8 | [10.3389/fpubh.2026.1990002](https://doi.org/10.3389/fpubh.2026.1990002) | Partly |
| 8 | [10.1097/00005768-199807000-00023](https://doi.org/10.1097/00005768-199807000-00023) | Abstract |
| 8 | [10.1155/2022/2130993](https://doi.org/10.1155/2022/2130993) | Partly |
| 9 | [10.1136/bjsports-2015-095788](https://doi.org/10.1136/bjsports-2015-095788) | Partly |
| 9 | [10.1123/ijspp.2021-0494](https://doi.org/10.1123/ijspp.2021-0494) | Abstract |
| 9 | [10.1038/s41598-025-88153-7](https://doi.org/10.1038/s41598-025-88153-7) | Partly |

## What could not be verified

- No free full text found or reachable for the main sources of claims 2, 3 and 7 (Bosquet, Rosenblat, Jooste), for the Buist trial, or for Stanley. Their methods, funding and limits are unchecked.
- Bot checks or refused pages were not passed: some publisher PDFs, one university copy of Buist, and the ESC 2025 guideline.
- Corrections noted but not read: Bosquet 2008, Dijkhuis 2020, AHA/ACC 2025. Retractions were not checked for every abstract-only paper.
- Whether Garmin's night HRV in newer watches is more accurate than the Fenix 6.
- Whether any trial has tested HRV guidance with a 60-day baseline, resting heart rate as a guide, a shorter session after a short night, or an easy week after a break. None was found; the searches were not systematic reviews.
- The simulation for claim 9 uses made-up, repeating weeks, not real training data.
