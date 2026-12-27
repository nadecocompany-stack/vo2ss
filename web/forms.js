// The questions about a person and their data. Settings and the first start both use these.

import * as keep from "./keep.js";
import { DAYS, SPORTS, button, capital, choice, count, field, h, stepper, yesNo } from "./ui.js";

const GOALS = { fitness: "All-round fitness", short: "Short races", long: "Long races", ftp: "A higher FTP" };
const LEVELS = { beginner: "Beginner", recreational: "Regular", competitive: "Competitive" };
const FIRST_MINUTES = 30; // for somebody who did not fill in anything yet
const PERIODS = { 90: "3 months", 180: "6 months", 365: "1 year", 1095: "3 years" };

const input = (value, more = {}) => h("input", { type: "text", autocomplete: "off", value: value ?? "", ...more });
const number = (value) => input(value, { inputmode: "decimal" });

/** Show what is wrong next to each input. */
function mark(fields, wrong = {}) {
  for (const [name, element] of Object.entries(fields)) element.querySelector(":scope > .wrong").textContent = wrong[name] ? capital(wrong[name]) : "";
}

async function send(ask, args, fields, status) {
  const answer = await ask("save", args);
  mark(fields, answer.wrong);
  status.textContent = answer.wrong ? "Not saved yet: look at the marked answers" : answer.error ? answer.error : "Saved";
  return !answer.wrong && !answer.error;
}

export function training(ask, profile, { words = "Save", after } = {}) {
  const sports = Object.fromEntries(["run", "ride", "swim", "strength"].map((s) => [s, h("input", { type: "checkbox", checked: profile.sports?.includes(s) })]));
  const time = Object.fromEntries(Object.keys(DAYS).map((d) => [d, h("input", { type: "text", inputmode: "numeric", placeholder: "–", value: profile.time ? (profile.time[d] ?? "") : FIRST_MINUTES })]));
  const goal = choice("Goal", GOALS, profile.goal ?? "fitness");
  goal.classList.add("pairs");
  const level = choice("Level", LEVELS, profile.level ?? "recreational");
  const many = h("select", {}, h("option", { value: "" }, "Let the app choose"), [1, 2, 3, 4, 5, 6].map((n) => h("option", { value: n, selected: profile.days_per_week === n }, count(n, "day"))));
  const status = h("p.note", { role: "status" });
  const group = (label, note, ...inside) => h("div.field", { role: "group", "aria-label": label }, h("p.label", {}, label), note ? h("p.note", {}, note) : null, inside, h("p.wrong", { role: "alert" }));
  const fields = {
    sports: group("Your sports", "Only what you have the time, place and gear for.", h("div.checks", {}, Object.entries(sports).map(([s, box]) => h("label.check", {}, box, SPORTS[s])))),
    time: group("Minutes you have", "The most you can train on each day. Cannot train on a day? Go down until you see –.", h("div.days", {}, Object.entries(time).map(([d, box]) => field(DAYS[d].slice(0, 3), box, null, stepper(box, DAYS[d], { first: FIRST_MINUTES }))))),
    days_per_week: field("How many of those days", many),
    goal: group("Goal", null, h("div", {}, goal)),
    level: group("Level", null, h("div", {}, level)),
  };
  // Each day has a field of its own, but what is wrong shows below all of them.
  const save = async () => {
    const args = {
      sports: Object.keys(sports).filter((s) => sports[s].checked),
      time: Object.fromEntries(Object.entries(time).map(([d, box]) => [d, box.value.trim()]).filter(([, v]) => v)),
      goal: goal.value,
      level: level.value,
      days_per_week: many.value ? Number(many.value) : null,
    };
    const missing = {};
    if (!args.sports.length) missing.sports = "Choose at least one sport";
    if (!Object.keys(args.time).length) missing.time = "Fill in at least one day";
    if (Object.keys(missing).length) return void (mark(fields, missing), (status.textContent = ""));
    if (await send(ask, args, fields, status)) after?.();
  };
  return [Object.values(fields), h("div.actions", {}, button(words, save, { class: "main" })), status];
}

