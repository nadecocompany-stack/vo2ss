# How the training plan works

`vo2ss plan` shows the coming weeks: until your goal day or your next race, or four weeks if you have none. Fixed rules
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
week stays the same. If you do something else, this happens:

| What you do | What the plan does |
|---|---|
| You miss a hard or long session, or make it easy | It moves to a later day if that fits, with a day between hard sessions. Otherwise it drops out |
| You go hard on an easy day | That counts, so a later hard session drops out |
| You do the long session early | It counts, if it is at least 80% of the planned time |
| You miss minutes | They are gone. No later session gets longer to make up for them |
| You do little for a whole week | The next week goes on from the weeks before it, and says so |

The Plan page and `vo2ss plan` show for each day of this week what was planned, how it went and what that changed. They
make the plan of that morning again from the data until then. If nothing came in, that can also mean that your watch was
not synced yet. The 80% and the other limits are **judgement**.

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
of swimming. Before a long race that is half as much again: 135 minutes, 4 hours or 1.5 hours.

## Before and after a race

- Training gets shorter in the last 7, 10 or 14 days, depending on the distance. It goes down from 65% to 35% of
  normal, and the hard sessions stay. In 14 studies, 41 to 60% less training for up to 21 days worked best, with
  the same intensity and the same number of sessions [4], but the studies are small and the amounts did not clearly differ.
  **Moderate** for easing off, judgement for our exact days.
- The two days before a race are easy or free.
- After it come 7 easy days, or 14 after the longest races, such as a marathon.
- A small race (`--training`) counts as a hard day, with 2 easy days after it. There is no easing off.
- If your longest session stays short for the distance, the plan says so.

## A goal with a time

```bash
vo2ss goal 5 25:00 --weeks 10
```

"I want to run 5 km in 25:00 within 10 weeks." It works for running, from 3 km to a marathon, in 4 to 52 weeks. The
web app has it on the Plan page. You get:

- **Is it possible?** Realistic, ambitious or too soon. If it is too soon: a realistic time for that day, and
  about when your own goal could be possible. If it is more than 10% away, the app gives no date.
- **How often:** training days, runs, hard days, hours, kilometres and the longest run.
- **How:** each kind of session until that day, with today's pace or heart rate if the app knows it.
- **On the way:** 5 km tests, with the time that would be on schedule.

| Rule | Based on |
|---|---|
| Your level is your best hard run of 5 km or more in 90 days. Without one, it is a guess from your best runs or your best 1 km, and the app says so | Judgement, with the formula of Daniels and Gilbert |
| Up to 3% faster per 6 weeks is realistic, up to 5% is ambitious. After 12 weeks it counts for half, and it stops at 10% and 15% in total | Judgement: we found no study of a year [5] |
| Those weeks count from the day of that run, so a goal does not fail because you did not test | Judgement |
| The goal day is the day with the most time in the last week. A race over the same distance takes its place | Judgement |
| A 5 km test comes in the first two weeks if possible, and then after every five weeks. Not in the last two weeks | Judgement |
| A test is a hard session. It moves if you have no time, slept badly or are not recovered | Judgement |
| With other sports in your plan, the first three days of each week are for running | Judgement |

Every rule above stays stronger than the goal, so a goal never gives you more hard days or bigger steps. You train at the
pace of today. The goal pace is only for the goal day. The research behind it is in [GOALS.md](GOALS.md).

## What it does not do yet

- A goal with a time is only for running, not for riding, swimming or a triathlon.
- It cannot see how hard a swim was without heart rate.
- We found no good studies on how long the longest run before a marathon should be, or on which swim sessions
  work best. Those parts are normal coaching practice.
- It was tested with eight made-up people and one real Garmin account. Nobody has followed it for weeks yet.

## Sources

How well each one was read, and what other studies say, is in [research/plan.md](research/plan.md).

1. [Deloading, expert consensus, 2023](https://doi.org/10.1186/s40798-023-00633-0). About strength and physique
   sports. We found nothing as clear for endurance.
2. [How much running is too much?, 2025](https://doi.org/10.1136/bjsports-2024-109380)
3. [Training intensity distribution, network meta-analysis, 2025](https://doi.org/10.1007/s40279-024-02149-3)
4. [Tapering in endurance athletes, meta-analysis, 2023](https://doi.org/10.1371/journal.pone.0282838)
5. [Two ways to set training paces, 2023](https://doi.org/10.1519/JSC.0000000000004452), and three more studies in
   [GOALS.md](GOALS.md#is-the-goal-realistic)
