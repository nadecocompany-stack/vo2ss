// How it is going: fitness, volume, best efforts, sleep and heart. And everything as a file for an AI.

import { bars, colour, legend, lines, paceMarks, share, ticks } from "./charts.js";
import { SPORTS, addDays, button, capital, choice, clock, count, dialog, field, fullDay, giveFile, h, hours, isoDay, pace, section, shortDay } from "./ui.js";

const WORDS = { other: "Walk and other" };
const PERIODS = { 28: "4 weeks", 91: "3 months", 182: "6 months", 365: "1 year" };
const LENGTHS = { 5: "5 s", 30: "30 s", 60: "1 min", 300: "5 min", 1200: "20 min", 3600: "60 min" };
const DISTANCES = { 400: "400 m", 800: "800 m", 1000: "1 km", 1609: "1 mile", 5000: "5 km", 10000: "10 km", 21097: "Half marathon", 42195: "Marathon" };
const asleep = (value) => hours((value + 24) % 24);
const round = (v) => Math.round(v).toLocaleString("en-GB");
const EVERY_DAY = [
  ["steps", "Steps", "", round],
  ["floors", "Floors climbed", "", round],
  ["intensity_min", "Intensity minutes", " min", round],
  ["active_kcal", "Energy from moving", " kcal", round],
];
const SLEEP = [
  ["sleep_h", "Sleep", " h", hours, "sleep_h"],
  ["sleep_score", "Sleep score", "", round],
  ["deep_h", "Deep sleep", " h", hours],
  ["rem_h", "REM sleep", " h", hours],
  ["bedtime", "Asleep at", "", asleep],
  ["breathing", "Breaths per minute at night", "", round],
];
const HEART = [
  ["hrv", "Night HRV", " ms", round, "hrv_ms"],
  ["resting_hr", "Resting heart rate", " bpm", round, "resting_hr"],
  ["average_hr", "Average heart rate of the day", " bpm", round],
  ["stress", "Stress, 0 to 100", "", round],
  ["body_battery", "Highest Body Battery", "", round],
  ["weight_kg", "Weight", " kg", (v) => v.toFixed(1)],
];
const RARE = { weight_kg: 35, vo2max_garmin: 60 }; // days between two values that still make a line

const km = (v) => (v < 100 ? v.toFixed(1) : round(v));
const PER_WEEK = {
  hours: ["Hours", hours, " h"],
  count: ["Workouts", Math.round, ""],
  km: ["Distance", km, " km"],
  load: ["Load", Math.round, ""],
  ascent_m: ["Climbing", round, " m"],
};
const swimPace = (v) => clock(100 / v);
/** What to say about the averages of a sport: name, how to show it, unit. */
const AVERAGES = {
  run: { speed: ["Average pace", pace, " per km"], hr: ["Average heart rate", round, " bpm"], cadence: ["Steps per minute", round, ""], power: ["Average power", round, " W"] },
  ride: { average_power: ["Average power", round, " W"], power: ["Weighted power", round, " W"], speed: ["Average speed", (v) => (v * 3.6).toFixed(1), " km/h"], hr: ["Average heart rate", round, " bpm"], cadence: ["Turns per minute", round, ""] },
  swim: { speed: ["Average pace", swimPace, " per 100 m"], hr: ["Average heart rate", round, " bpm"] },
};
const RECORDS = {
  longest_run_km: ["Longest run", (v) => `${km(v)} km`],
  longest_ride_km: ["Longest ride", (v) => `${km(v)} km`],
  longest_swim_km: ["Longest swim", (v) => `${km(v)} km`],
  longest_h: ["Longest workout", (v) => `${hours(v)} h`],
  most_climbing_m: ["Most climbing", (v) => `${round(v)} m`],
  biggest_week_h: ["Biggest week", (v) => `${hours(v)} h`],
  weeks_in_a_row: ["Weeks in a row with training", round],
  most_steps: ["Most steps in a day", round],
};

/** One VO2max: from the watch, else the best estimate from a hard effort, else the highest of the rest. */
export const oneVo2max = (all) =>
  all.find((e) => e.origin === "garmin") ??
  [...all].sort((a, b) => Number(b.usable) - Number(a.usable) || b.value - a.value)[0];

const source = (e) => (e.origin === "you" ? "You entered this" : e.basis ? `${e.basis}${e.day ? `, ${fullDay(e.day)}` : ""}` : e.origin === "garmin" ? "From Garmin" : "Estimate");