export function person(ask, profile, found) {
  const speed = profile.threshold_pace;
  const now = { ...profile, threshold_pace: speed ? `${Math.floor(speed / 60)}:${String(speed % 60).padStart(2, "0")}` : "" };
  const list = [["age", "Age"], ["height_cm", "Height in cm"], ["weight_kg", "Weight in kg"], ["ftp_w", "FTP in watts"], ["threshold_pace", "Run threshold per km"], ["max_hr", "Highest heart rate"], ["threshold_hr", "Threshold heart rate"], ["resting_hr", "Resting heart rate"]];
  const inputs = Object.fromEntries(list.map(([name]) => [name, name === "threshold_pace" ? input(now[name], { placeholder: "4:45" }) : number(now[name])]));
  inputs.sex = h("select", {}, [["", "Rather not say"], ["female", "Female"], ["male", "Male"]].map(([v, words]) => h("option", { value: v, selected: (profile.sex ?? "") === v }, words)));
  const status = h("p.note", { role: "status" });
  const fields = Object.fromEntries(list.map(([name, words]) => [name, field(words, inputs[name], found[name] && !profile[name] ? `Now: ${found[name]}` : null)]));
  fields.sex = field("Sex", inputs.sex, "Makes the load from heart rate more precise.");
  return [
    h("p.soft", {}, "Leave empty what you do not know. The app works it out from your data where it can."),
    h("div.fields", {}, Object.values(fields)),
    h("div.actions", {}, button("Save", () => send(ask, Object.fromEntries(Object.entries(inputs).map(([name, box]) => [name, box.value.trim()])), fields, status))),
    status,
  ];
}

export function health(ask, safety, { words = "Save", after } = {}) {
  const now = { ...safety };
  const status = h("p.note", { role: "status" });
  const cleared = yesNo("Did a doctor say that you may train hard?", safety?.cleared, (v) => (now.cleared = v === "yes"));
  const look = () => (cleared.hidden = !(now.symptoms || now.disease));
  const parts = [
    yesNo("Do you get chest pain, fainting, a racing heart or unusual breathlessness in exercise?", safety?.symptoms, (v) => ((now.symptoms = v === "yes"), look())),
    yesNo("Do you have a heart, kidney or metabolic disease, such as diabetes?", safety?.disease, (v) => ((now.disease = v === "yes"), look())),
    cleared,
  ];
  look();
  const save = async () => {
    if (now.symptoms === undefined || now.disease === undefined) return void (status.textContent = "Answer both questions first");
    if (!cleared.hidden && now.cleared === undefined) return void (status.textContent = "Answer the last question too");
    await ask("safety", { symptoms: now.symptoms, disease: now.disease, cleared: Boolean(now.cleared) });
    status.textContent =
      now.symptoms && !now.cleared
        ? "Saved. Please see a doctor before you train. The app gives no workouts until then."
        : now.disease && !now.cleared
          ? "Saved. Ask your doctor about hard training. Until then you only get easy sessions."
          : "Saved. This is not a medical check, so see a doctor if something changes.";
    after?.(now);
  };
  return [h("p.soft", {}, "Your answers stay on this device. Without them, everything stays easy."), parts, h("div.actions", {}, button(words, save, { class: after ? "main" : null })), status];
}

// --- where the data comes from

const period = (days) => h("select", {}, Object.entries(PERIODS).map(([n, words]) => h("option", { value: n, selected: Number(n) === (days ?? 180) }, words)));

