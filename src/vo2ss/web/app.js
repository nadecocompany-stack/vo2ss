// The frame around the pages: starting, moving between pages, fetching data.

import { Away, ask } from "./api.js";
import { $, button, count, h, isoDay, say } from "./ui.js";
import { home } from "./home.js";
import { today } from "./today.js";
import { plan } from "./plan.js";
import { progress } from "./progress.js";
import { ride } from "./ride.js";
import { questions } from "./questions.js";
import { research } from "./research.js";
import { settings } from "./settings.js";
import { welcome } from "./welcome.js";

const PAGES = { home, today, plan, ride, progress, ask: questions, settings, welcome, research };
const TITLES = { home: "Home", today: "Today", plan: "Plan", ride: "Ride", progress: "Progress", ask: "Ask", settings: "Settings", welcome: "Welcome", research: "Research" };
const SYNC_AFTER_MS = 3 * 3600 * 1000;
const PAUSE_MS = 250; // Garmin gives no numbers for its limits, so go gently

// --- pages

const place = $("#page");
let shown = 0;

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
  document.title = `${TITLES[name]} – VO-2SS`;
  for (const link of document.querySelectorAll(".tabs a")) {
    if (link.hash === `#${name}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  let page;
  try {
    const { known } = await ask("state");
    if (turn !== shown) return;
    $(".tabs").hidden = !known || name === "welcome";
    page = await PAGES[name]({ ask, show, sync, importFiles });
  } catch (problem) {
    page = trouble(problem);
  }
  if (turn !== shown) return; // the person went on to another page
  dress(page.trouble ? null : name);
  place.replaceChildren(...[page].flat());
  if (!stay) {
    scrollTo(0, 0);
    place.focus({ preventScroll: true });
  }
}

function trouble(problem) {
  const away = problem instanceof Away;
  if (!away) console.error(problem);
  const [title, words, small] = away
    ? ["Open VO-2SS again", `${problem.message}. Open it with its shortcut, or with this command:`, "vo2ss app"]
    : ["Something went wrong", "Your data is still here. Try again. If it stays, this text helps to find the cause.", String(problem.message)];
  const page = h("div.top", {}, h("h1", {}, title), h("p.what.soft", {}, words), h("p.note.mono", {}, small), h("div.actions", {}, button("Try again", () => location.reload())));
  page.trouble = true;
  return page;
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
    const { garmin, intervals } = await ask("state");
    if (garmin || intervals) {
      busy.hidden = false;
      busy.textContent = "Looking for new data";
    }
    // A problem with one does not keep out the data of the other.
    const answers = [];
    if (garmin) answers.push(await follow(ask("sync", { place: "garmin" }), "Garmin"));
    if (intervals) answers.push(await follow(ask("sync", { place: "intervals" }), "intervals.icu"));
    if (answers.length)
      answer = {
        added: answers.reduce((sum, one) => sum + (one.added ?? 0), 0),
        notes: answers.flatMap((one) => one.notes ?? []),
        error: answers.find((one) => one.error)?.error,
      };
    if (answer && !answer.error) await ask("remember", { synced: true });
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

async function start() {
  addEventListener("hashchange", () => show());
  try {
    const { known, garmin, intervals, synced } = await ask("state");
    const { profile } = known ? {} : await ask("settings");
    // Closed the app before the last question, but the data is connected: then the questions are done.
    const done = known || Boolean((garmin || intervals) && profile.time && profile.safety);
    if (done && !known) await ask("remember", { known: true });
    if (!done && !["welcome", "research"].includes(current())) history.replaceState(null, "", "#home");
    await show();
    if (done && (garmin || intervals) && Date.now() - (synced ?? 0) > SYNC_AFTER_MS) {
      const answer = await sync({ quiet: true });
      if (answer && (!answer.error || answer.added)) show({ stay: true });
    }
  } catch (problem) {
    shown++;
    dress(null);
    place.replaceChildren(trouble(problem));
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

// The page can stay open for days.
let day = isoDay();
document.addEventListener("visibilitychange", () => {
  const riding = document.documentElement.classList.contains("riding");
  if (document.visibilityState === "visible" && isoDay() !== day && !riding) location.reload();
});

start();
