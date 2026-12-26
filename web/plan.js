// The weeks ahead, the calendar file, and the things the plan has to work around.

import { DAYS, SPORTS, addDays, button, capital, choice, dialog, field, fullDay, giveFile, h, hours, isoDay, minutes, section, shortDay, weekday } from "./ui.js";
import { rows } from "./workout.js";

const steps = (session) =>
  h("div.inside", {}, h("ul", {}, rows(session.steps).map((row) => h("li", {}, h("b", {}, `${row.times > 1 ? `${row.times} × ` : ""}${minutes(row.step.seconds)} min`), h("span", {}, `${capital(row.step.name)}. `, h("span.soft", {}, row.step.target ?? row.step.effort))))), h("p.note", {}, session.why));

const title = (session) => (session.sport && session.sport !== "strength" && !session.title.toLowerCase().includes(session.sport) ? `${session.title}, ${session.sport}` : session.title);

function dayRow(week, day, now) {
  const done = week.done.filter((d) => d.day === day);
  const sessions = week.sessions.filter((d) => d.day === day && d.kind !== "rest");
  const events = week.events.filter((e) => e.day === day);
  const inside = [
    ...done.map((d) => h("p.plainrow", {}, `Done: ${(SPORTS[d.sport] ?? d.sport).toLowerCase()}, ${Math.round(d.minutes)} min`, h("span.soft", {}, d.kind))),
    ...events.map((e) => h("p.plainrow", {}, e.what)),
    ...(done.length ? [] : sessions.map((x) => h("details", {}, h("summary", {}, title(x), h("span.amount", {}, x.title.endsWith(`${x.minutes} min`) ? "" : `${x.minutes} min`)), steps(x)))),
  ];
  return h("li.day", { "aria-current": day === now ? "date" : null }, h("span", {}, `${weekday(day)} ${Number(day.slice(8))}`), h("div", {}, inside.length ? inside : h("p.plainrow.soft", {}, day < now ? "–" : "Rest")));
}

const weekBlock = (week, now) =>
  h(
    "section.week",
    {},
    h("header", {}, h("h3", {}, `${shortDay(week.monday)} to ${shortDay(addDays(week.monday, 6))}`), h("p.mono.soft", {}, `${capital(week.phase)}, ${hours(week.minutes / 60)} h`)),
    h("p.soft", {}, week.why),
    h("ol", {}, [...Array(7).keys()].map((n) => dayRow(week, addDays(week.monday, n), now))),
  );

function toCalendar(ask, weeks) {
  dialog("Add to your calendar", (close) => {
    const at = h("input", { type: "time", value: "18:00" });
    const many = h("select", {}, [2, 4, 8, 12].map((n) => h("option", { value: n, selected: n === 4 }, `${n} weeks`)));
    const remind = h("select", {}, [["", "No reminder"], [0, "At the start"], [30, "30 minutes before"], [60, "1 hour before"], [720, "12 hours before"]].map(([v, words]) => h("option", { value: v, selected: v === 60 }, words)));
    const wrong = h("p.wrong", { role: "alert" });
    return [
      h("p", {}, "You get a file that every calendar app can open. The plan changes with what you really do, so make a new one now and then."),
      h("div.fields", {}, field("Start time", at), field("How far ahead", many), field("Reminder", remind)),
      wrong,
      h(
        "div.actions",
        {},
        button(
          "Make the file",
          async () => {
            const answer = await ask("calendar", { at: at.value, weeks: Number(many.value), remind: remind.value === "" ? null : Number(remind.value) });
            if (answer.error) return void (wrong.textContent = answer.error);
            await giveFile(answer.name, answer.text, "text/calendar");
            close();
          },
          { class: "main" },
        ),
      ),
    ];
  });
}

/** A window with a few inputs. It stays open while something is not right. */
function add(name, inputs, send, done) {
  dialog(name, (close) => {
    const wrong = h("p.wrong", { role: "alert" });
    return [
      ...inputs,
      wrong,
      h("div.actions", {}, button("Save", async () => {
        const answer = await send();
        if (answer.error) wrong.textContent = capital(answer.error);
        else {
          close();
          done();
        }
      }, { class: "main" })),
    ];
  });
}

