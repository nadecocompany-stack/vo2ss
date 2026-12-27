# VO-2SS

Your own training data, on your own device, with advice on what to do next.

**Early version.** It collects your data, shows your progress, makes a training plan and tells you what to
train today. There are two ways to use it, with the same rules:

- **[The web app](https://nadecocompany-stack.github.io/VO-2SS/)**, for a phone or computer. Nothing to install. See [how it is made](web/README.md).
- **The command line**, described below.

Read how [the training plan](docs/TRAINING_PLAN.md), [the advice](docs/ADVICE.md) and
[the metrics](docs/METRICS.md) work. There is also a [build plan](docs/PLAN.md), the
[research](docs/RESEARCH.md) and a [comparison with Stamina](docs/STAMINA.md).

## Install

You need Python 3.12 or newer.

```bash
git clone https://github.com/nadecocompany-stack/VO-2SS.git && cd VO-2SS
python3.12 -m venv .venv && .venv/bin/pip install -e .
```

On Windows, use `py -3.12` instead of `python3.12`, and `.venv\Scripts` instead of `.venv/bin`.

## Get your data in

| From | How |
|---|---|
| Garmin | Make a [personal key](https://connect.garmin.com/app/settings/personalApiToken), then `vo2ss key garmin` and `vo2ss sync garmin` |
| MyWhoosh | Link MyWhoosh to a free intervals.icu account, then `vo2ss key intervals` and `vo2ss sync mywhoosh` |
| Strava | Download your archive from Strava, then `vo2ss import export.zip` |
| Anything else | `vo2ss import` with a FIT, GPX or TCX file, or a folder |

Pasting a key shows nothing on the screen, which is normal. On a Mac you can also copy the key and run
`pbpaste | vo2ss key garmin`.

Start each command with `.venv/bin/`, such as `.venv/bin/vo2ss list`. `sync` goes back 90 days, or more with
`--days 365`. The same workout from two places counts once: the recording with power wins.

## See your progress

```bash
.venv/bin/vo2ss profile --age 30 --weight-kg 70 --ftp-w 250
.venv/bin/vo2ss metrics
```

Everything in your profile is optional. Leave out what you do not know. The app finds your maximum and
resting heart rate and your weight in your data, and estimates your FTP. `vo2ss profile` shows what it found. What you enter always wins.

## Your training plan

```bash
.venv/bin/vo2ss setup
.venv/bin/vo2ss plan
```

`setup` asks which sports you can do (run, ride, swim, strength), how much time you have on each day, your
goal and your level, and three health questions. You only get sessions for the sports you choose. The rest
comes from your data. Run it again when something changes.

| | |
|---|---|
| A time you want to run | `vo2ss goal 5 25:00 --weeks 10`: is it possible, how often to train, and how |
| A race | `vo2ss race "City run" 2027-04-18 --sport run --km 10` (add `--training` for a small one) |
| A holiday | `vo2ss away 2027-02-13 2027-02-20` |
| Something every week | `vo2ss fixed thu Football 90` |
| Other free time | `vo2ss profile --time "mon 45, wed 60, sat 120"` |

Add `--remove` to take a goal, race, holiday or weekly activity out again.

## What to train today

```bash
.venv/bin/vo2ss today
```

It follows your plan, unless your body needs something easier.

- Less time, or another sport: `vo2ss today --minutes 45 --sport run`
- Ill or injured: `vo2ss feel ill` (add `--fever` if you have one), and later `vo2ss feel well`
- Goals: `fitness`, `short` or `long` races, or `ftp`

## Your data

With the command line, everything stays in the folder `.vo2ss` in your home folder. The app only contacts Garmin and
intervals.icu, and only when you run `sync`. The web app keeps everything in your browser. Never share your keys: each person makes their own.

VO-2SS is not a medical device. It is not made by or linked to Garmin, Strava, MyWhoosh or intervals.icu.

## Work on it

```bash
.venv/bin/pip install -e '.[dev]' && .venv/bin/pytest && .venv/bin/ruff check .
```

Licence: [MIT](LICENSE).
