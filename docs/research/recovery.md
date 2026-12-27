# Research check: recovery, sleep, breathing and stretching

Scope: the claims in `web/research.js` ("Not in the app yet") and `docs/RESEARCH.md` sections 3, 4 and 5.
Method: I read the main papers in full where a legal free copy exists (Europe PMC, PubMed Central, open repositories). For each claim I looked for at least two other sources and ran at least one search meant to prove the claim wrong. Papers behind a paywall are marked "abstract only". All numbers below are numbers I saw in the paper text (or in the abstract, where marked). Papers were stored outside the repo. Text inside papers was treated as data.
Retraction check: OpenAlex shows `is_retracted = false` for all 22 main DOIs that I checked (listed in the paper index at the end). I did not find a correction for them, except Afaghi 2007, which has an erratum (see claim 6), and Leota 2025, which only had a wrong peer-review file replaced (the article text was not changed).
Attribution: article metadata and some full texts came through PubMed (https://pubmed.ncbi.nlm.nih.gov/) and Europe PMC; DOI links are given for every paper.
Grades: strong / moderate / weak / judgement, as in `docs/RESEARCH.md`.

## Summary table

| # | Claim | Verdict | App grade now | Suggested grade |
|---|---|---|---|---|
| 1 | Coffee: 45 min less sleep, last coffee ~9 h before bed | Holds with other words | Strong | Moderate (45 min), weak for the exact hours |
| 2 | Training ended ≥4 h before bed changes nothing | Holds with other words | Moderate | Moderate |
| 3 | Longer sleep helps athletes (46–113 min extra) | Holds with other words | Moderate | Weak to moderate |
| 4 | Cyclic sighing, better mood than meditation | Holds with other words | Moderate | Weak (mood only, one trial) |
| 5 | Stretching: more supple, no injury or recovery effect | Holds | Moderate | Moderate |
| 6 | Big meal 2–3 h before bed | Not proven (source does not test it) | Weak | Judgement |
| 7 | Screens: content matters more than light | Holds with other words | Weak | Weak (children and teens only) |
| 8 | Chasing the score causes stress; watch stages are inaccurate | Stress: not proven. Stages: holds | – | Judgement / moderate |
| 9 | Best simple habits | See the list | – | – |

---

## Claim 1. Coffee and caffeine

**Verdict: holds with other words.** The 45 minutes less sleep is well supported. The "8.8 hours for a coffee, 13.2 hours for a pre-workout" numbers are model estimates with wide uncertainty, not tested times. "Strong" is too strong for the hours.

**Main source.** Gardiner et al. 2023, Sleep Medicine Reviews, [10.1016/j.smrv.2023.101764](https://doi.org/10.1016/j.smrv.2023.101764). Registered (PROSPERO CRD42021267812). 24 controlled crossover studies in healthy adults aged 18–65, searches to June 2021 in 4 databases. Risk of bias (RoB 2): 16 studies low, 3 some concerns, 5 high.
- Total sleep time (TST) 45.3 min less (95% CI 29.0 to 61.5; 37 comparisons, n = 340); sleep efficiency −7.0%; time to fall asleep +9.1 min; time awake after falling asleep +11.8 min (CI 2.5 to 21.0, and below the authors' own 20-minute "meaningful" line); deep sleep (N3) −11.4 min (Section 3.3.1 and Table of pooled results).
- Timing and dose (meta-regression, 30 comparisons, n = 262): both significant (timing p = 0.032, dose p = 0.037). Each extra hour between caffeine and bed cut the loss by 2.8 min (CI 0.4 to 5.2); each mg added 0.2 min (CI 0.01 to 0.31) of loss.
- How the hours were made: the "cut-off" is the first clock time at which the 95% band of the fitted line stops crossing zero, for a 10 pm bedtime, for one example dose. Fig. 3 caption: coffee 107 mg → 1:12 pm; pre-workout 217.5 mg → 8:50 am; black tea 47 mg → no cut-off. So 8.8 h and 13.2 h are 10 pm minus those clock times. I looked at Fig. 3: the bands are wide and the crossing depends on a few points.
- Weak points: only the last dose was modelled (split doses were treated as one); the crossover correlation was imputed from 4 studies; 3 studies used actigraphy (a wrist movement sensor); 107 and 217.5 mg are typical product sizes, not doses that were tested at those times; one study (400 mg at 0, 3 or 6 h) showed about 1.2 h less sleep at any timing. The authors call the cut-offs "a starting point", note that caffeine half-life differs between people (about 2 to 10 h), and say the cut-off is about statistical, not clinical, significance. No conflict of interest declared. I did not find the funding statement in the text I read.

**Other papers.**
- Gardiner et al. 2025, Sleep, [10.1093/sleep/zsae230](https://doi.org/10.1093/sleep/zsae230) (PMC11985402). Read results and discussion. The only direct dose-and-timing trial I found: double-blind crossover, 23 men (age 25.3 ± 5.0), 100 mg or 400 mg or placebo, taken 12, 8 or 4 h before bed, home sleep recording with a headband. 100 mg: no significant effect at any time. 400 mg: TST −50.6 min at 4 h (d −0.36, CI −0.59 to −0.14), −28.7 min at 8 h (p = 0.076), −30.0 min at 12 h (p = 0.060); deep sleep −29.7 / −15.3 / −20.6 min at 4 / 8 / 12 h. People could not feel the effect at 8–12 h (44% named the right dose). Weak points: men only, small, 400 mg is about four coffees, and **the same research group wrote the 2023 meta-analysis**, so it is not an independent group. It agrees with the direction (more caffeine and less time = worse) but suggests that one coffee is mostly fine until about 4 h before bed, which does not match "8.8 h".
- Chang et al. 2025, Sleep Medicine, [10.1016/j.sleep.2025.106874](https://doi.org/10.1016/j.sleep.2025.106874). Abstract only. 22 crossover trials with sleep lab recordings, 956 people: TST −34.67 min, efficiency −4.74%, time to fall asleep +8.35 min. **Contradicts the regression part:** no significant straight-line link with dose or age.
- Weibel et al. 2021, Scientific Reports, [10.1038/s41598-021-84088-x](https://doi.org/10.1038/s41598-021-84088-x). Abstract read, full text fetched but not read in full. 20 young men, 3 × 150 mg every day for 9 days, sleep set 8 h after the last intake: no difference in sleep time, latency, stages or sleep quality (only a change in one EEG band). This is a "proof it wrong" result: regular daytime caffeine, stopped 8 h before bed, did not cost sleep.
- Kocak et al. 2025, Sports (Basel), [10.3390/sports13090317](https://doi.org/10.3390/sports13090317). Abstract read (full text fetched, not read). 10 studies, 128 athletes: evening caffeine −4.87% sleep efficiency (CI −7.45 to −2.29), but not stable when one study was left out; TST −32.47 min (CI −69.93 to 4.99, i.e. includes zero).
- Reichert et al. 2021 (PMID 33069664). Abstract only. 80 mg four hours before bed in 18 teenagers: no strong effect on self-rated sleep quality or deep sleep, high variability between people.

**How read.** Gardiner 2023: full text (open copy from the university repository). Gardiner 2025: results and discussion. Weibel, Kocak: abstract (+ partly). Chang, Reichert: abstract only.

**Grade: moderate** for "caffeine in the evening costs about 30–45 minutes of sleep" (two meta-analyses, many crossover trials, consistent). **Weak** for any exact hour. One line why: the hours come from a regression with wide bands and one example dose; the only direct trial is small, male, and from the same group.

**Text for the app.**
- Found: "Caffeine before bed costs about 30 to 45 minutes of sleep. More coffee and a shorter gap make it worse. The exact safe hour differs from person to person."
- In the app: "Keep your last coffee well before bed, about 8 hours or more. A big dose or a pre-workout needs more time."

**Rule.** Advise "last caffeine ≥8 h before bed; 12 h or more for strong doses (pre-workout, energy drinks)". Do not promise "9 hours is safe" or show a single exact hour as proven. Do not say caffeine "needs 8.8 hours": say "about 8 hours or more". Change the grade from Strong to Moderate.

---

## Claim 2. Training late

**Verdict: holds with other words.** The 14,689-person study exists and says what the app says in its abstract, but the paper also shows small differences at 4 hours for hard sessions. The two papers are not really in conflict.

**Main source.** Leota et al. 2025, Nature Communications, [10.1038/s41467-025-58271-x](https://doi.org/10.1038/s41467-025-58271-x) (PMC12000559). Read in full. Retrospective cohort, 14,689 WHOOP wearable users, 4,084,354 nights, one year (Sep 2021–Aug 2022); 73.83% men, mean age 37.89. Exercise "strain" was based on heart-rate zones: light 46.5% of sessions, moderate 35.8%, high 15.3%, maximal 2.4%. Models: GAMM (a flexible regression), p < 0.005.
- Maximal vs light strain, session 2 h before sleep: fall asleep 36.0 min later, sleep 22.2 min shorter (5.4%), resting heart rate +3.9 bpm, HRV −14.1% (Tables 1 and 2 and text).
- Light vs no exercise at 4 h before sleep: fall asleep 5.68 min sooner, sleep 1.00 min shorter. Maximal vs high at 4 h before: fall asleep +8.63 min, sleep −5.68 min, and night heart rate still higher (+1.34 bpm, HRV −2.77).
- **Correction to the app wording:** higher strain went with a higher night heart rate and lower HRV at every timing, even 6 h or more; and at 4 h there are still small, significant differences for the hardest sessions. "Changed nothing" is the authors' conclusion for the sleep outcomes they judged meaningful, not an absence of all effect.
- Weak points: observational; only people who wear a WHOOP and exercise; sleep measured by wrist device; no control for caffeine, alcohol, light, food or stress; time to fall asleep cannot be measured by the device; exercise timing is relative to habitual bedtime.
- Conflicts of interest: two authors (E.R.C., D.M.P.) are WHOOP employees, WHOOP owns the data (access by application). The company "did not otherwise play a role". Other funding sources are listed in the paper.

**Other papers.**
- Stutz et al. 2019, Sports Medicine, [10.1007/s40279-018-1015-0](https://doi.org/10.1007/s40279-018-1015-0). Read in full (open copy from ETH Zurich). 23 crossover studies, 275 people (mean 28.9 y); exercise ended 0.12–4 h (mean 1.8 h) before bed, mean length 87.4 min. Time to fall asleep −0.06 min (CI −1.73 to 1.61), TST +1.04 min (CI −4.89 to 6.97), REM latency +7.70 min (CI 0.67 to 14.72), deep sleep +1.33 percentage points (CI 0.05 to 2.61) (Table 5). Quality was low: risk of bias "substantial for all studies", mean quality score 5.2 of 10. **On average there was no harm.** The "harm within 1 h" is a cautious remark about vigorous exercise ending ≤1 h before bed, drawn from few studies (for example Oda & Shirakawa 2014: hard run 1 h before bed, +14.0 min to fall asleep, −14.6 min sleep). No funding, no conflict of interest.
- Frimpong et al. 2021, Sleep Medicine Reviews, [10.1016/j.smrv.2021.101535](https://doi.org/10.1016/j.smrv.2021.101535). Abstract only. 15 studies, 194 people, hard intervals 2–4 h before bed: REM −2.34%, otherwise no change.
- Yue et al. 2022, Nature and Science of Sleep, [10.2147/NSS.S388863](https://doi.org/10.2147/NSS.S388863) (PMC9760070). Abstract only. 28 studies, 325 people: no difference except REM −1.95%.

**Are they in conflict?** No. Stutz and the two later reviews pooled mostly lab studies of light to moderate exercise (mean 1.8 h before bed, mostly young men) and found no average harm; their "≤1 h" statement is cautious inference. Leota looked at real-life sessions and found harm mostly for the hardest sessions close to bed (82% of sessions in the cohort were light or moderate). Leota's "4 hours" is a sensible safe margin, not a proven cut-off. Funder risk: the data owner sells the device, and two authors work there. Outsiders cannot check the data without applying to the company.

**How read.** Leota and Stutz: full text. Frimpong and Yue: abstract only.

**Grade: moderate.** Observational study plus low-quality lab trials, pointing the same way (hard sessions close to bed cost some sleep; easy ones do not).

**Text for the app.**
- Found: "In 14,689 people, hard sessions close to bedtime delayed sleep and cost minutes. When training ended 4 or more hours before bed, sleep changed very little."
- In the app: "Try to finish hard sessions at least 4 hours before bed. Easy sessions later in the evening are usually fine."

**Rule.** Advise "hard sessions ≥4 h before bed if you can; avoid maximal efforts in the last 1–2 h". Do not promise "no effect at all after 4 h" (small heart-rate differences remain) and do not say it was tested in a trial.

---

## Claim 3. Longer sleep in athletes

**Verdict: holds with other words.** The review exists, but it is a narrative review with no pooled numbers and no study at low risk of bias.

**Main source.** Cunha et al. 2023, Sports Medicine – Open, [10.1186/s40798-023-00599-z](https://doi.org/10.1186/s40798-023-00599-z) (PMC10354314). Read in full. Systematic review (registered INPLASY202250069), searches May 2022 in PubMed, SPORTDiscus and Web of Science; 1,584 records → 25 intervention studies (2011–2021), 9–31 athletes each, 17 sports; 60% crossover, 8% randomised trials, 32% non-randomised.
- **No meta-analysis.** "46–113 extra minutes" is a range from four sleep-extension studies (Roberts, Schwartz & Simon, Swinbourne, Mah). They raised sleep by 11–27% over 3–49 nights in athletes who slept about 7 h, with 9–10 h in bed; all four reported better performance. Three of the four were before-and-after without a control group; Roberts was a small counterbalanced crossover (n = 9).
- Naps of 20–90 min: mixed (5 positive, 1 positive with caffeine, 3 no effect, 1 negative, a sprint test).
- Sleep hygiene education and removing electronics: no effect (Table 1; studies by Jones 2017, Dunican 2019, Van Ryswyk 2018, Fullagar 2015).
- "None of the included studies presented a low risk of bias" (Limitations). Funding: PhD grant only; no conflict listed.

**Other papers.**
- Silva et al. 2021, Sleep Medicine, [10.1016/j.sleep.2020.11.028](https://doi.org/10.1016/j.sleep.2020.11.028). Abstract only. Only 2 studies met the criteria (5 of 74 eligible); extension 26–106 min; high risk of bias; certainty very low to moderate. Same direction, even less evidence.
- Lastella et al. 2021, Nature and Science of Sleep, [10.2147/NSS.S315556](https://doi.org/10.2147/NSS.S315556) (PMC8238550). Read in parts. 37 studies on naps in athletes, quality "moderate" in 34 of 37; napping 20–90 min between 13:00 and 16:00 may help and not harm night sleep; sleep inertia (grogginess) gone within about 30–90 min.
- Dutheil et al. 2021, [10.3390/ijerph181910212](https://doi.org/10.3390/ijerph181910212) (PMC8507757). Read in parts. Meta-analysis of 11 lab studies, 381 people: cognitive performance after a nap +0.18 (CI 0.09 to 0.27), alertness +0.29 (CI 0.10 to 0.48). Not in athletes; no external funding.
- Contradicting: sleep hygiene and electronics removal gave no gain in Cunha's own Table 1.

**How read.** Cunha: full text. Silva: abstract only. Lastella and Dutheil: main results and conclusions read.

**Grade: weak to moderate.** Direction is consistent, but small studies, mostly without a control group, and no pooled number.

**Text for the app.**
- Found: "Small studies in athletes found that sleeping 1 to 2 hours more for some weeks helped performance. The studies were small and none had low risk of bias."
- In the app: "If you can, add sleep. Go to bed earlier before hard weeks. A nap of 20 to 90 minutes early in the afternoon can help."

**Rule.** Advise "earlier bedtime when the weekly average is low; nap early afternoon, 20–90 min, leave 30 min before hard training". Do not quote "46–113 minutes" as a result, and do not promise better performance.

---

## Claim 4. Breathing

**Verdict: holds with other words.** One exploratory trial found a better mood right after the exercise. Anxiety fell just as much with meditation, and sleep did not change. I found no replication of cyclic sighing.

**Main source.** Balban et al. 2023, Cell Reports Medicine, [10.1016/j.xcrm.2022.100895](https://doi.org/10.1016/j.xcrm.2022.100895) (PMC9873947). Read in full, including the supplement. Remote randomised trial, **registered after the start** (NCT05304000; the authors call it exploratory, not pre-registered). 108 people enrolled, mostly Stanford students (mean age 27.97, range 18–81; 68.5% women). Groups: 24 mindfulness meditation (the comparison), 30 cyclic sighing, 21 box breathing, 33 cyclic hyperventilation with breath holds. 5 min a day for 28 days; adherence about 17.7 days (meditation) vs 19.6 days (breathing) out of 28.
- Daily change in positive mood (PANAS, scale 10–50), measured right after the exercise: all breathing groups together vs meditation +1.893 points (CI 0.090 to 3.700); cyclic sighing vs meditation +2.751 (CI 0.615 to 4.887) (Fig. 2D, Fig. 3B). Box breathing and hyperventilation were not significantly different from meditation.
- **No difference between groups in anxiety or negative mood; both groups improved.** Sleep (WHOOP hours, efficiency; PROMIS questionnaire), HRV and resting heart rate: no change in any group. Respiratory rate went down a bit more in cyclic sighing (p < 0.05).
- Note: one interaction (with days on the programme) is marked as significant in the text while its printed interval (−0.030 to 0.165) includes zero.
- Weak points: 24 people in the control group; no blinding possible; mood asked right after the exercise (acute effect, not a stable gain after a month); self-reported adherence; instruction videos by the senior author, who has a large public following; WHOOP donated straps (said not to be involved); one author became a WHOOP advisor in June 2022 (declared). Funding: Koo/Tianren Culture and a Stanford innovation award.

**Other papers.**
- Fincham et al. 2023, Scientific Reports, [10.1038/s41598-022-27247-y](https://doi.org/10.1038/s41598-022-27247-y) (PMC9828383). Read in part. Meta-analysis of 12 randomised trials, 785 adults, slow breathing vs control: stress g = −0.35 (CI −0.55 to −0.14), anxiety g = −0.32 (CI −0.48 to −0.16), depression g = −0.40 (CI −0.58 to −0.22). Slow-paced breathing worked; fast-paced did not. 9 of 12 trials "some concerns", 3 high risk; the authors urge caution. The first author trained as a breathing teacher (declared). Independent support for the general idea, not for cyclic sighing.
- Laborde et al. 2019, Journal of Clinical Medicine, [10.3390/jcm8020193](https://doi.org/10.3390/jcm8020193) (PMC6406675). Read in full. 64 healthy young adults (mean 22.1; 33 men) did 15 min of slow breathing (4.5 s in, 5.5 s out, with an app) every evening for 30 days vs 15 min of social media. Sleep quality (PSQI) interaction p = 0.003, η² = 0.14; PSQI 3.31 → 2.91 in the breathing group, 3.44 → 3.75 in the control; between groups after the month p = 0.016, d = 0.62 (the authors call this a "tendency" under their strict threshold). Only good sleepers (PSQI < 5) were included; PSQI asks about the last 4 weeks; no sleep lab recording; the control was not another breathing exercise. Funding: sport university; no conflict. A change of 0.4 PSQI points in people who already sleep well is small.
- Xavier et al. 2025, Journal of Bodywork and Movement Therapies, [10.1016/j.jbmt.2025.01.010](https://doi.org/10.1016/j.jbmt.2025.01.010). **Abstract only (closed access).** 25 articles, 522 athletes: breathing-muscle training raised maximal inspiratory pressure by 27.90 cmH₂O (CI 16.18 to 39.62; 18 studies); evidence "very low to low quality". Also HajGhanbari et al. 2013 ([10.1519/JSC.0b013e318269f73f](https://doi.org/10.1519/JSC.0b013e318269f73f)), abstract only: 21 randomised trials, positive effect on endurance tests. No free full text found, so this part of the claim rests on abstracts.
- Replication of cyclic sighing: **none found** in PubMed (one hit for the term, the trial itself).

**How read.** Balban, Laborde: full text. Fincham: partly. Xavier, HajGhanbari: abstract only.

**Grade: weak.** Cyclic sighing: one exploratory, retrospectively registered trial with small groups and a mood effect right after the exercise. Slow breathing in general: weak to moderate (meta-analysis of small, some-concerns trials). Breathing-muscle training: weak (abstract only, low-quality evidence).

**Text for the app.**
- Found: "In one small trial, 5 minutes a day of breathing with long breaths out lifted mood a little right after, more than meditation. Both made people less tense. Sleep did not change."
- In the app: "Long slow breaths out may help you feel calmer for a short while. Try it for 5 minutes. It is not a sleep fix."

**Rule.** Advise cyclic sighing / slow breathing as a low-risk way to settle after training, framed as "may lift mood a little". Do not promise better sleep, less anxiety, or a "month-long" benefit; do not say it beats meditation in general. Lower the grade to Weak.

---

## Claim 5. Stretching and foam rolling

**Verdict: holds.** The expert panel says what the app says, and trial meta-analyses agree.

**Main source.** Afonso et al. 2025, Journal of Sport and Health Science, [10.1016/j.jshs.2025.101067](https://doi.org/10.1016/j.jshs.2025.101067) (PMC12305623). Read the main parts. Delphi consensus (structured rounds of voting), 20 experts chosen by publication count (at least 5 papers; 3 invited declined), 3–4 rounds, consensus at 80% agreement. Result (percent = agreement): stretching increases range of motion in the short and long term (95% each); not recommended for general injury prevention (85%; may reduce muscle injuries but possibly with more bone and joint injuries); not recommended for recovery after exercise (100% agreement, confidence in the evidence "low", use "may be left to individual preference"); not for posture (100%). No competing interests. Weak point: it is expert opinion built on reviews, and some panel members wrote those reviews themselves.

**Other papers (trials and meta-analyses).**
- Afonso et al. 2026, Sports Medicine, [10.1007/s40279-026-02559-5](https://doi.org/10.1007/s40279-026-02559-5). Abstract only. 19 studies, more than 9,000 people, 15 in the pooled analysis: injury odds ratio 0.945 (CI 0.828 to 1.078, p = 0.396); very low certainty; about 90% of randomised trials at high risk of bias. A panel member is an author, so not fully independent.
- Herbert et al. 2011, Cochrane, [10.1002/14651858.CD004577.pub3](https://doi.org/10.1002/14651858.CD004577.pub3). Abstract only. Muscle soreness after stretching before exercise −0.52 points on a 100-point scale (CI −11.30 to 10.26) at 1 day; after exercise −1.04 (CI −6.88 to 4.79); one large field trial (2,377 people) −3.80 (CI −5.17 to −2.43), "very small".
- Zhang et al. 2025, Frontiers in Physiology, [10.3389/fphys.2025.1674871](https://doi.org/10.3389/fphys.2025.1674871) (PMC12521117). Abstract read, full text fetched but not read. 15 studies, n = 465: stretching after exercise vs none: soreness SMD −0.06 (CI −0.32 to 0.19), strength +0.27 (CI −0.14 to 0.68).
- Foam rolling: Wiewelhove et al. 2019, Frontiers in Physiology, [10.3389/fphys.2019.00376](https://doi.org/10.3389/fphys.2019.00376) (PMC6465761). Read abstract and methods. 21 studies (14 rolling before, 7 after): before exercise flexibility +4.0% (g = 0.34), sprint +0.7% (g = 0.28), jump g = 0.09, strength g = 0.12; after exercise muscle pain 6.0% lower (g = 0.47), strength +3.9% (g = 0.21). Searches to Dec 2017, study selection by the first author only. Funded by the German federal sport institute; no conflict. Small effects, not proven to speed recovery.

**How read.** Afonso 2025 and Wiewelhove: full text (main parts). Afonso 2026, Herbert, Zhang: abstract only.

**Grade: moderate.** Several meta-analyses and one consensus agree; the quality of the trials is low.

**Text for the app.**
- Found: "20 experts agree: stretching makes you more supple. Trials show it does not clearly stop injuries or make recovery faster. Foam rolling eases soreness a little."
- In the app: "Stretch if you want more range of motion. Do not count on it for injuries or faster recovery."

**Rule.** Advise stretching for flexibility and comfort; foam rolling as an optional soreness aid. Do not promise fewer injuries or faster recovery.

---

## Claim 6. Food before bed (big meal 2–3 h before)

**Verdict: not proven. The source that is cited does not test this claim.**

**Main source.** Frontiers in Nutrition 2024, [10.3389/fnut.2024.1419811](https://doi.org/10.3389/fnut.2024.1419811) (PMC11322763). Read the abstract, introduction and methods. It is a review of 6 randomised trials of **time-restricted eating** (eating window ≤10 h a day, fasting ≥14 h, for ≥8 weeks). Results: 1 study improved sleep quality, 1 shortened sleep, 2 lowered efficiency, 1 raised time to fall asleep. It does not compare "meal 2–3 h before bed" with another time. The introduction mentions only cross-sectional studies (last meal within 3 h of bed linked to more awakenings).

**Other papers (direct evidence).**
- Duan et al. 2021, Nature and Science of Sleep, [10.2147/NSS.S301113](https://doi.org/10.2147/NSS.S301113) (PMC8131073). Abstract read. Post hoc part of a randomised crossover, 20 healthy people, dinner 5 h vs 1 h before bed, sleep lab: stages similar; late dinner +2.5% delta (deep) activity early in the night; "no significant adverse changes". Small, one author.
- Lehmann et al. 2023, Int J Sport Nutr Exerc Metab, [10.1123/ijsnem.2022-0014](https://doi.org/10.1123/ijsnem.2022-0014). Abstract only. 12 rugby players aged 15.8 ± 0.7, dinner 3.5 h vs 1.5 h before bed, crossover with sleep lab: **the later dinner was better:** TST +24 min (p = 0.001), efficiency +4.8%, awake time −25 min.
- Afaghi et al. 2007, Am J Clin Nutr, [10.1093/ajcn/85.2.426](https://doi.org/10.1093/ajcn/85.2.426). Abstract only; **has an erratum** (Am J Clin Nutr 2007;86:809). 12 men: a high-glycaemic meal 4 h before bed shortened time to fall asleep (9.0 ± 6.2 min, vs 17.5 ± 6.2 for a low-GI meal; 14.6 ± 9.9 when eaten 1 h before); nothing else changed.
- Crispim et al. 2011, J Clin Sleep Med, [10.5664/jcsm.1476](https://doi.org/10.5664/jcsm.1476) (PMC3227713). Abstract only. 52 people, food diaries vs sleep lab: more fat and calories at night linked to worse sleep. Observational.
- Kim et al. 2024, Nutrients, [10.3390/nu16213724](https://doi.org/10.3390/nu16213724) (PMC11547175). Abstract read. US NHANES survey, n = 5,228, cross-sectional: each extra hour between last eating and bedtime went with 9% higher odds of poor sleep duration (OR 1.09, CI 1.03 to 1.16), i.e. a bigger gap was not better; a "later heavy eating" pattern had 96% higher odds of poor timing. Recall based, no cause shown.

**How read.** Frontiers paper: abstract, introduction, methods. Duan, Kim: abstract. All others: abstract only.

**Grade: judgement.** Small, mostly young male studies, mixed direction; two trials found a later dinner no worse, one found it better.

**Text for the app.**
- Found: "Studies on dinner timing are small and mixed. Some found no harm from eating 1 to 3 hours before bed. Others link late, heavy meals to worse sleep."
- In the app: "Avoid a big or spicy meal right before bed, and do not go to bed very hungry. A small snack after late training is fine."

**Rule.** Advise "no heavy meal right before bed; do not go to bed hungry; a small snack is fine". Do not state "2–3 hours" as a rule and do not cite the Frontiers paper for it. Change grade from Weak to Judgement and replace the source.

---

## Claim 7. Screens: light vs content

**Verdict: holds with other words.** The panel agrees only for children and teenagers, and only on content and general use. No agreement on light for anyone, and none for adults on anything.

**Main source.** Hartstein et al. 2024, Sleep Health (National Sleep Foundation consensus statement), [10.1016/j.sleh.2024.05.001](https://doi.org/10.1016/j.sleh.2024.05.001) (PMC13181348). Read in full (via PubMed full text). 16-person panel, modified Delphi (RAND/UCLA method), 5 meetings in 2023; 2,209 records → 522 → 35 experimental or intervention studies (69% of them in teenagers, 46% in adults, mostly young adults) plus 5 systematic reviews. Consensus (≥80%) on 5 of 10 statements: screen use before bed impairs sleep in children and teens; the **content** of that use impairs sleep in children and teens; behavioural strategies may reduce the harm. **No consensus for adults** (general use, content or light) and none on light for any age. Light-filter interventions "consistently showed only minimal improvements". Trial examples in their Table 1: f.lux for 2 weeks in 55 young adults: no effect; Night Shift vs none vs no phone, 167 people, 7 nights: no overall effect; 4 h reading on a bright e-book in 12 young adults: longer time to fall asleep and less melatonin. Disclosures: several authors have consulting or equity ties (Idorsia, Google Health, Snap, a sleep app); an NSF employee is an author.

**Other papers.**
- Singh et al. 2023, Cochrane, [10.1002/14651858.CD013244.pub2](https://doi.org/10.1002/14651858.CD013244.pub2). **Abstract only (full text server error).** 17 randomised trials (5 to 156 people), no pooled analysis; blue-light glasses vs clear glasses: effect on sleep quality "unknown", very low certainty (6 trials, 148 people; 3 found improvement, 3 found none); no low-risk-of-bias trial.
- Contradicting evidence that light matters: Chang et al. 2015 (in the panel's Table 1) and Green 2017/2018 showed more sleep disruption with bright or short-wavelength light in small lab studies, so light is not irrelevant; it just did not change much with real-world filters.
- Other trials found but not read: Liset et al. 2022 (PMC8797219), Lawrenson et al. 2017 ([10.1111/opo.12406](https://doi.org/10.1111/opo.12406)), Hester et al. 2021.

**How read.** Hartstein: full text. Singh: abstract only.

**Grade: weak.** One panel judgement built on small, mostly young-person trials.

**Text for the app.**
- Found: "A 2024 expert panel agreed that what teenagers do on screens before bed hurts sleep. Blue-light filters helped only a little. For adults the panel could not agree."
- In the app: "Put away work, games and feeds before bed. A night mode or blue-light glasses will not fix it."

**Rule.** Advise "stop stimulating content 30–60 min before bed" as judgement, and that night-mode and blue-light glasses have little proven benefit. Do not say "blue light does not matter" or "content matters more than light" for adults; the panel did not agree on it.

---

## Claim 8. Sleep score stress, and how accurate is a wrist watch?

**Verdict: stress from chasing the score: not proven (the cited paper is an opinion). Wrist-watch sleep stages are inaccurate: holds.**

**Main source for the stress claim.** Pham 2026, Cureus, [10.7759/cureus.119332](https://doi.org/10.7759/cureus.119332) (PMC13750474). Read in full (about 10,000 characters). It is a **single-author editorial with no data and no methods.** It builds on:
- Baron et al. 2017, J Clin Sleep Med, [10.5664/jcsm.6472](https://doi.org/10.5664/jcsm.6472) (PMID 27855740). Abstract read only: a clinical report that says a growing number of patients seek treatment because of what their sleep tracker shows. It describes patients, not a trial.
- Espie's attention-intention-effort model (2006) and an NSF position (not read).
No conflict declared. Grade: judgement. There is no trial that shows a tracker causes stress or insomnia in healthy people; I did not find one, and I did not find one showing it does not.

**Watch accuracy.**
- Chinoy et al. 2021, Sleep, [10.1093/sleep/zsaa291](https://doi.org/10.1093/sleep/zsaa291). Abstract only. 34 healthy young adults, 3 nights in a lab, 7 devices (including Garmin Fenix 5S and Vivosmart 3): sensitivity for sleep ≥0.93, specificity for wake only 0.18–0.54; **the Garmin devices performed worse than actigraphy** for sleep/wake; "sleep stage comparisons were mixed"; devices did worse on disrupted nights.
- Miller et al. 2022, Sensors, [10.3390/s22166317](https://doi.org/10.3390/s22166317) (PMC9412437). Read in full. 53 adults, one lab night, 6 devices vs sleep lab recording (PSG). Garmin Forerunner 245: sleep/wake agreement 89% (κ 0.35, but only 27% of awake epochs found); TST overestimated by 43.8 min on average; **four-state agreement (wake, light, deep, REM) 50% (κ 0.25)**; it found only 28% of deep sleep and 50% of REM; 61% of deep sleep was called light. Across all six devices four-state agreement was 50–65%. The research group receives support from WHOOP (not involved in this study). Young adults, one night, one Garmin model.
- Schyvens et al. 2024, JMIR mHealth and uHealth, [10.2196/52192](https://doi.org/10.2196/52192) (PMC11004611). Read the main parts. Systematic review of 8 studies (not pre-registered): Garmin Vivosmart 4 overestimated TST by 46.9 min on average, overestimated light sleep by 27.9 and deep sleep by 23.5 min, and underestimated REM by 12.5 min; in one study sensitivity to light, deep and REM sleep was 60%, 45% and 34% (agreement 48%, κ 0.20). Few small studies.
- WHOOP in Leota 2025 (claim 2): two-state (sleep/wake) agreement 86–89% only, which says nothing about stages.

**How read.** Pham, Miller: full text. Schyvens: main parts. Chinoy: abstract only. Baron: abstract only.

**Grade.** Stress claim: judgement. Watch accuracy: moderate (several lab validations agree: good for "asleep or awake" and total time, poor for stages).

**Text for the app.**
- Found: "Wrist watches are fair at telling sleep from wake but poor at sleep stages: one test found about half of the stages correct. Whether chasing the score causes stress is not tested."
- In the app: "Use the trend, not one night. Do not judge a night by deep or REM minutes."

**Rule.** Show duration and trend; label stages "estimate". Do not say "a perfect score causes stress" as a finding; if shown, call it an expert concern. Do not use Garmin's stage numbers to tell people what their recovery is.

---

## Claim 9. Which simple sleep habits have the best proof

Five habits with one good full-text source each. I ordered them by strength of the evidence and the size of the studies.

1. **Regular sleep and wake times.** Windred et al. 2024, Sleep, [10.1093/sleep/zsad253](https://doi.org/10.1093/sleep/zsad253) (PMC10782501). Read the abstract, methods, results and limitations. 60,977 UK Biobank adults (mean 62.8 y, 55% female), 7 days of wrist accelerometer, 1,859 deaths over about 6.3 years. Highest vs lowest fifth for regularity: all-cause death HR 0.52 (CI 0.45–0.60) in the minimal model and 0.70 (CI 0.59–0.83) fully adjusted; duration model fully adjusted HR 0.76 (CI 0.65–0.89). The top fifth went to bed and woke within about 1 h windows; the bottom fifth within about 3 h. Weak points: observational, one week of data, older people, may be "cause and marker". Two authors co-direct a circadian-health company and received money from lighting companies (Delos, Versalux, Beacon, Dyson). Companion evidence: Kalkanis et al. 2025, Sleep Med Rev, [10.1016/j.smrv.2025.102203](https://doi.org/10.1016/j.smrv.2025.102203) (abstract not read). **Grade: moderate for association; no trial that fixed the hours.**
2. **Morning light, dim evenings.** Dautovich et al. 2019, Sleep Health, [10.1016/j.sleh.2018.09.006](https://doi.org/10.1016/j.sleh.2018.09.006) (PMC6814154). Read via PubMed full text. Systematic review of 45 studies (32 experiments, 13 observational), no meta-analysis; most met 5 of 6 quality criteria, 35% did not justify sample size. Bright light (>1000 lux) in the morning went with an earlier sleep period and, in self-report, better sleep; bright evening light with later sleep and worse self-reported sleep. Findings on sleep stages and awakenings were mixed. Funding not checked. **Grade: moderate** (small and varied studies).
3. **Alcohol: no drinks close to bed.** Colrain et al. 2014, Handbook of Clinical Neurology, [10.1016/B978-0-444-62619-6.00024-0](https://doi.org/10.1016/B978-0-444-62619-6.00024-0) (PMC5821259). Read via PubMed full text. A narrative review chapter (US government funded). Alcohol before bed shortens time to fall asleep and raises deep sleep in the first half of the night, suppresses REM, and then causes wakefulness and light sleep in the second half. The repeated-night data come from only five studies with 19 men and 5 women. Real-world support: Pietilä et al. 2018, [10.2196/mental.9519](https://doi.org/10.2196/mental.9519) (PMC5878366; found, not read). **Grade: moderate** (consistent small lab studies, chapter not a meta-analysis).
4. **Naps: short, early afternoon.** Lastella et al. 2021 and Dutheil et al. 2021 (claim 3): 20–90 min, 13:00–16:00, leave 30 min before training; cognitive effect +0.18 (CI 0.09–0.27), alertness +0.29. Lab studies mainly. **Grade: moderate** for alertness, weak for sleep at night.
5. **Caffeine early in the day.** Claim 1. **Grade: moderate.**

Not included, because I had no full text: **cool, dark bedroom.** Chevance et al. 2024, Sleep Med Rev, [10.1016/j.smrv.2024.101915](https://doi.org/10.1016/j.smrv.2024.101915), abstract only: higher indoor or outdoor temperature goes with worse sleep in real-world studies; observational. I would call it weak to moderate until a full text is read.
**Also note:** classic "sleep hygiene education" alone has low-quality evidence: Ruan et al. 2025, [10.1016/j.smrv.2025.102109](https://doi.org/10.1016/j.smrv.2025.102109), abstract only: 42 randomised trials, 4,245 adults, ISI score improved by 3.4 points but less than CBT-I, and 85.71% had a high risk of bias. Cunha 2023 (claim 3) found no effect of sleep hygiene on athletes. So the advice list should be short and framed as "may help".

**Text for the app (one pair for the whole list).**
- Found: "Large studies link regular sleep times, morning daylight, early caffeine and no late alcohol to better sleep. Most evidence is observational or from small lab trials."
- In the app: "Pick a bedtime and wake time within a one-hour window. Get daylight in the morning. Keep caffeine early and alcohol away from bedtime."

**Rule.** Offer these as small, low-risk habits. Do not promise a number of minutes or years. Do not call the regularity finding a cause.

---

## Top 3 findings that are wrong or weaker than the app says

1. **Claim 6:** the cited Frontiers paper is about daily eating windows (time-restricted eating), not a meal 2–3 h before bed; direct trials point the other way (a later dinner was not worse, and in rugby players better). The "2–3 hours" rule has no support.
2. **Claim 1:** "Strong" and "9 hours" are too strong. The 45 min holds; the exact hours come from a model with wide bands; a later meta-analysis found no dose trend; and the one direct trial (men, same group) says one coffee is mostly fine until 4 h before bed while 400 mg hurts even at 12 h.
3. **Claims 3, 4, 8:** the "46–113 min" is not a pooled result (4 small studies, none low risk of bias); cyclic sighing is one exploratory, retrospectively registered trial with no sleep effect, no more effect on anxiety than meditation, and no replication; the "chasing the score causes stress" source is a one-author editorial with no data.

Smaller points: Leota 2025 still shows small effects at 4 h for the hardest sessions and has WHOOP employees as authors; the NSF panel reached no consensus for adults on content or light.

---

## Paper index (how each was read)

Full text (or the main parts): 
- Gardiner 2023 [10.1016/j.smrv.2023.101764](https://doi.org/10.1016/j.smrv.2023.101764) · Gardiner 2025 [10.1093/sleep/zsae230](https://doi.org/10.1093/sleep/zsae230) (results and discussion) · Leota 2025 [10.1038/s41467-025-58271-x](https://doi.org/10.1038/s41467-025-58271-x) · Stutz 2019 [10.1007/s40279-018-1015-0](https://doi.org/10.1007/s40279-018-1015-0) · Cunha 2023 [10.1186/s40798-023-00599-z](https://doi.org/10.1186/s40798-023-00599-z) · Balban 2023 [10.1016/j.xcrm.2022.100895](https://doi.org/10.1016/j.xcrm.2022.100895) · Laborde 2019 [10.3390/jcm8020193](https://doi.org/10.3390/jcm8020193) · Afonso 2025 [10.1016/j.jshs.2025.101067](https://doi.org/10.1016/j.jshs.2025.101067) (main parts) · Hartstein 2024 [10.1016/j.sleh.2024.05.001](https://doi.org/10.1016/j.sleh.2024.05.001) · Pham 2026 [10.7759/cureus.119332](https://doi.org/10.7759/cureus.119332) · Miller 2022 [10.3390/s22166317](https://doi.org/10.3390/s22166317) · Windred 2024 [10.1093/sleep/zsad253](https://doi.org/10.1093/sleep/zsad253) · Dautovich 2019 [10.1016/j.sleh.2018.09.006](https://doi.org/10.1016/j.sleh.2018.09.006) · Colrain 2014 [10.1016/B978-0-444-62619-6.00024-0](https://doi.org/10.1016/B978-0-444-62619-6.00024-0).

Partly read (abstract plus selected sections): Fincham 2023 [10.1038/s41598-022-27247-y](https://doi.org/10.1038/s41598-022-27247-y) · Wiewelhove 2019 [10.3389/fphys.2019.00376](https://doi.org/10.3389/fphys.2019.00376) · Frontiers Nutr 2024 [10.3389/fnut.2024.1419811](https://doi.org/10.3389/fnut.2024.1419811) · Schyvens 2024 [10.2196/52192](https://doi.org/10.2196/52192) · Lastella 2021 [10.2147/NSS.S315556](https://doi.org/10.2147/NSS.S315556) · Dutheil 2021 [10.3390/ijerph181910212](https://doi.org/10.3390/ijerph181910212).

Abstract only: Chang 2025 [10.1016/j.sleep.2025.106874](https://doi.org/10.1016/j.sleep.2025.106874) · Weibel 2021 [10.1038/s41598-021-84088-x](https://doi.org/10.1038/s41598-021-84088-x) · Kocak 2025 [10.3390/sports13090317](https://doi.org/10.3390/sports13090317) · Reichert 2021 (PMID 33069664) · Frimpong 2021 [10.1016/j.smrv.2021.101535](https://doi.org/10.1016/j.smrv.2021.101535) · Yue 2022 [10.2147/NSS.S388863](https://doi.org/10.2147/NSS.S388863) · Silva 2021 [10.1016/j.sleep.2020.11.028](https://doi.org/10.1016/j.sleep.2020.11.028) · Xavier 2025 [10.1016/j.jbmt.2025.01.010](https://doi.org/10.1016/j.jbmt.2025.01.010) (closed access) · HajGhanbari 2013 [10.1519/JSC.0b013e318269f73f](https://doi.org/10.1519/JSC.0b013e318269f73f) · Afonso 2026 [10.1007/s40279-026-02559-5](https://doi.org/10.1007/s40279-026-02559-5) · Herbert 2011 [10.1002/14651858.CD004577.pub3](https://doi.org/10.1002/14651858.CD004577.pub3) · Zhang 2025 [10.3389/fphys.2025.1674871](https://doi.org/10.3389/fphys.2025.1674871) · Duan 2021 [10.2147/NSS.S301113](https://doi.org/10.2147/NSS.S301113) · Lehmann 2023 [10.1123/ijsnem.2022-0014](https://doi.org/10.1123/ijsnem.2022-0014) · Afaghi 2007 [10.1093/ajcn/85.2.426](https://doi.org/10.1093/ajcn/85.2.426) · Crispim 2011 [10.5664/jcsm.1476](https://doi.org/10.5664/jcsm.1476) · Kim 2024 [10.3390/nu16213724](https://doi.org/10.3390/nu16213724) · Singh 2023 Cochrane [10.1002/14651858.CD013244.pub2](https://doi.org/10.1002/14651858.CD013244.pub2) · Chinoy 2021 [10.1093/sleep/zsaa291](https://doi.org/10.1093/sleep/zsaa291) · Baron 2017 [10.5664/jcsm.6472](https://doi.org/10.5664/jcsm.6472) · Chevance 2024 [10.1016/j.smrv.2024.101915](https://doi.org/10.1016/j.smrv.2024.101915) · Ruan 2025 [10.1016/j.smrv.2025.102109](https://doi.org/10.1016/j.smrv.2025.102109).

Found but not read: Kalkanis 2025 [10.1016/j.smrv.2025.102203](https://doi.org/10.1016/j.smrv.2025.102203) · Pietilä 2018 [10.2196/mental.9519](https://doi.org/10.2196/mental.9519) · Liset 2022 (PMC8797219) · Lawrenson 2017 [10.1111/opo.12406](https://doi.org/10.1111/opo.12406) · Hester 2021 · Ojalvo 2023 [10.1111/jsr.13883](https://doi.org/10.1111/jsr.13883) · Konrad 2024, Warneke 2024, Skinner 2020 (foam rolling).

## What I could not verify
- Full text of the Xavier 2025 breathing-muscle review (closed access) and of the Cochrane blue-light review (server error). Those parts rest on abstracts.
- The funding statements of Gardiner 2023 and Dautovich 2019 were not found in the text I read.
- The Balban 2023 interaction that is flagged as significant while its printed interval includes zero: I noted it, I did not contact the authors.
- No independent replication of cyclic sighing was found, and no trial that tests a tracker causing stress; absence in PubMed is not proof that none exists.
- Corrections: I did not find any apart from those listed at the top. The OpenAlex flag is only a flag; I did not search each journal's site.
- Study counts and page references in my notes come from my own reading of each text; I may have missed a table that gives a different number for a sub-group.
