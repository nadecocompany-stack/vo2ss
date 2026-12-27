# The web app

One page that people open with a link and put on their home screen. All data stays in their own browser.
It is online at https://nadecocompany-stack.github.io/VO-2SS/

It uses the same Python rules as the command line. They run in the browser through
[Pyodide](https://pyodide.org), in a worker next to the page. The pages only show what comes out of
[`src/vo2ss/webapp.py`](../src/vo2ss/webapp.py), and work nothing out themselves.

```bash
.venv/bin/pip install -e '.[dev]'
.venv/bin/python web/build.py --serve
```

Then open http://localhost:8080. The first build downloads Pyodide, and checks that it is the right file.

| File | What it does |
|---|---|
| `app.js` | Starting, moving between pages, fetching data |
| `home.js`, `today.js`, `plan.js`, `progress.js`, `settings.js`, `welcome.js`, `research.js` | The pages. A finding in `research.js` needs a source that somebody read |
| `hero.js` | The runner from the brand kit, with real readings |
| `theme.js` | Dark or light, before the first picture |
| `forms.js`, `charts.js`, `workout.js`, `ui.js` | Parts that pages share |
| `worker.js` | Runs Python, and saves the database in the browser |
| `sw.js` | Lets the app start without internet |
| `python/` | Small stand-ins for two packages that do not work in a browser |
| `build.py` | Puts everything together in `dist/` |

## Test it

The page tests start the built app and your server code with a made-up Garmin, and walks through every page.

```bash
cd web && npm ci && npx playwright install webkit && npm test
```

`BROWSER=chromium npm test` does the same in Chrome's engine.

## Put it online

`.github/workflows/web-app.yml` puts it on GitHub Pages when you start it, under
Actions. Somebody with another address must also set `APP_ORIGIN` in
[`server/wrangler.jsonc`](../server/wrangler.jsonc).