function tiles({ thresholds: t, vo2max, weight_kg: weight }) {
  const list = [];
  const put = (name, e, value, unit) => e && list.push([name, value, unit, e.usable === false ? `Probably ${name === "Run threshold" ? "faster" : "higher"}. ${capital(source(e))}` : capital(source(e))]);
  put("FTP", t.ftp_w, t.ftp_w && Math.round(t.ftp_w.value), weight && t.ftp_w ? `W, ${(t.ftp_w.value / weight).toFixed(1)} per kg` : "W");
  put("Run threshold", t.threshold_speed_ms, t.threshold_speed_ms && pace(t.threshold_speed_ms.value), "per km");
  const best = oneVo2max(vo2max);
  put("VO2max", best, best?.value.toFixed(0), "");
  put("Highest heart rate", t.max_hr, t.max_hr && Math.round(t.max_hr.value), "bpm");
  put("Threshold heart rate", t.threshold_hr, t.threshold_hr && Math.round(t.threshold_hr.value), "bpm");
  put("Resting heart rate", t.resting_hr, Math.round(t.resting_hr.value), "bpm");
  return h("dl.tiles", {}, list.map(([name, value, unit, words]) => h("div", {}, h("dt", {}, name), h("dd", {}, h("b", {}, String(value), h("small", {}, unit)), h("span", {}, words)))));
}

function table(heads, rows) {
  return h("div.scroll", { tabindex: 0 }, h("table", {}, h("thead", {}, h("tr", {}, heads.map(([words, num]) => h("th", { scope: "col", class: num ? "num" : null }, words)))), h("tbody", {}, rows.map((row) => h("tr", {}, row.map((value, i) => h("td", { class: heads[i][1] ? "num" : null }, value ?? "")))))));
}

const tempo = (w) => {
  if (w.sport === "ride") return w.power ? `${round(w.average_power ?? w.power)} W` : w.speed ? `${(w.speed * 3.6).toFixed(1)} km/h` : "–";
  return w.speed > 0.3 ? (w.sport === "swim" ? `${swimPace(w.speed)} /100 m` : `${pace(w.speed)} /km`) : "–";
};

function workouts(list) {
  const root = h("div");
  const some = (many) => {
    const rows = list.slice(0, many).map((w) => [shortDay(w.day), SPORTS[w.sport] ?? w.sport, String(w.minutes), w.km ? w.km.toFixed(1) : "–", tempo(w), w.hr ? round(w.hr) : "–", String(w.load)]);
    root.replaceChildren(table([["Day"], ["Sport"], ["Min", true], ["Km", true], ["Pace or power", true], ["Heart rate", true], ["Load", true]], rows), many < list.length ? h("div.actions", {}, button("Show all", () => some(list.length))) : "");
  };
  some(12);
  return root;
}

const kmh = (v) => (v * 3.6).toFixed(1);
const PLACES = { garmin: "Garmin", strava: "Strava", mywhoosh: "MyWhoosh", intervals: "intervals.icu", file: "From a file" };
const INDOORS = ", indoors with VO-2SS"; // how the Ride page ends the name of a ride
/** The columns of the overview of rides: name, what to show, unit. */
const OF_A_RIDE = [
  ["Min", (r) => r.seconds / 60, round],
  ["Km", (r) => r.km || null, km],
  ["Km/h", (r) => r.speed, kmh],
  ["Avg W", (r) => r.average_power ?? r.power, round],
  ["Weighted", (r) => r.power, round],
  ["20 min", (r) => r.best_20min, round],
  ["5 s", (r) => r.best_5s, round],
  ["rpm", (r) => r.cadence, round],
  ["bpm", (r) => r.hr, round],
  ["Climb", (r) => r.ascent_m || null, round],
  ["Load", (r) => r.load, round],
];
const ORDERS = { new: ["Newest first", null], long: ["Longest first", (r) => r.km], fast: ["Fastest first", (r) => r.speed], strong: ["Most watts first", (r) => r.average_power ?? r.power], climb: ["Most climbing first", (r) => r.ascent_m] };

