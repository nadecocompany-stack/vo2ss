# The AI model

The page Ask answers questions about your own numbers. The model runs on your computer, with
[Ollama](https://ollama.com). [`ai.py`](../src/vo2ss/ai.py) runs it, and [`brief.py`](../src/vo2ss/brief.py)
writes what it gets to read.

## The rules stay in charge

- The advice, the plan and the limits come from the fixed rules. The model cannot change them, or your data.
- It is told to give no other workouts, and no medical or diet advice.
- A question about chest pain, fainting or trouble breathing does not go to the model. You get a fixed answer:
  stop, and call a doctor. It finds the usual words in English and Dutch, not every way to say it.

## What it reads

One text of about a page, worked out by the app: your profile, today's advice and why, the plan, your recovery,
four weeks next to the four before, twelve weeks, the workouts of two weeks and your best efforts. The button
"What it reads" shows it. The last three questions and answers go along, and nothing is saved.

Activities from a Strava archive are left out, unless you turn them on. The advice and the plan in the text
still follow from everything.

## Mistakes

A small model makes mistakes, mostly when it calculates or searches a list. So:

- Totals, changes, the heaviest week and the longest workouts are worked out before it reads them.
- Numbers in the answer that are not in the text, or have another unit there, are named below the answer.

A right number in a wrong sentence is not found. Check what matters.

## Private

- The app starts its own Ollama, which only listens to this computer, with everything online switched off. It
  stops with the app.
- Your numbers never go through a proxy.
- Only downloading the model needs the internet.

## The model

`qwen3.5:9b`, 7.6 GB, with an Apache 2.0 licence. On a Mac with an M4 chip and 16 GB of memory, a first answer took
17 to 30 seconds, and a next one often started within a second. We asked it about 25 questions on real data, in
English and Dutch. The mistakes that came out of that led to the measures above. `gemma4:e4b` got three of the same
questions and made up a comparison, so it is not the default. If you have more models in Ollama, the page lets you
choose.
