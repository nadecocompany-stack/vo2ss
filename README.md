# VO-2SS

Your own training data, on your own computer, with advice on what to do next.

**Early version.** It collects your data, shows your progress, makes a training plan and tells you what to
train today. Nothing is online: it runs on your own computer, and opens in your browser.

Read how [the training plan](docs/TRAINING_PLAN.md), [the advice](docs/ADVICE.md) and
[the metrics](docs/METRICS.md) work. There is also a [build plan](docs/PLAN.md), the
[research](docs/RESEARCH.md) and a [comparison with Stamina](docs/STAMINA.md).

## Install

You need Python 3.12 or newer. On a Mac:

```bash
git clone https://github.com/nadecocompany-stack/vo2ss.git && cd vo2ss
python3.12 -m venv ~/.vo2ss/program && ~/.vo2ss/program/bin/pip install .
~/.vo2ss/program/bin/vo2ss shortcut
```

Then open **VO-2SS** from Launchpad or Spotlight. It asks a few questions, and helps you to connect Garmin.
To update, run `git pull` and the same `pip install .` again.

On Windows, use `py -3.12` instead of `python3.12` and `Scripts` instead of `bin`, and start it with `vo2ss app`.

[How the app works](docs/APP.md) and how it stays private. Everything below also works without the screens,
with commands. Start each one with `~/.vo2ss/program/bin/`.

## Get your data in

| From | How |
|---|---|
| Garmin | Make a [personal key](https://connect.garmin.com/app/settings/personalApiToken), then `vo2ss key garmin` and `vo2ss sync garmin` |
| MyWhoosh | Link MyWhoosh to a free intervals.icu account, then `vo2ss key intervals` and `vo2ss sync mywhoosh` |
| Strava | Download your archive from Strava, then `vo2ss import export.zip` |
| Anything else | `vo2ss import` with a FIT, GPX or TCX file, or a folder |

Pasting a key shows nothing on the screen, which is normal. On a Mac you can also copy the key and run
`pbpaste | vo2ss key garmin`.

`sync` goes back 90 days, or more with
`--days 365`. The same workout from two places counts once: the recording with power wins.

## See your progress

```bash
vo2ss profile --age 30 --weight-kg 70 --ftp-w 250
vo2ss metrics
```

Everything in your profile is optional. Leave out what you do not know. The app finds your maximum and
resting heart rate and your weight in your data, and estimates your FTP. `vo2ss profile` shows what it found. What you enter always wins.

## Your training plan

```bash
vo2ss setup
vo2ss plan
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
vo2ss today
```

It follows your plan, unless your body needs something easier.

- Less time, or another sport: `vo2ss today --minutes 45 --sport run`
- Ill or injured: `vo2ss feel ill` (add `--fever` if you have one), and later `vo2ss feel well`
- Goals: `fitness`, `short` or `long` races, or `ftp`

## Ride indoors

The page Ride is for smart trainers with Bluetooth FTMS, such as the Van Rysel D500 and the Wahoo KICKR CORE 2.
The trainer follows the hills or holds the power of a workout, and the ride is saved in your training data. Besides
today's workout you can choose flat and mountain roads, endurance, intervals and two FTP tests, or make your own workout from watts, minutes and cadence.
**Progress → Rides** lists every ride with its watts, speed and more.
It needs Chrome or Edge. See [how it works](docs/RIDE.md).

## Ask about your training

The page Ask answers questions about your own numbers, with an AI model that runs on your computer. Nothing you
ask leaves it. It needs [Ollama](https://ollama.com/download), a model of 7.6 GB that the page can get for you,
and about 16 GB of memory. The advice and the plan keep coming from the fixed rules. See [docs/AI.md](docs/AI.md).

## Your data

Everything stays in the folder `.vo2ss` in your home folder, for the screens and the commands alike. The app
only contacts Garmin and intervals.icu, if you connect them, and ollama.com to get the AI model. Never share your keys: each person makes their own.

VO-2SS is not a medical device. It is not made by or linked to Garmin, Strava, MyWhoosh or intervals.icu.

## Work on it

```bash
python3.12 -m venv .venv && .venv/bin/pip install -e '.[dev]' && .venv/bin/pytest && .venv/bin/ruff check .
```

Licence: [MIT](LICENSE).
