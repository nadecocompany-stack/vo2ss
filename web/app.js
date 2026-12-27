// The frame around the pages: starting, asking Python, moving between pages, fetching data.

import * as keep from "./keep.js";
import { $, button, count, h, isoDay, say } from "./ui.js";
import { home } from "./home.js";
import { today } from "./today.js";
import { plan } from "./plan.js";
import { progress } from "./progress.js";
import { research } from "./research.js";
import { settings } from "./settings.js";
import { welcome } from "./welcome.js";

const PAGES = { home, today, plan, progress, settings, welcome, research };
const TITLES = { home: "Home", today: "Today", plan: "Plan", progress: "Progress", settings: "Settings", welcome: "Welcome", research: "Research" };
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

/** Stops Python at once, so it cannot save anything any more. */
const quit = () => worker?.terminate();

// --- pages

const place = $("#page");
const starting = $(".start");
let shown = 0;
let started = false; // Python

const current = () => {
  const name = location.hash.slice(1).split("/")[0];
  return Object.hasOwn(PAGES, name) ? name : "home";
};

/** The top of the first page lies over the runner, and the runner is dark in both looks. */
function dress(name) {
  const over = name === "home";
  document.body.classList.toggle("over", over);
  for (const part of [$("header"), $("#busy")])
    if (over) part.dataset.theme = "dark";
    else delete part.dataset.theme;
  // On a phone the pages stand at the bottom, so away from the runner.
  if (over && matchMedia("(max-width:640px)").matches) $(".tabs").dataset.theme = document.documentElement.dataset.theme;
  else delete $(".tabs").dataset.theme;
}

export async function show({ stay = false } = {}) {
  const name = current();
  const turn = ++shown;
  const known = await keep.get("known");
  document.title = `${TITLES[name]} – VO-2SS`;
  $(".tabs").hidden = !known || name === "welcome";
  for (const link of document.querySelectorAll(".tabs a")) {
    if (link.hash === `#${name}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  let page;
  // Somebody new can read on while the calculations start. After that the wait needs a sign.
  const wait = started ? 0 : setTimeout(() => turn === shown && place.replaceChildren(starting), 300);
  if (!started && !stay) dress(null);
  try {
    page = await PAGES[name]({ ask, show, sync, importFiles, quit });
  } catch (problem) {
    page = trouble(problem);
  }
  clearTimeout(wait);
  if (turn !== shown) return; // the person went on to another page
  dress(name);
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
    if (garmin || intervals) {
      busy.hidden = false;
      busy.textContent = "Looking for new data";
    }
    // A problem with one does not keep out the data of the other.
    const answers = [];
    if (garmin) answers.push(await follow(ask("sync_garmin", garmin), "Garmin"));
    if (intervals) answers.push(await follow(ask("sync_intervals", intervals), "intervals.icu"));
    if (answers.length)
      answer = {
        added: answers.reduce((sum, one) => sum + (one.added ?? 0), 0),
        notes: answers.flatMap((one) => one.notes ?? []),
        error: answers.find((one) => one.error)?.error,
      };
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
      const answer = await follow(ask("import_file", { file }), "Reading", 0).catch((problem) => ({ error: problem.message }));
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
  const [garmin, intervals, synced, seen] = await Promise.all(["garmin", "intervals", "synced", "known"].map(keep.get));
  const known = seen || garmin || intervals;
  // Closed the app before the last question, but the data is connected: then the questions are done.
  if (known && !seen) await keep.put("known", true);
  if (!known && !["welcome", "research"].includes(current())) history.replaceState(null, "", "#home");
  const slow = setTimeout(() => ($("#starting").textContent = "Starting. The first time takes a little longer"), 2500);
  const python = begin().then(
    () => (started = true),
    (problem) => {
      shown++;
      dress(null);
      place.replaceChildren(trouble(problem));
    },
  );
  python.then(() => clearTimeout(slow));
  addEventListener("hashchange", () => show());
  await show();
  if (!(await python)) return;
  offline();
  if (known && (garmin || intervals) && navigator.onLine && Date.now() - (synced ?? 0) > SYNC_AFTER_MS) {
    const answer = await sync({ quiet: true });
    if (answer && (!answer.error || answer.added)) show({ stay: true });
  }
}

// --- dark or light

function theme(name) {
  const root = document.documentElement;
  if (name !== root.dataset.theme) {
    root.dataset.theme = name;
    try {
      localStorage.setItem("theme", name);
    } catch {
      /* then it only counts until the app closes */
    }
    dress(current());
    dispatchEvent(new Event("theme")); // pictures draw themselves again
  }
  for (const b of $("#theme").children) b.setAttribute("aria-pressed", b.dataset.v === name);
  $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--vo-bg").trim();
}
$("#theme").addEventListener("click", ({ target }) => target.dataset.v && theme(target.dataset.v));
theme(document.documentElement.dataset.theme);

// A button that fails says so, instead of doing nothing.
addEventListener("unhandledrejection", (event) => say(`Something went wrong: ${event.reason?.message ?? event.reason}`));

// An app on the home screen can stay open for days.
let day = isoDay();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && isoDay() !== day) location.reload();
});

start();