function rideTotals({ month, year, ever }) {
  const rows = [
    ["Rides", (t) => t.count, round, ""], ["Distance", (t) => t.km || null, km, " km"], ["Time", (t) => t.hours, hours, " h"], ["Climbing", (t) => t.ascent_m || null, round, " m"],
    ["Average speed", (t) => t.speed, kmh, " km/h"], ["Average power", (t) => t.average_power, round, " W"], ["Weighted power", (t) => t.power, round, " W"],
    ["Turns per minute", (t) => t.cadence, round, ""], ["Average heart rate", (t) => t.hr, round, " bpm"], ["Longest", (t) => t.longest_km || null, km, " km"], ["Load", (t) => t.load, round, ""],
  ];
  const words = (value, show, unit) => (value === undefined || value === null ? "–" : `${show(value)}${unit}`);
  return table([["Rides"], ["4 weeks", true], ["This year", true], ["Ever", true]], rows.filter(([, find]) => (find(ever) ?? null) !== null).map(([name, find, show, unit]) => [name, ...[month, year, ever].map((t) => words(t ? find(t) : null, show, unit))]));
}

function rideList(list) {
  const root = h("div");
  let many = 25;
  const draw = () => {
    const by = ORDERS[order][1];
    const sorted = by ? [...list].sort((a, b) => (by(b) ?? 0) - (by(a) ?? 0)) : list;
    // A column that is empty for every ride only takes space.
    const columns = OF_A_RIDE.filter(([, find]) => list.some((r) => (find(r) ?? null) !== null));
    const rows = sorted.slice(0, many).map((r) => {
      const indoors = r.name.endsWith(INDOORS);
      const from = indoors ? "indoors" : (PLACES[r.source] ?? "");
      const name = indoors ? r.name.slice(0, -INDOORS.length) : r.name;
      return [h("span", {}, fullDay(r.day), h("span.soft.under", {}, [name, from].filter(Boolean).join(", "))), ...columns.map(([, find, show]) => ((find(r) ?? null) === null ? "–" : show(find(r))))];
    });
    root.replaceChildren(table([["Ride"], ...columns.map(([name]) => [name, true])], rows), many < list.length ? h("div.actions", {}, button("Show all", () => ((many = list.length), draw()))) : "");
  };
  draw();
  const pick = h("select.sport", { "aria-label": "Order", onchange: (e) => ((order = e.target.value), draw()) }, Object.entries(ORDERS).map(([key, [name]]) => h("option", { value: key, selected: key === order }, name)));
  return [h("div.pick", {}, pick), root];
}

function allRides(data) {
  if (!data.rides.length) return [h("p.soft", {}, "No rides yet. Ride indoors on the Ride page, or connect Garmin in Settings."), h("div.actions", {}, h("a.btn.main", { href: "#ride" }, "Ride indoors"))];
  const charts = trendCharts("ride", data.trends, data);
  return [
    section("All together", null, rideTotals(data.totals), h("p.note", {}, "Every ride counts, also without a heart rate. A ride without some number is only left out of the average of that number. Weighted power counts hard parts for more, because they cost more.")),
    charts.length ? section("The last year", "Each dot is a ride, the line is 4 weeks", h("div.columns", {}, charts)) : "",
    section("Every ride", String(data.rides.length), rideList(data.rides), h("p.note", {}, "Avg W is the plain average, and Weighted counts hard parts for more. 20 min and 5 s are your most watts over that time. rpm is turns of the pedals per minute, bpm is your heart rate.")),
  ];
}

/** This period next to the one before it. rows: [name, now, before, show, unit] */
function versus(title, rows) {
  const known = rows.filter(([, now]) => now !== undefined && now !== null);
  if (!known.length) return null;
  const words = (v, show, unit) => (v === undefined || v === null ? "–" : `${show(v)}${unit}`);
  return table([[title], ["Now", true], ["Before", true]], known.map(([name, now, before, show, unit = ""]) => [name, words(now, show, unit), words(before, show, unit)]));
}

function trainingVersus({ now, before }) {
  const [a, b] = [now.training, before.training ?? undefined];
  const parts = [
    versus("Everything", [
      ["Workouts", a.count, b?.count, round],
      ["Days with training", a.days, b?.days, round],
      ["Time", a.hours, b?.hours, hours, " h"],
      ["Load", a.load, b?.load, round],
      ["Climbing", a.ascent_m || null, b?.ascent_m, round, " m"],
    ]),
  ];
  for (const sport of Object.keys(SPORTS)) {
    const [x, y] = [a.sports[sport], b?.sports[sport]];
    if (!x && !y) continue;
    const averages = Object.entries(AVERAGES[sport] ?? {}).map(([key, [name, show, unit]]) => [name, x?.[key] ?? (y?.[key] ? null : undefined), y?.[key], show, unit]);
    parts.push(
      versus(SPORTS[sport], [
        ["Workouts", x?.count ?? 0, b && (y?.count ?? 0), round],
        ["Time", x?.hours ?? 0, b && (y?.hours ?? 0), hours, " h"],
        ["Distance", x?.km || null, y?.km || null, km, " km"],
        ["Longest", x?.longest_km || null, y?.longest_km || null, km, " km"],
        ...averages,
      ]),
    );
  }
  return parts.filter(Boolean);
}

