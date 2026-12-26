# How the training plan works

`vo2ss plan` shows the coming weeks: until your next race, or four weeks if you have none. Fixed rules
make it, not AI.

## What you tell the app

`vo2ss setup` asks for it:

- **Sports you can do:** run, ride, swim, strength. You only get sessions for these.
- **Minutes you have on each day.** A day without time stays free.
- **Most training days a week, your goal and your level.**

If you want, add races, holidays and weekly activities such as football. Everything else comes from your
data: how much you train, your longest sessions, which sports you are used to, fitness and fatigue, HRV,
and how much of your training was easy.

## It changes with you

The app stores no plan. It makes the plan again each time, from what you really did. If you follow it, the
week stays the same. If you miss a session, the rest of the week is not made harder to catch up.

`vo2ss today` gives the session from the plan. The [rules for today](ADVICE.md) can only make it easier, for
example when your HRV is low or you are ill.

## The rules

| Rule | Based on |
|---|---|
| Your first week starts from what you usually train, or 75 minutes if you are new | Judgement |
| Then up to about 10% more each week, as far as your time allows | Judgement |
| After three building weeks comes one of 65%, if you train 3 hours a week or more | Judgement [1] |
| Low HRV, or fatigue over 1.3 times your fitness, gives an easier week now | Judgement |
| A run is at most 10% longer than your longest in 30 days | Moderate [2] |
| Hard days are never next to each other: 1 a week for beginners, 2 normally, 3 for competitive athletes | Judgement |
| At most a quarter of the week's time is hard work, except in a week with one hard session or before a race | Judgement, moderate that most should be easy [3] |
| Never more than 6 days in a row | Judgement |
| A sport you are new to starts easy, once a week | Judgement |
| Strength twice a week, not on the day before a hard or long session | Judgement for the days |
| After 10 days or more without training, a week of easy sessions | Judgement |

The long session gets the day with the most time that fits. It grows towards 90 minutes of running, 3 hours of riding or 1 hour
of swimming. Before a long race that is half as much again: 135 minutes, 4.5 hours or 1.5 hours.

## Before and after a race

- Training gets shorter in the last 7, 10 or 14 days, depending on the distance. It goes down from 65% to 35% of
  normal, and the hard sessions stay. In 14 studies, 41 to 60% less training for up to 21 days worked best, with
  the same intensity and the same number of sessions [4]. **Strong** for easing off, judgement for our exact days.
- The two days before a race are easy or free.
- After it come 7 easy days, or 14 after the longest races, such as a marathon.
- A small race (`--training`) counts as a hard day, with 2 easy days after it. There is no easing off.
- If your longest session stays short for the distance, the plan says so.

## What it does not do yet

- It gives no race pace.
- It cannot see how hard a swim was without heart rate.
- We found no good studies on how long the longest run before a marathon should be, or on which swim sessions
  work best. Those parts are normal coaching practice.
- It was tested with eight made-up people and one real Garmin account. Nobody has followed it for weeks yet.

## Sources

Read as abstracts, except [2].

1. [Deloading, expert consensus, 2023](https://doi.org/10.1186/s40798-023-00633-0). About strength and physique
   sports. We found nothing as clear for endurance.
2. [How much running is too much?, 2025](https://doi.org/10.1136/bjsports-2024-109380)
3. [Training intensity distribution, network meta-analysis, 2025](https://doi.org/10.1007/s40279-024-02149-3)
4. [Tapering in endurance athletes, meta-analysis, 2023](https://doi.org/10.1371/journal.pone.0282838)
