// Python lives here, next to the page, so the screen never stands still.

import { loadPyodide } from "./pyodide/pyodide.mjs";
import * as keep from "./keep.js";

const DB = "/vo2ss.db";
const SAVE_EVERY_MS = 5000;
let py, app, saved = 0, savedAt = 0;

async function start() {
  const at = new URL("./pyodide/", import.meta.url).href;
  const [python, rules, db] = await Promise.all([
    loadPyodide({ indexURL: at }),
    fetch("rules.zip").then((answer) => answer.arrayBuffer()),
    keep.get("db"),
  ]);
  py = python;
  py.unpackArchive(rules, "zip", { extractDir: "/rules" });
  py.runPython('import sys\nsys.path.insert(0, "/rules")');
  if (db) py.FS.writeFile(DB, db);
  openDatabase();
}

function openDatabase() {
  app?.destroy();
  app = py.runPython(`from vo2ss.webapp import WebApp\nWebApp(${JSON.stringify(DB)})`);
  saved = changes();
}

const changes = () => py.runPython("lambda app: app.store.db.total_changes")(app);

/** Keep the database if something changed. While a job runs, only now and then. */
async function save(busy) {
  const now = changes();
  if (now === saved || (busy && Date.now() - savedAt < SAVE_EVERY_MS)) return;
  await keep.put("db", py.FS.readFile(DB));
  [saved, savedAt] = [now, Date.now()];
}

async function python(name, args = {}) {
  const answer = JSON.parse(app.call(name, JSON.stringify(args)));
  await save(answer.busy);
  return answer;
}

/** A chosen file is read in place, so a large Strava archive does not fill the memory. */
function choose(file) {
  app.call("stop"); // a job may still be reading the file before this one
  try {
    py.FS.unmount("/chosen");
  } catch {
    /* nothing was chosen before */
  }
  py.FS.mkdirTree("/chosen");
  // Only the end of the name matters, and a name can hold strange signs.
  const end = /(\.(fit|gpx|tcx)(\.gz)?|\.zip)$/i.exec(file.name)?.[0].toLowerCase() ?? "";
  py.FS.mount(py.FS.filesystems.WORKERFS, { blobs: [{ name: `file${end}`, data: file }] }, "/chosen");
  return `/chosen/file${end}`;
}

const special = {
  import_file: ({ file }) => python("import_file", { path: choose(file) }),
  backup: () => ({ bytes: py.FS.readFile(DB) }),
  async restore({ file }) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const wrong = { error: "This is not a copy of VO-2SS data" };
    if (new TextDecoder().decode(bytes.subarray(0, 15)) !== "SQLite format 3") return wrong;
    // Try the copy next to the real data first. It only takes over when every part can be read.
    py.FS.writeFile("/copy.db", bytes);
    try {
      const good = py.runPython(`
from vo2ss.webapp import WebApp
copy = WebApp("/copy.db")
try:
    copy.store.db.execute("PRAGMA integrity_check").fetchone()[0] == "ok" or 1 / 0
    good = all('"error"' not in copy.call(page) for page in ("settings", "progress", "today"))
finally:
    copy.store.db.close()
good`);
      if (!good) return wrong;
      const checked = py.FS.readFile("/copy.db");
      py.runPython("lambda app: (app.stop(), app.store.db.close())")(app);
      py.FS.writeFile(DB, checked);
      openDatabase();
    } catch (problem) {
      console.warn(String(problem?.message ?? problem).slice(-300));
      return wrong;
    } finally {
      py.FS.unlink("/copy.db");
    }
    await keep.put("db", py.FS.readFile(DB));
    return {};
  },
};

const ready = start();
let turn = ready.then(
  () => postMessage({ ready: true }),
  (problem) => postMessage({ failed: String(problem?.message ?? problem).slice(-600) }),
);

onmessage = ({ data: { id, name, args } }) => {
  // One at a time: there is one database.
  turn = turn.then(async () => {
    try {
      await ready;
      postMessage({ id, answer: await (Object.hasOwn(special, name) ? special[name](args) : python(name, args)) });
    } catch (problem) {
      const text = String(problem?.message ?? problem);
      const full = problem?.name === "QuotaExceededError";
      postMessage({ id, failed: full ? "This browser has no room left to keep your data" : text.slice(-600) });
    }
  });
};