function bodyVersus({ now, before }) {
  const rows = (kinds) => kinds.map(([key, name, unit, show]) => [name, now.body[key], before.body[key], show, unit]);
  return [versus("Per day", rows(EVERY_DAY)), versus("Per night", rows(SLEEP)), versus("Heart and recovery", rows(HEART))].filter(Boolean);
}

/** Every workout as a dot, with the average of four weeks as a line. */
function trendCharts(sport, found, data) {
  return Object.entries(AVERAGES[sport])
    .filter(([key]) => found[key])
    .map(([key, [name, show, unit]]) => {
      const metres = sport === "swim" ? 100 : 1000;
      const marks = key !== "speed" ? undefined : sport === "ride" ? (a, b) => ticks(a * 3.6, b * 3.6, 3).map((v) => v / 3.6) : (a, b) => paceMarks(a, b, metres);
      const { points, average } = found[key];
      return h("div", {}, h("h3.label", {}, name), lines({ label: `${name} of every ${sport}, with the average of 4 weeks`, from: data.from, to: data.today, show, unit, marks, gap: 28, height: 150, series: [{ name: "4 weeks", colour: "var(--vo-ink)", points: average }, { name: "That day", colour: "var(--vo-ink-3)", points, dots: true }] }));
    });
}

function bests({ power_w: power, run_s: run }) {
  const row = (names, show) => ([size, best]) => [names[size] ?? size, best.recent ? show(best.recent) : "–", best.recent ? shortDay(best.recent.day) : "", show(best.ever), fullDay(best.ever.day)];
  const heads = (first) => [[first], ["90 days", true], ["", true], ["Ever", true], ["", true]];
  const watts = (b) => `${Math.round(b.value)} W${b.per_kg ? ` (${b.per_kg.toFixed(1)}/kg)` : ""}`;
  const parts = [];
  if (Object.keys(run).length) parts.push(table(heads("Run"), Object.entries(run).map(row(DISTANCES, (b) => clock(b.value)))));
  if (Object.keys(power).length) parts.push(table(heads("Power"), Object.entries(power).map(row(LENGTHS, watts))));
  return parts;
}

function takeAlong(ask, from, to) {
  dialog("Export for an AI", (close) => {
    const first = h("input", { type: "date", value: from, max: isoDay() });
    const last = h("input", { type: "date", value: to, max: isoDay() });
    const wrong = h("p.wrong", { role: "alert" });
    const get = async () => {
      const answer = await ask("export", { start: first.value, end: last.value });
      wrong.textContent = answer.error ?? "";
      return answer.error ? null : answer;
    };
    const copy = button("Copy", async () => {
      const answer = await get();
      if (!answer) return;
      try {
        await navigator.clipboard.writeText(answer.text);
        copy.textContent = "Copied";
      } catch {
        wrong.textContent = "Your browser does not allow copying here. Use the file";
      }
    });
    return [
      h("p", {}, "One text with your workouts, fitness, sleep and heart rate. It starts with an explanation and a question, so you can give it to any AI as it is."),
      h("div.fields", {}, field("First day", first), field("Last day", last)),
      h("p.note", {}, "Your name, routes, keys and answers to the health questions are not in it. The names of your races are. What you give to an AI, that company can see."),
      wrong,
      h("div.actions", {}, button("Get the file", async () => { const answer = await get(); if (answer) { await giveFile(answer.name, answer.text, "text/markdown"); close(); } }, { class: "main" }), copy),
    ];
  });
}

function healthChart([name, words, unit, show, normal], data) {
  const points = data.health[name];
  if (points.length < 2) return null;
  const rare = RARE[name];
  const known = normal && data.recovery[normal];
  const band = known?.normal_from !== undefined ? { low: known.normal_from, high: known.normal_to } : null;
  const week = points.map(([day], i) => {
    const near = points.slice(Math.max(0, i - 6), i + 1).filter(([d]) => d > addDays(day, -7));
    return [day, near.reduce((sum, [, v]) => sum + v, 0) / near.length];
  });
  const series = rare
    ? [{ name: "", colour: "var(--vo-ink)", points, dots: "too" }]
    : [{ name: "7 days", colour: "var(--vo-ink)", points: week }, { name: "That day", colour: "var(--vo-ink-3)", points, dots: true }];
  return h(
    "div",
    {},
    h("h3.label", {}, words),
    lines({ label: rare ? words : `${words} per day, with the average of 7 days`, from: data.from, to: data.today, unit, show, band, gap: rare, height: 150, series }),
  );
}

