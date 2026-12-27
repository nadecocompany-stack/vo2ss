// A time to run within some weeks: is it possible, how often to train, and how.

import { add, button, capital, choice, evidence, field, h, longDay, section, shortDay } from "./ui.js";

const DISTANCES = { 5: "5 km", 10: "10 km", 21.1: "Half", 42.2: "Marathon" };
const EXAMPLE = { 5: "25:00", 10: "52:00", 21.1: "1:55:00", 42.2: "4:00:00" };
const VERDICT = {
  there: "You can do this now",
  realistic: "Realistic",
  ambitious: "Ambitious",
  "too soon": "Too soon",
  unknown: "Test first",
};
const COLUMNS = { now: "Now", aim: "By then", goal: "Goal" };

export function setGoal(ask, goal, done) {
  const time = h("input", { type: "text", autocomplete: "off", placeholder: EXAMPLE[goal?.km ?? 5], value: goal?.time ?? "" });
  const distance = choice("Distance", DISTANCES, goal?.km in DISTANCES ? goal.km : 5, (km) => (time.placeholder = EXAMPLE[km]));
  const weeks = h("input", { type: "number", inputmode: "numeric", min: 4, max: 52, value: goal?.weeks ?? 10 });
  add(
    "I want to run",
    [
      distance,
      h("div.fields", {}, field("In this time", time, "Minutes and seconds, or 1:55:00 with hours."), field("Within how many weeks", weeks, "From today, 4 to 52.")),
      h("p.note", {}, "The app tells you if it is realistic, and makes the plan for it."),
    ],
    () => ask("target", { km: distance.value, time: time.value, weeks: weeks.value }),
    done,
  );
}

export const noGoal = (ask, done) =>
  section(
    "A goal with a time",
    null,
    h("p.soft", {}, "Such as 5 km in 25:00, within 10 weeks. You see if that is realistic, how often to train, and how."),
    h("div.actions", {}, button("Set a goal", () => setGoal(ask, null, done))),
  );

const table = (rows) => {
  const columns = Object.keys(COLUMNS).filter((key) => key in rows[0]);
  return h(
    "div.wide",
    {},
    h(
      "table",
      {},
      h("thead", {}, h("tr", {}, h("th", {}, "What it asks"), columns.map((key) => h("th.num", {}, COLUMNS[key])))),
      h("tbody", {}, rows.map((row) => h("tr", {}, h("td", {}, row.name), columns.map((key) => h("td.num", {}, row[key]))))),
    ),
  );
};

export function goal(ask, target, done) {
  const change = (args) => async () => (await ask("target", args), done());
  const actions = h(
    "div.actions",
    {},
    target.verdict === "too soon" && !target.over ? button(`Take ${target.aim} instead`, change({ km: target.km, time: target.aim, weeks: target.weeks }), { class: "main" }) : null,
    button(target.over ? "Set a new goal" : "Change the goal", () => setGoal(ask, target, done)),
    button("Remove the goal", change({ remove: true })),
  );
  if (target.over) return section("Your last goal", target.name, h("p", {}, target.words), actions);
  return section(
    "Your goal",
    VERDICT[target.verdict],
    h("p.what", {}, target.words),
    target.notes.map((text) => h("p.soft", {}, text)),
    actions,
    h(
      "div.columns.goal",
      {},
      h("div", {}, h("h3", {}, "How often"), h("ul.list", {}, target.often.map((row) => h("li", {}, h("span", {}, row.name), h("span.mono", {}, row.value))))),
      h(
        "div",
        {},
        h("h3", {}, "On the way"),
        h("ul.list", {}, target.steps.map((step) => h("li", {}, h("span", {}, `${shortDay(step.day)} `, h("span.soft", {}, step.what)), h("span.mono", {}, step.time ?? "")))),
      ),
    ),
    h("h3", {}, "How to train"),
    h(
      "ul.how",
      {},
      target.how.map((row) => h("li", {}, h("b", {}, `${row.times} × ${row.name.toLowerCase()}`), h("span.mono", {}, row.length), h("span", {}, capital(row.target ?? row.effort), h("span.soft", {}, row.why)))),
    ),
    table(target.compare),
    h("details", {}, h("summary", {}, "What this is based on"), h("ul.why", {}, target.reasons.map((r) => h("li", {}, h("span", {}, r.text, h("span.soft", {}, r.evidence.text)), evidence(r.evidence))))),
    h("p.note", {}, `Your goal day is ${longDay(target.day)}. The week before it is lighter.`),
  );
}
