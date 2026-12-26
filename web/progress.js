// How it is going: fitness, volume, best efforts, sleep and heart. And everything as a file for an AI.

import { bars, colour, legend, lines, share } from "./charts.js";
import { SPORTS, addDays, button, capital, choice, clock, dialog, field, fullDay, giveFile, h, hours, isoDay, pace, section, shortDay } from "./ui.js";

const WORDS = { other: "Walk and other" };
const PERIODS = { 28: "4 weeks", 91: "3 months", 182: "6 months", 365: "1 year" };
const LENGTHS = { 5: "5 s", 30: "30 s", 60: "1 min", 300: "5 min", 1200: "20 min", 3600: "60 min" };
const DISTANCES = { 400: "400 m", 800: "800 m", 1000: "1 km", 1609: "1 mile", 5000: "5 km", 10000: "10 km", 21097: "Half marathon", 42195: "Marathon" };
const HEALTH = [
  ["hrv", "Night HRV", " ms", Math.round, "hrv_ms"],
  ["resting_hr", "Resting heart rate", " bpm", Math.round, "resting_hr"],
  ["sleep_h", "Sleep", " h", hours, "sleep_h"],
  ["sleep_score", "Sleep score", "", Math.round],
  ["average_hr", "Average heart rate of the day", " bpm", Math.round],
  ["weight_kg", "Weight", " kg", (v) => v.toFixed(1)],
];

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

function workouts(list) {
  const root = h("div");
  const some = (many) => {
    const rows = list.slice(0, many).map((w) => [shortDay(w.day), SPORTS[w.sport] ?? w.sport, String(w.minutes), w.km ? w.km.toFixed(1) : "–", String(w.load)]);
    root.replaceChildren(table([["Day"], ["Sport"], ["Min", true], ["Km", true], ["Load", true]], rows), many < list.length ? h("div.actions", {}, button("Show all", () => some(list.length))) : "");
  };
  some(12);
  return root;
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
  const known = normal && data.recovery[normal];
  const band = known?.normal_from !== undefined ? { low: known.normal_from, high: known.normal_to } : null;
  const week = points.map(([day], i) => {
    const near = points.slice(Math.max(0, i - 6), i + 1).filter(([d]) => d > addDays(day, -7));
    return [day, near.reduce((sum, [, v]) => sum + v, 0) / near.length];
  });
  return h(
    "div",
    {},
    h("h3.label", {}, words),
    lines({ label: `${words} per day, with the average of 7 days`, from: data.from, to: data.today, unit, show, band, height: 150, series: [{ name: "7 days", colour: "var(--vo-ink)", points: week }, { name: "That day", colour: "var(--vo-ink-3)", points, dots: true }] }),
  );
}

let period = "91"; // stays while the app is open

export async function progress({ ask }) {
  const root = h("div");
  async function draw() {
    const data = await ask("progress", { days: Number(period) });
    if (data.error) throw new Error(data.error);
    const top = [h("p.label", {}, `${fullDay(data.from)} to ${fullDay(data.today)}`), h("h1", {}, "Progress")];
    if (!data.activities && !Object.values(data.health).some((list) => list.length)) {
      root.replaceChildren(h("div.top", {}, top[1], h("p.what.soft", {}, "Nothing to show yet. Connect your watch or add files first."), h("div.actions", {}, h("a.btn.main", { href: "#settings" }, "Get your data in"))));
      return;
    }
    const weeks = data.weeks.map(({ week, sports }) => {
      const parts = {};
      for (const [sport, t] of Object.entries(sports)) {
        const name = sport === "walk" ? "other" : sport; // both are grey, so together
        parts[name] = (parts[name] ?? 0) + t.hours;
      }
      return { week, parts };
    });
    const used = Object.keys(SPORTS).filter((sport) => weeks.some((w) => w.parts[sport]));
    const total = weeks.reduce((sum, w) => sum + Object.values(w.parts).reduce((a, b) => a + b, 0), 0);
    const now = data.fitness.at(-1);
    const same = data.same_heart_rate;
    const trend = [["speed_ms", (v) => `${pace(v)} per km`], ["power_w", (v) => `${Math.round(v)} W`]].flatMap(([key, show]) => {
      const months = Object.entries(same[key] ?? {});
      return months.length > 1 ? [[key, months.slice(-6), show]] : [];
    });
    const health = HEALTH.map((kind) => healthChart(kind, data)).filter(Boolean);
    const bestTables = bests(data.bests);

    root.replaceChildren(
      h("div.top", {}, top),
      h("div.actions", {}, choice("Period", PERIODS, period, (value) => ((period = value), draw())), button("Export for an AI", () => takeAlong(ask, data.from, data.today))),
      ...data.news.map((text) => h("p.line", {}, text)),
      ...(data.activities ? [section("Where you stand", null, tiles(data))] : []),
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
      data.activities
        ? section("Hours per week", `${hours(total)} h in ${weeks.length} weeks`, total ? bars({ label: "Hours of training per week, by sport", rows: weeks, show: hours, unit: " h" }) : h("p.soft", {}, "No training in this period."), used.length ? legend(used.map((sport) => [WORDS[sport] ?? SPORTS[sport], colour(sport)])) : null)
        : "",
      data.intensity.hours ? section("Easy and hard", "Last 4 weeks", share(data.intensity.shares), h("p.note", {}, "Most people get fitter with most of their time easy. The app aims for at least 70%.")) : "",
      trend.length
        ? section("At the same heart rate", `${Math.round(same.from_bpm)} to ${Math.round(same.to_bpm)} bpm`, h("p.soft", {}, "Faster or stronger at the same heart rate means that you got fitter."), trend.map(([key, months, show]) => table([["Month"], [key === "speed_ms" ? "Pace" : "Power", true]], months.map(([month, value]) => [new Date(`${month}-15T12:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }), show(value)]))))
        : "",
      health.length ? section("Sleep and heart", "The band is normal for you", h("div.columns", {}, health)) : "",
      bestTables.length ? section("Best efforts", null, h("div.columns", {}, bestTables)) : "",
      data.workouts.length
        ? section("Workouts", String(data.workouts.length), workouts(data.workouts))
        : "",
    );
  }
  await draw();
  return root;
}