/** Bars per week, with a choice of what to count. */
function perWeek(weeks) {
  const root = h("div");
  const draw = () => {
    const [name, show, unit] = PER_WEEK[counted];
    const rows = weeks.map(({ week, sports }) => {
      const parts = {};
      for (const [sport, t] of Object.entries(sports)) {
        const group = sport === "walk" ? "other" : sport; // both are grey, so together
        parts[group] = (parts[group] ?? 0) + t[counted];
      }
      return { week, parts };
    });
    const used = Object.keys(SPORTS).filter((sport) => rows.some((w) => w.parts[sport]));
    const total = rows.reduce((sum, w) => sum + Object.values(w.parts).reduce((a, b) => a + b, 0), 0);
    root.replaceChildren(
      h("p.label", {}, `${show(total)}${unit} in ${weeks.length} weeks`),
      total ? bars({ label: `${name} per week, by sport`, rows, show, unit, whole: counted === "count" }) : h("p.soft", {}, "Nothing in this period."),
      used.length ? legend(used.map((sport) => [WORDS[sport] ?? SPORTS[sport], colour(sport)])) : "",
    );
  };
  draw();
  const pick = h("select.sport", { "aria-label": "What to count", onchange: (e) => ((counted = e.target.value), draw()) }, Object.entries(PER_WEEK).map(([key, [name]]) => h("option", { value: key, selected: key === counted }, name)));
  return [h("div.pick", {}, pick), root];
}

// These stay while the app is open.
let period = "91";
let view = "training";
let counted = "hours";
let order = "new";

