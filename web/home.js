// The first page. For somebody new: what this is. For everybody else: the most important things at a glance.

import { hero } from "./hero.js";
import * as keep from "./keep.js";
import { COUNTS } from "./research.js";
import { recovery } from "./today.js";
import { addDays, button, capital, count, h, hours, longDay, pace, section, shortDay, weekday } from "./ui.js";

const round = (v) => Math.round(v).toLocaleString("en-GB");
const link = (text, to, main) => h("a.btn", { href: to, class: main ? "main" : null }, text);

/** What the app is, in three steps. The words come from the brand kit. */
const about = () => [
  section(
    "How it works",
    null,
    h(
      "div.thirds",
      {},
      [
        ["Read", "Your watch and your rides say how you trained, slept and recovered. You connect Garmin or intervals.icu, or add files from Strava."],
        ["Compare", "The app learns what is normal for you, and looks at what changed. It does not compare you with other people."],
        ["Advise", "Fixed rules choose today’s training and the weeks ahead. No AI. You always see why, and how sure that is."],
      ].map(([title, words]) => h("div", {}, h("h3", {}, title), h("p.soft", {}, words))),
    ),
  ),
  section(
    "Based on research",
    `${COUNTS.sources} studies`,
    h("p.lead", {}, "You see the source of every rule. Where there is no proof, the app says so."),
    h("div.actions", {}, link("See the research", "#research")),
  ),
  section(
    "Your data stays yours",
    null,
    h("p.lead", {}, "Everything stays in this browser, on this device. No account, and we cannot see it."),
    h("p.note", {}, "Free and open source. ", h("a", { href: "https://github.com/nadecocompany-stack/VO-2SS", target: "_blank", rel: "noreferrer" }, "The code"), ". This is not medical advice."),
  ),
];

const NOTHING = { head: ["SLEEP", "HOW LONG"], heart: ["HRV", "HOW RESTED"], leg: ["LOAD", "HOW MUCH"] };

const newcomer = () => [
  hero(NOTHING, h("h1", {}, "Your body, read line by line."), h("p.soft", {}, "A free training app. It reads your training and sleep, and says what to do today, and why."), h("div.actions", {}, link("Start", "#welcome", true), link("The research", "#research"))),
  ...about(),
];

/** Only the values. Whether they are normal is about a week and not one night, and stands below the runner. */
const readings = ({ body }, load) => ({
  head: body.sleep_h ? ["SLEEP", `${hours(body.sleep_h.value)} H`] : null,
  heart: body.hrv ? ["NIGHT HRV", `${Math.round(body.hrv.value)} MS`] : body.resting_hr ? ["RESTING HEART RATE", `${Math.round(body.resting_hr.value)} BPM`] : null,
  leg: load ? ["LOAD, 7 DAYS", String(load)] : null,
});

/** A part of the overview. All of it is a link to the page with more. */
const card = (title, to, rows, note) =>
  h(
    "article.card",
    {},
    h("h2", {}, h("a", { href: to }, title), h("span", { "aria-hidden": "true" }, "→")),
    rows.length ? h("dl", {}, rows.map(([name, value, more]) => h("div", {}, h("dt", {}, name), h("dd", {}, value, more ? [" ", h("span", {}, more)] : null)))) : null,
    note ? h("p.soft", {}, note) : null,
  );

const change = (now, before, show) => (before === undefined || before === null || now === undefined ? null : `was ${show(before)}`);

function trainingCard({ period, vo2max }) {
  const [now, before] = [period.now.training, period.before.training ?? undefined];
  const rows = [["Workouts", round(now.count), change(now.count, before?.count, round)], ["Time", `${hours(now.hours)} h`, change(now.hours, before?.hours, hours)]];
  const [run, earlier] = [now.sports.run?.speed, before?.sports.run?.speed];
  if (run) rows.push(["Running pace", `${pace(run)} /km`, change(run, earlier, pace)]);
  const watch = vo2max.find((e) => e.origin === "garmin");
  if (watch) rows.push(["VO2max", watch.value.toFixed(0), null]);
  return card("These 4 weeks", "#progress", rows);
}