function around(ask, profile, again, now) {
  const { races = [], away = [], fixed = {} } = profile;
  const row = (words, soft, name, args) =>
    h("li", {}, h("span", {}, words, " ", h("span.soft", {}, soft)), h("button.plain", { type: "button", "aria-label": `Remove ${words}`, onclick: async () => (await ask(name, { ...args, remove: true }), again()) }, "Remove"));
  const list = [
    ...races.filter((r) => r.day >= now).sort((a, b) => a.day.localeCompare(b.day)).map((r) => row(r.name, `${fullDay(r.day)}, ${r.km} km ${r.sport}${r.main ? "" : ", as training"}`, "race", { name: r.name })),
    ...away.filter((a) => a[1] >= now).sort().map(([from, to]) => row("Away", from === to ? fullDay(from) : `${shortDay(from)} to ${fullDay(to)}`, "away", { start: from })),
    ...Object.keys(DAYS).filter((d) => fixed[d]).map((d) => row(fixed[d].name, `every ${DAYS[d]}, ${fixed[d].minutes} min`, "weekly", { weekday: d })),
  ];
  const input = (type, more = {}) => h("input", { type, ...more });
  const soon = addDays(isoDay(), 1);
  return section(
    "What the plan works around",
    null,
    list.length ? h("ul.list", {}, list) : h("p.soft", {}, "No races, holidays or other sports yet."),
    h(
      "div.actions",
      {},
      button("Add a race", () => {
        const [name, day, km] = [input("text", { maxlength: 80 }), input("date", { min: soon }), input("text", { inputmode: "decimal" })];
        const sport = h("select", {}, ["run", "ride", "swim"].map((s) => h("option", { value: s }, SPORTS[s])));
        const main = choice("Importance", { yes: "Main goal", no: "As training" }, "yes");
        add("Add a race", [h("div.fields", {}, field("Name", name), field("Day", day), field("Distance in km", km), field("Sport", sport)), main, h("p.note", {}, "Before a main goal the plan eases off. A race as training only takes one hard day.")], () => ask("race", { name: name.value, day: day.value, km: km.value, sport: sport.value, main: main.value === "yes" }), again);
      }),
      button("Add days away", () => {
        const [from, to] = [input("date", { min: isoDay() }), input("date", { min: isoDay() })];
        add("Add days away", [h("p", {}, "Days without any training, such as a holiday."), h("div.fields", {}, field("First day", from), field("Last day", to))], () => ask("away", { start: from.value, end: to.value || null }), again);
      }),
      button("Add a weekly sport", () => {
        const [name, long] = [input("text", { maxlength: 40 }), input("text", { inputmode: "numeric" })];
        const day = h("select", {}, Object.entries(DAYS).map(([d, words]) => h("option", { value: d }, words)));
        add("Add a weekly sport", [h("p", {}, "Something you do every week, such as football. The plan counts it as hard training."), h("div.fields", {}, field("What", name), field("Day", day), field("Minutes", long))], () => ask("weekly", { weekday: day.value, name: name.value, minutes: long.value }), again);
      }),
    ),
  );
}

export async function plan({ ask, show }) {
  const root = h("div");
  let weeks = 4;
  async function draw() {
    const [data, { profile }] = await Promise.all([ask("plan", { weeks }), ask("settings")]);
    const again = () => draw();
    const now = data.today ?? isoDay();
    if (data.error) {
      root.replaceChildren(h("div.top", {}, h("h1", {}, "No plan yet"), h("p.what.soft", {}, data.error), h("div.actions", {}, h("a.btn.main", { href: data.error.includes("Today") ? "#today" : "#settings" }, data.error.includes("Today") ? "Go to Today" : "Go to Settings"))), around(ask, profile, again, now));
      return;
    }
    const race = data.race;
    const left = race && Math.round((new Date(`${race.day}T12:00`) - new Date(`${now}T12:00`)) / 864e5);
    root.replaceChildren(
      h(
        "div.top",
        {},
        h("p.label", {}, race ? `${left} days to go` : "Your plan"),
        h("h1", {}, race ? race.name : "The weeks ahead"),
        h("p.what.soft", {}, race ? `${fullDay(race.day)}, ${race.km} km ${race.sport}.` : "Built on what you really do, and it changes with you."),
      ),
      ...data.warnings.map((text) => h("p.line", {}, text)),
      h("div.actions", {}, button("Add to calendar", () => toCalendar(ask, weeks), { class: "main" })),
      h("div.part", {}, data.weeks.map((week) => weekBlock(week, now)), data.more ? button("Show more weeks", () => ((weeks = Math.min(30, weeks + 4)), draw())) : null),
      around(ask, profile, again, now),
      section("What it is built on", null, h("ul.list", {}, data.basis.map((text) => h("li", {}, text)))),
    );
  }
  await draw();
  return root;
}