export async function progress({ ask }) {
  const root = h("div");
  if (location.hash === "#progress/body") view = "body";
  if (location.hash === "#progress/rides") view = "rides";
  const views = () => h("div.actions", {}, choice("What to show", { training: "Training", rides: "Rides", body: "Body" }, view, (value) => ((view = value), draw())));
  async function draw() {
    if (view === "rides") {
      const all = await ask("rides");
      if (all.error) throw new Error(all.error);
      root.replaceChildren(h("div.top", {}, h("p.label", {}, "All your rides"), h("h1", {}, "Progress")), views(), ...allRides(all));
      return;
    }
    const data = await ask("progress", { days: Number(period) });
    if (data.error) throw new Error(data.error);
    const top = [h("p.label", {}, `${fullDay(data.from)} to ${fullDay(data.today)}`), h("h1", {}, "Progress")];
    if (!data.activities && !Object.values(data.health).some((list) => list.length)) {
      root.replaceChildren(h("div.top", {}, top[1], h("p.what.soft", {}, "Nothing to show yet. Connect your watch or add files first."), h("div.actions", {}, h("a.btn.main", { href: "#settings" }, "Get your data in"))));
      return;
    }
    const now = data.fitness.at(-1);
    const same = data.same_heart_rate;
    const trend = [["speed_ms", (v) => `${pace(v)} per km`], ["power_w", (v) => `${Math.round(v)} W`]].flatMap(([key, show]) => {
      const months = Object.entries(same[key] ?? {});
      return months.length > 1 ? [[key, months.slice(-6), show]] : [];
    });
    const charts = (kinds) => kinds.map((kind) => healthChart(kind, data)).filter(Boolean);
    const words = PERIODS[period];
    const against = (parts, note) => (parts.length ? section(`These ${words.replace(/^1 year$/, "12 months")}`, `Next to the ${words.replace(/^1 year$/, "12 months")} before`, h("div.columns", {}, parts), note ? h("p.note", {}, note) : null) : "");
    const goal = data.period.steps_goal;
    const uneven = data.period.now.training.not_steady;
    const bestTables = bests(data.bests);

    const training = () => [
      ...data.news.map((text) => h("p.line", {}, text)),
      data.activities ? against(trainingVersus(data.period), [uneven ? `${count(uneven, "run was", "runs were")} slower than walking on average, such as football. That counts as training, but not in your averages.` : "", data.period.before.training ? "" : `The app has no workouts from the whole period before, so it cannot compare. For that it needs your data from ${fullDay(data.period.before_from)}.`].filter(Boolean).join(" ")) : h("p.soft", {}, "No workouts yet."),
      data.activities ? section("Where you stand", null, tiles(data)) : "",
      data.health.vo2max_garmin.length > 1 ? section("VO2max", "From your watch", healthChart(["vo2max_garmin", "Most people see this change over months, not days", "", (v) => v.toFixed(1)], data)) : "",
      now && data.fitness.length > 1
        ? section(
            "Fitness and fatigue",
            `Now ${Math.round(now.fitness)} and ${Math.round(now.fatigue)}`,
            lines({ label: "Fitness and fatigue per day", from: data.from, to: data.today, zero: true, height: 240, series: [{ name: "Fitness", colour: "var(--vo-ink)", points: data.fitness.map((d) => [d.day, d.fitness]) }, { name: "Fatigue", colour: "var(--vo-ink-3)", dash: "3 3", points: data.fitness.map((d) => [d.day, d.fatigue]) }] }),
            legend([["Fitness, average load of 42 days", "var(--vo-ink)"], ["Fatigue, average load of 7 days (dashed)", "var(--vo-ink-3)"]]),
            data.fitness_ready ? null : h("p.note", {}, "Fitness needs six weeks of data before it means something."),
            h("p.note", {}, "Load says how much a workout asked. One hour at your threshold is 100."),
          )
        : "",
      data.activities ? section("Per week", null, perWeek(data.weeks)) : "",
      ...Object.entries(data.trends).map(([sport, found]) => section(`${{ run: "Running", ride: "Riding", swim: "Swimming" }[sport]}`, "Each dot is a workout, the line is 4 weeks", h("div.columns", {}, trendCharts(sport, found, data)), sport === "run" ? h("p.note", {}, "Higher is faster. Easy runs and hills make the average slower, so slower is not always worse.") : null)),
      trend.length
        ? section("At the same heart rate", `${Math.round(same.from_bpm)} to ${Math.round(same.to_bpm)} bpm`, h("p.soft", {}, "Faster or stronger at the same heart rate means that you got fitter."), trend.map(([key, months, show]) => table([["Month"], [key === "speed_ms" ? "Pace" : "Power", true]], months.map(([month, value]) => [new Date(`${month}-15T12:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }), show(value)]))))
        : "",
      data.intensity.hours ? section("Easy and hard", "Last 4 weeks", share(data.intensity.shares), h("p.note", {}, "Most people get fitter with most of their time easy. The app aims for at least 70%.")) : "",
      bestTables.length ? section("Best efforts", null, h("div.columns", {}, bestTables)) : "",
      data.records.length ? section("Records", "In all your data", table([["What"], ["Most", true], ["Day", true]], data.records.map(({ what, value, day }) => [RECORDS[what][0], RECORDS[what][1](value), `${{ biggest_week_h: "week of ", weeks_in_a_row: "from " }[what] ?? ""}${fullDay(day)}`]))) : "",
      data.workouts.length ? section("Workouts", String(data.workouts.length), workouts(data.workouts)) : "",
    ];
    const body = () => {
      const parts = [["Every day", null, EVERY_DAY], ["Sleep", null, SLEEP], ["Heart and recovery", "The band is normal for you", HEART]].map(([title, note, kinds]) => [title, note, charts(kinds)]);
      if (!parts.some(([, , list]) => list.length)) return [h("p.soft", {}, "Sleep, steps and heart rate appear here once your watch is connected.")];
      return [
        against(bodyVersus(data.period), goal.of ? `You reached your step goal on ${goal.reached} of ${goal.of} days. Today does not count yet in what is still going up.` : null),
        ...parts.filter(([, , list]) => list.length).map(([title, note, list]) => section(title, note, h("div.columns", {}, list))),
        h("p.note", {}, "Each dot is a day, the line is the average of 7 days. In intensity minutes a vigorous minute counts double. Sleep stages, stress and Body Battery are guesses of your watch, so look at weeks and not at one night."),
      ];
    };

    root.replaceChildren(
      h("div.top", {}, top),
      h("div.actions", {}, choice("Period", PERIODS, period, (value) => ((period = value), draw())), button("Export for an AI", () => takeAlong(ask, data.from, data.today))),
      views(),
      ...(view === "body" ? body() : training()),
    );
  }
  await draw();
  return root;
}