function bodyCard({ body }, { period }) {
  const [now, before] = [period.now.body, period.before.body];
  const rows = [["sleep_h", "Sleep per night", hours, " h"], ["resting_hr", "Resting heart rate", round, " bpm"], ["steps", "Steps per day", round, ""]]
    .filter(([key]) => now[key] !== undefined && now[key] !== null)
    .map(([key, name, show, unit]) => [name, `${show(now[key])}${unit}`, change(now[key], before[key], show)]);
  if (body.steps?.goal) rows.push(["Steps so far today", round(body.steps.value), `goal ${round(body.steps.goal)}`]);
  return card("Your body", "#progress/body", rows, rows.length ? null : "Connect your watch to see your sleep and heart rate here.");
}

function planCard(plan) {
  if (plan.error) return card("The next days", "#plan", [], plan.error);
  const next = plan.weeks.flatMap((week) => week.sessions).filter((s) => s.day > plan.today && s.kind !== "rest").slice(0, plan.target || plan.race ? 3 : 4);
  const rows = next.map((s) => [s.day === addDays(plan.today, 1) ? "Tomorrow" : `${weekday(s.day)} ${shortDay(s.day)}`, s.title, s.title.endsWith(" min") ? null : `${s.minutes} min`]);
  const goal = plan.target && !plan.target.over ? plan.target : plan.race;
  if (goal) rows.push(["Goal", goal.name, shortDay(goal.day)]);
  return card("The next days", "#plan", rows, rows.length ? null : "No training in the next days.");
}

function dataCard(data, synced, connected) {
  const last = data.last ? [["Last workout", shortDay(data.last), null]] : [];
  const at = synced && new Date(synced);
  const rows = [["Workouts", round(data.workouts), null], ...last, ["Connected to", connected.join(", ") || "Nothing yet", null]];
  if (at) rows.push(["Last looked", at.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), null]);
  return card("Your data", "#settings", rows);
}

export async function home({ ask, sync, show }) {
  if (!(await keep.get("known"))) return newcomer();
  const [today, progress, plan, settings, synced, garmin, intervals] = await Promise.all([ask("today"), ask("progress", { days: 28 }), ask("plan", { weeks: 2 }), ask("settings"), keep.get("synced"), keep.get("garmin"), keep.get("intervals")]);
  for (const answer of [today, progress, settings]) if (answer.error) throw new Error(answer.error);
  const { advice, state, done } = today;
  const well = state === "well";
  const session = advice.session;
  const work = session.steps.find((step) => step.name === "work") ?? session.steps[0];
  const week = progress.workouts.filter((w) => w.day > addDays(advice.day, -7)).reduce((sum, w) => sum + w.load, 0);
  const [, first, more] = recovery(today.recovery, state);
  const connected = [garmin && "Garmin", intervals && "intervals.icu"].filter(Boolean);
  const words = !well ? "No training until you are well." : done.length ? `Done today: ${count(done.length, "workout")}.` : work ? `${capital(work.target ?? work.effort)}.` : `${advice.reasons[0]?.text ?? ""}.`;
  const nothing = !settings.workouts && !Object.keys(today.body).length;
  return [
    hero(
      nothing ? NOTHING : readings(today, week),
      h("p.label", {}, longDay(advice.day)),
      h("h1", {}, well ? session.title : "Rest today"),
      h("p.soft", {}, words),
      h("div.actions", {}, link("Open today", "#today", true), connected.length ? button("Fetch new data", async () => (await sync()) && show({ stay: true })) : link("Get your data in", "#settings")),
    ),
    h("p.line", {}, h("span", {}, first, h("span.soft", {}, more))),
    h("div.cards", {}, bodyCard(today, progress), planCard(plan), progress.activities ? trainingCard(progress) : card("These 4 weeks", "#progress", [], "No workouts yet."), dataCard(settings, synced, connected)),
    ...about(),
  ];
}
