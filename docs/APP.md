# The app

`vo2ss app` starts a small program on your own computer and opens the screens in your browser. Nothing is
online: your data, your keys and the pages all stay on this computer.

- [`app.py`](../src/vo2ss/app.py) serves the pages and passes questions on.
- [`webapp.py`](../src/vo2ss/webapp.py) answers them with the same rules as the command line. The pages only show
  what comes out, and work nothing out themselves.
- [`connections.py`](../src/vo2ss/connections.py) knows what is connected.
- [`indoor.py`](../src/vo2ss/indoor.py) holds the training to choose on the Ride page.
- [`ai.py`](../src/vo2ss/ai.py) runs the model behind the page Ask. See [AI.md](AI.md).
- [`shortcut.py`](../src/vo2ss/shortcut.py) makes the shortcut on a Mac.

It stops by itself after 8 hours without use. After an update, the next start replaces the old one.

## How it stays private

- It only listens on `127.0.0.1`, so no other device can reach it.
- Every question needs a secret that only the page has. It is in `~/.vo2ss/app-key`, and the shortcut passes it on.
- Questions from other websites are refused, also when they use another name for this computer.
- Keys go in and never come back out to the page. Only you can read the files in `~/.vo2ss`.
- A browser may not load or send anything elsewhere from these pages.

It does not protect against somebody who can use your account on this computer. Lock it, and turn on disk
encryption, such as FileVault on a Mac.

## The pages

They are in [`src/vo2ss/web`](../src/vo2ss/web).

| File | What it does |
|---|---|
| `api.js` | Asks the program |
| `app.js` | Starting, moving between pages, fetching data |
| `home.js`, `today.js`, `plan.js`, `progress.js`, `ride.js`, `questions.js`, `settings.js`, `welcome.js`, `research.js` | The pages. A finding in `research.js` needs a source that somebody read |
| `hero.js` | The runner from the brand kit, with real readings |
| `theme.js` | Dark or light, before the first picture |
| `forms.js`, `charts.js`, `workout.js`, `ui.js` | Parts that pages share |
| `ride/` | Riding indoors, see [RIDE.md](RIDE.md) |
| `keep.js` | What the browser keeps for riding |
| `brand/` | The brand kit |

## Test it

The page tests start the real program with a made-up Garmin, and walk through every page.

```bash
cd tests/web && npm ci && npx playwright install webkit && npm test
```

`BROWSER=chromium npm test` does the same in Chrome's engine.
