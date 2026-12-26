// The frame around the pages: starting, asking Python, moving between pages, fetching data.

import * as keep from "./keep.js";
import { $, button, count, h, isoDay, say } from "./ui.js";
import { today } from "./today.js";
import { plan } from "./plan.js";
import { progress } from "./progress.js";
import { settings } from "./settings.js";
import { welcome } from "./welcome.js";

const PAGES = { today, plan, progress, settings, welcome };
const TITLES = { today: "Today", plan: "Plan", progress: "Progress", settings: "Settings", welcome: "Welcome" };
const SYNC_AFTER_MS = 3 * 3600 * 1000;
const PAUSE_MS = 500; // Garmin gives no numbers for its limits, so go gently

// --- Python, in its own worker

let worker, ready;
const waiting = new Map();
let last = 0;

function begin() {
  worker = new Worker("worker.js", { type: "module" });
  ready = new Promise((done, fail) => {
    worker.onmessage = ({ data }) => {
      if (data.ready) return done();
      if (data.failed && !data.id) return fail(new Error(data.failed));
      const { resolve, reject } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.failed) reject(new Error(data.failed));
      else resolve(data.answer);
    };
    worker.onerror = (event) => fail(new Error(event.message || "The calculations did not start"));
  });
  return ready;
}

/** One question to Python. A problem for the person comes back as { error }. */
export function ask(name, args = {}) {
  return new Promise((resolve, reject) => {
    waiting.set(++last, { resolve, reject });
    worker.postMessage({ id: last, name, args });
  });
}

// --- pages

const place = $("#page");
let shown = 0;

const current = () => {
  const name = location.hash.slice(1).split("/")[0];
  return Object.hasOwn(PAGES, name) ? name : "today";
};

export async function show({ stay = false } = {}) {
  const name = current();
  const turn = ++shown;
  document.title = `${TITLES[name]} – VO-2SS`;
  $(".tabs").hidden = name === "welcome";
  for (const link of document.querySelectorAll(".tabs a")) {
    if (link.hash === `#${name}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  let page;
  try {
    page = await PAGES[name]({ ask, show, sync, importFiles });
  } catch (problem) {
    page = trouble(problem);
  }
  if (turn !== shown) return; // the person went on to another page
  place.replaceChildren(...[page].flat());
  if (!stay) {
    scrollTo(0, 0);
    place.focus({ preventScroll: true });
  }
}

function trouble(problem) {
  console.error(problem);
  return h(
    "div.top",
    {},
    h("h1", {}, "Something went wrong"),
    h("p.what.soft", {}, "Your data is still here. Try again. If it stays, this text helps to find the cause."),
    h("p.note.mono", {}, String(problem.message)),
    h("div.actions", {}, button("Try again", () => location.reload())),
  );
}

// --- fetching data, while the app stays usable

let fetching = false;
const busy = $("#busy");

async function follow(first, words, pause = PAUSE_MS) {
  let answer = await first;
  while (answer.busy) {
    busy.hidden = false;
    busy.textContent = `${words}: ${answer.added ? `${count(answer.added, "new workout")} so far` : "reading your data"}`;
    await new Promise((done) => setTimeout(done, pause));
    answer = await ask("step");
  }
  return answer;
}

/** Fetch from everything that is connected. */
export async function sync({ quiet = false } = {}) {
  if (fetching) return null;
  fetching = true;
  let answer = null;
  try {
    const [garmin, intervals] = await Promise.all([keep.get("garmin"), keep.get("intervals")]);
    const all = [];
    if (garmin) all.push([ask("sync_garmin", garmin), "Garmin"]);
    if (garmin || intervals) {
      busy.hidden = false;
      busy.textContent = "Looking for new data";
    }
    if (garmin) answer = await follow(...all[0]);
    if (intervals && !answer?.error) {
      const more = await follow(ask("sync_intervals", intervals), "intervals.icu");
      answer = answer ? { ...more, added: more.added + answer.added, notes: [...answer.notes, ...(more.notes ?? [])] } : more;
    }
    if (answer && !answer.error) await keep.put("synced", Date.now());
    tell(answer, quiet);
  } catch (problem) {
    say(problem.message);
  } finally {
    busy.hidden = true;
    fetching = false;
  }
  return answer;
}

function tell(answer, quiet) {
  if (!answer) return;
  if (answer.error) say(answer.error);
  else if (answer.notes?.length) say(answer.notes[0]);
  else if (!quiet || answer.added) say(answer.added ? `${count(answer.added, "new workout")}` : "Everything is up to date");
}

export async function importFiles(files) {
  if (fetching) return say("Wait until the data is in, then try again");
  fetching = true;
  const sum = { added: 0, known: 0, skipped: [], skipped_count: 0, notes: [], errors: [] };
  try {
    for (const file of files) {
      busy.hidden = false;
      busy.textContent = `Reading ${file.name}`;
      const answer = await follow(ask("import_file", { file }), "Reading", 0);
      if (answer.error) sum.errors.push(`${file.name}: ${answer.error}`);
      else {
        for (const key of ["added", "known", "skipped_count"]) sum[key] += answer[key];
        sum.skipped.push(...answer.skipped);
      }
    }
  } catch (problem) {
    sum.errors.push(problem.message);
  } finally {
    busy.hidden = true;
    fetching = false;
  }
  return sum;
}

// --- start

/** Two open tabs would write over each other, so only one works at a time. */
function onlyTab() {
  return new Promise((mine) => {
    if (!navigator.locks) return mine();
    const hold = () => new Promise(() => mine());
    const lost = () => {
      worker?.terminate();
      shown++;
      place.replaceChildren(
        h("div.top", {}, h("h1", {}, "Open in another tab"), h("p.what.soft", {}, "VO-2SS works in one tab at a time, so nothing gets lost."), h("div.actions", {}, button("Use it here", () => location.reload()))),
      );
    };
    navigator.locks.request("vo2ss", { steal: true }, hold).catch(lost);
  });
}

async function offline() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const had = navigator.serviceWorker.controller;
    const place = await navigator.serviceWorker.register("sw.js");
    const offer = (next) => {
      if (!had || !next) return;
      say("There is a new version", button("Reload", () => next.postMessage("now")));
      navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    };
    if (place.waiting) offer(place.waiting);
    place.addEventListener("updatefound", () => {
      const next = place.installing;
      next.addEventListener("statechange", () => next.state === "installed" && offer(next));
    });
  } catch (problem) {
    console.warn("The app will not work without internet:", problem.message);
  }
}

async function start() {
  await onlyTab();
  const [garmin, intervals, synced, known] = await Promise.all(["garmin", "intervals", "synced", "known"].map(keep.get));
  begin();
  if (!known && current() !== "welcome") history.replaceState(null, "", "#welcome");
  const slow = setTimeout(() => ($("#starting").textContent = "Starting. The first time takes a little longer"), 2500);
  try {
    await ready;
  } catch (problem) {
    return place.replaceChildren(trouble(problem));
  } finally {
    clearTimeout(slow);
  }
  await show();
  addEventListener("hashchange", () => show());
  offline();
  if (known && (garmin || intervals) && navigator.onLine && Date.now() - (synced ?? 0) > SYNC_AFTER_MS) {
    const answer = await sync({ quiet: true });
    if (answer && !answer.error) show({ stay: true });
  }
}

// A button that fails says so, instead of doing nothing.
addEventListener("unhandledrejection", (event) => say(`Something went wrong: ${event.reason?.message ?? event.reason}`));

// An app on the home screen can stay open for days.
let day = isoDay();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && isoDay() !== day) location.reload();
});

start();