/** Try it first, keep it if it works, and then get everything. */
async function connect({ ask, sync, name, question, args, status, after }) {
  status.textContent = "Trying the connection";
  const answer = await ask(question, args);
  const problem = answer.error ?? (answer.busy || answer.added || answer.known ? null : answer.notes?.[0]);
  await ask("stop");
  if (problem) return void (status.textContent = problem);
  await keep.put(name, args);
  await keep.put("known", true); // so closing the app now does not start the questions again
  status.textContent = "Connected. The first time takes a few minutes. You can use the app meanwhile, but keep it open.";
  const done = await sync();
  if (done && !done.error) status.textContent = `Connected. ${count(answer.added + done.added, "new workout")}.${done.notes?.length ? ` ${done.notes.join(" ")}` : ""}`;
  after?.();
}

const disconnect = (name, again) => button("Disconnect", async () => (await keep.remove(name), again()));

export function garmin({ ask, sync, again, after }, known) {
  const address = input(known?.address, { inputmode: "url", autocapitalize: "none", spellcheck: "false", placeholder: "https://vo2ss-garmin.your-name.workers.dev" });
  const password = input(known?.password, { type: "password" });
  const days = period(known?.days);
  const status = h("p.note", { role: "status" });
  return [
    h("p.soft", {}, "Garmin does not answer web pages, so you need a small server of your own. It is free, and only you can use it. ", h("a", { href: "https://github.com/nadecocompany-stack/VO-2SS/blob/main/server/README.md", target: "_blank", rel: "noreferrer" }, "How to set it up")),
    h("div.fields", {}, field("Address of your server", address), field("Password of your server", password, "Not your Garmin password."), field("How far back", days)),
    h("div.actions", {}, button(known ? "Save and fetch" : "Connect Garmin", () => connect({ ask, sync, name: "garmin", question: "sync_garmin", status, after, args: { address: address.value.trim(), password: password.value.trim(), days: Number(days.value) } })), known ? disconnect("garmin", again) : null),
    status,
  ];
}

export function intervals({ ask, sync, again, after }, known) {
  const key = input(known?.key, { type: "password" });
  const what = choice("What to fetch", { all: "Everything", rides: "MyWhoosh only" }, known && !known.everything ? "rides" : "all");
  const days = period(known?.days);
  const status = h("p.note", { role: "status" });
  return [
    h("p.soft", {}, "Make a free account at ", h("a", { href: "https://intervals.icu", target: "_blank", rel: "noreferrer" }, "intervals.icu"), ", and connect your watch and MyWhoosh there. Then open its settings, go to Developer Settings, and copy the API key."),
    h("div.fields", {}, field("API key", key), field("How far back", days)),
    what,
    h("p.note", {}, "Workouts that reach intervals.icu through Strava cannot come along. Strava does not allow it, so connect your watch there directly."),
    h("div.actions", {}, button(known ? "Save and fetch" : "Connect intervals.icu", () => connect({ ask, sync, name: "intervals", question: "sync_intervals", status, after, args: { key: key.value.trim(), everything: what.value === "all", days: Number(days.value) } })), known ? disconnect("intervals", again) : null),
    status,
  ];
}

export function files({ importFiles, after }) {
  const status = h("p.note", { role: "status" });
  const chosen = h("input", { type: "file", multiple: true, hidden: true });
  const go = button("Choose files", () => chosen.click());
  chosen.addEventListener("change", async () => {
    if (!chosen.files.length) return;
    go.disabled = true;
    status.textContent = "Reading. Keep the app open.";
    const sum = await importFiles([...chosen.files]);
    go.disabled = false;
    chosen.value = "";
    if (!sum) return void (status.textContent = "");
    const skipped = sum.skipped_count ? ` ${count(sum.skipped_count, "file")} skipped.` : "";
    status.textContent = [`${count(sum.added, "new workout")}, ${sum.known} already here.${skipped}`, ...sum.errors].join(" ");
    after?.();
  });
  return [
    h("p.soft", {}, "Strava: ask for your archive on strava.com under Settings, My Account, Download or Delete Your Account, Get Started, Request Your Archive. You get a ZIP by e-mail. Do not unpack it. Loose FIT, GPX and TCX files work too."),
    h("div.actions", {}, go, chosen),
    status,
  ];
}
