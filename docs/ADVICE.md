# How the advice works

`vo2ss today` tells you what to train today and why. Fixed rules decide, not AI, so the same data
always gives the same advice, and every rule has a test.

Two steps: the rules decide **how hard today may be**, then your goal decides **which session** fits.

Have you made a [training plan](TRAINING_PLAN.md)? Then the plan chooses the session, and the rules below
can still make it easier.

## How hard may it be?

The strictest rule wins.

| Rule | What happens | Based on |
|---|---|---|
| You are ill or injured | Rest | Judgement |
| Symptoms during exercise | Rest until a doctor says yes | Judgement |
| Heart, kidney or metabolic disease | Easy only until a doctor says yes | Judgement |
| Health questions not answered | Easy only | Judgement |
| Back from illness or injury | Easy for as many days as it lasted: at least 3, at least 7 after a fever or injury, at most 14. The first half is half as long | Judgement [1] |
| Less than 4 weeks of data, or under 6 workouts in them | Easy, and one tempo session a week | Judgement |
| Fewer than 4 workouts of this sport in 4 weeks | Easy only | Judgement |
| 10 days or more without training | Easy for a week | Judgement |
| HRV of the last 7 days below your normal range | Easy. Recovery only if your resting heart rate is high too | Moderate [2] |
| Resting heart rate high, and no HRV | Easy | Judgement |
| One short night (under 5 hours, or 1.5 hours below your normal) | Same session, a quarter shorter | Moderate that sleep matters: about 3% worse on endurance [3], judgement for the quarter |
| You already trained today | Rest | Judgement |
| Enough days this week | Rest. You choose the number, or the app takes one more than you are used to. Never 7 | Judgement |
| Hard session yesterday | Easy | Judgement |
| Enough hard days this week: 1 for beginners, 2 normally, 3 for competitive athletes | Easy | Judgement |
| Under 70% of the last 4 weeks was easy | Easy | Moderate that most should be easy [4], judgement for the 70% |

## Which session?

- **Hard or moderate allowed:** your goal has a list, and the session you did not do for the longest time comes
  first. *fitness*: tempo, threshold, VO2max. *short*: VO2max, threshold. *long*: threshold, tempo. *ftp*:
  threshold, VO2max, tempo. Competitive athletes get no tempo, because polarized training may suit them better [4].
- **Only easy allowed:** a long session if you had none in the last week, else a normal easy one.
- **Runs** never go more than 10% over your longest run in 30 days. A bigger jump came with more injuries [5].
- **Time:** intervals are added or dropped to fit your minutes. Too little time gives an easy session.
- **More than one sport:** hard days are spread over your sports. A sport you have not done for a while comes
  back as an easy session, about once a week.

You always see an easier option. A harder one only shows up if the rules allow it.

## The workouts

| Session | Ride (of FTP) | Run (of threshold speed) |
|---|---|---|
| Recovery | 40–55% | 60–72% |
| Easy and long | 56–75% | 70–80% |
| Tempo | 2–4 × 12 min, 80–90% | 2–3 × 10 min, 88–93% |
| Threshold | 2–5 × 8 min, 95–100% | 3–5 × 6 min, 96–100% |
| Long intervals | 3–6 × 4 min, 106–115% | 3–6 × 3 min, 102–107% |
| Short intervals | 2–4 × (12 × 30 s), 110–120% | 2–3 × (10 × 30 s), 105–112% |

Swimming has the same kinds, in shorter repeats with rest at the wall. Watches rarely measure heart rate
in the pool, so swim sessions go by feeling. The app assumes that you did the swim it gave you that day.
Strength is 20 to 40 minutes for the whole body, twice a week, and only comes from the plan.

These are normal coaching sessions, not proven recipes. For race times no interval format is proven best, and long
and short ones both raise VO2max [6], so they count as equals. Targets are in watts or pace. If the app does
not know your threshold, easy parts get a heart rate and hard parts only a feeling.

## What it does not do yet

- Strength in more detail, mobility, breathing and sleep advice come in step 5.
- It has been tested with made-up data and one real Garmin account, not yet by people who follow it for weeks.

## Sources

How well each one was read, and which studies say something else, is in [research/today.md](research/today.md) and
[research/plan.md](research/plan.md).

1. [Return to sport after respiratory infection, 2026](https://doi.org/10.1136/bjsports-2025-111446). It shows
   that recovery often takes over a week. It does not prove our number of days.
2. [HRV-guided training, meta-analysis, 2021](https://doi.org/10.3390/ijerph181910299)
3. [Sleep loss and performance, meta-analysis, 2022](https://doi.org/10.1007/s40279-022-01706-y)
4. [Training intensity distribution, network meta-analysis, 2025](https://doi.org/10.1007/s40279-024-02149-3)
5. [How much running is too much?, 2025](https://doi.org/10.1136/bjsports-2024-109380)
6. [Interval length and VO2max, meta-analysis, 2019](https://doi.org/10.1016/j.jsams.2019.01.013) and
   [intervals in trained athletes, meta-analysis, 2025](https://doi.org/10.3389/fphys.2024.1486526)
