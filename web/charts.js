// Small charts in the style of the brand: hairlines, square ends, and the point that is now.

import { SPORTS, capital, h, s, shortDay } from "./ui.js";

const L = 38, R = 8, TOP = 14, BOTTOM = 20;

/** Round steps for an axis, such as 0, 20, 40. */
export function ticks(low, high, many = 4) {
  const rough = (high - low || 1) / many;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough);
  const found = [];
  for (let v = Math.ceil(low / step) * step; v <= high + step / 1e6; v += step) found.push(Number(v.toFixed(6)));
  return found;
}

/** On an axis there is no room for 12,000, so it says 12k there. */
const short = (show, v) => (/^\d+,\d{3}$/.test(show(v)) ? `${Number((v / 1000).toFixed(1))}k` : String(show(v)));

/** The bottom and top of a chart, with some space. Values that are all the same get space too. */
export function room(low, high, zero = false) {
  // Averages of equal values differ in the last digit. An axis cannot show that.
  const size = Math.max(Math.abs(low), Math.abs(high)) || 1;
  const spare = (high - low > size / 1e6 ? high - low : size) * 0.12;
  return [zero ? Math.min(0, low) : low - spare, high + spare];
}

/** Marks for a pace axis: round paces, such as 5:00 and 5:30. Speeds in metres per second. */
export function paceMarks(low, high, metres = 1000) {
  const [fast, slow] = [metres / high, metres / Math.max(low, 0.1)];
  const step = [5, 10, 15, 30, 60, 120, 300, 600, 1800].find((n) => (slow - fast) / n <= 4) ?? 3600;
  const found = [];
  for (let t = Math.ceil(fast / step) * step; t <= slow; t += step) found.push(metres / t);
  return found;
}

function frame(label, height) {
  const svg = s("svg", { role: "img", "aria-label": label });
  const tip = h("div.tip", { hidden: true });
  const chart = h("div.chart", {}, svg, tip);
  const place = (x, width, lines) => {
    tip.replaceChildren(...lines.map((line) => h("div", {}, line)));
    tip.hidden = false;
    tip.style.setProperty("left", `${Math.max(0, Math.min(width - tip.offsetWidth, x + 12))}px`);
  };
  return { svg, tip, chart, place, height };
}

/** Draw again when the width changes, so text keeps its size on every screen. */
function fit(chart, draw) {
  let before = 0;
  new ResizeObserver(([{ contentRect }]) => {
    const width = Math.round(contentRect.width);
    // In the next frame, because drawing changes the height that is being watched here.
    if (width && width !== before) requestAnimationFrame(() => draw((before = width)));
  }).observe(chart);
}

const days = (text) => Date.parse(`${text}T12:00:00Z`) / 864e5;

function follow(svg, tip, find) {
  const move = (event) => find(event.clientX - svg.getBoundingClientRect().left);
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", () => (tip.hidden = true));
}

/**
 * Lines over time. series: [{ name, colour, points: [[day, value]], dots }], one unit for all.
 * band: { low, high } is what is normal for this person. A gap is so many days without a line.
 * dots: true shows only dots, and "too" a line with dots on it.
 */
export function lines({ label, series, show = Math.round, unit = "", band, from, to, height = 200, zero = false, gap = 8, marks = (a, b) => ticks(a, b, 3) }) {
  const { svg, tip, chart, place } = frame(label, height);
  const all = series.flatMap((x) => x.points.map(([, v]) => v)).concat(band ? [band.low, band.high] : []);
  let [low, high] = [Math.min(...all), Math.max(...all)];
  [low, high] = room(low, high, zero);
  const [first, end] = [days(from), Math.max(days(to), days(from) + 1)];
  fit(chart, (W) => {
    const X = (day) => L + ((days(day) - first) / (end - first)) * (W - L - R);
    const Y = (v) => TOP + (1 - (v - low) / (high - low)) * (height - TOP - BOTTOM);
    svg.setAttribute("viewBox", `0 0 ${W} ${height}`);
    const parts = [];
    if (band) parts.push(s("rect", { x: L, y: Y(band.high), width: W - L - R, height: Math.max(1, Y(band.low) - Y(band.high)), fill: "var(--vo-line)", opacity: 0.6 }));
    for (const v of marks(low, high)) {
      parts.push(s("path", { d: `M${L} ${Y(v)}H${W - R}`, stroke: "var(--vo-line)" }));
      parts.push(s("text", { x: L - 8, y: Y(v) + 4, "text-anchor": "end" }, short(show, v)));
    }
    const wide = Math.max(2, Math.min(6, Math.floor(W / 110)));
    for (let i = 0; i < wide; i++) {
      const day = new Date((first + ((end - first) * i) / (wide - 1)) * 864e5).toISOString().slice(0, 10);
      parts.push(s("text", { x: X(day), y: height - 4, "text-anchor": i === 0 ? "start" : i === wide - 1 ? "end" : "middle" }, shortDay(day)));
    }
    for (const { points, colour, dots, dash } of series) {
      if (dots) for (const [day, v] of points) parts.push(s("rect", { x: X(day) - 1.5, y: Y(v) - 1.5, width: 3, height: 3, fill: colour }));
      if (dots !== true) {
        // A long time without a value is a gap, not a line.
        let before = null;
        const d = points.map(([day, v]) => {
          const jump = before === null || days(day) - before > gap;
          before = days(day);
          return `${jump ? "M" : "L"}${X(day).toFixed(1)} ${Y(v).toFixed(1)}`;
        });
        parts.push(s("path", { d: d.join(""), fill: "none", stroke: colour, "stroke-width": 1.5, "stroke-dasharray": dash }));
      }
    }
    const main = series[0].points.at(-1);
    const hair = s("path", { stroke: "var(--vo-line-2)", d: "" });
    const point = s("rect", { width: 7, height: 7, fill: "var(--vo-signal)", x: X(main[0]) - 3.5, y: Y(main[1]) - 3.5 });
    svg.replaceChildren(...parts, hair, point);
    const near = (points, x) => points.reduce((best, p) => (Math.abs(X(p[0]) - x) < Math.abs(X(best[0]) - x) ? p : best));
    chart.find = (x) => {
      const [day, value] = near(series[0].points, x);
      hair.setAttribute("d", `M${X(day)} ${TOP}V${height - BOTTOM}`);
      point.setAttribute("x", X(day) - 3.5);
      point.setAttribute("y", Y(value) - 3.5);
      const same = series.map((x) => [x.name, x.points.find((p) => p[0] === day)]).filter(([, p]) => p);
      place(X(day), W, [shortDay(day), ...same.map(([name, p]) => `${name ? `${name}: ` : ""}${show(p[1])}${unit}`)]);
    };
  });
  follow(svg, tip, (x) => chart.find?.(x));
  return chart;
}

/** One bar for each week, built up from sports. rows: [{ week, parts: { run: 40 } }] */
export function bars({ label, rows, show = Math.round, unit = "", height = 200, whole = false }) {
  const { svg, tip, chart, place } = frame(label, height);
  const sum = (row) => Object.values(row.parts).reduce((a, b) => a + b, 0);
  const high = Math.max(...rows.map(sum), 1e-6) * 1.08;
  fit(chart, (W) => {
    const step = (W - L - R) / rows.length;
    const wide = Math.max(2, Math.min(34, step - 3));
    const Y = (v) => TOP + (1 - v / high) * (height - TOP - BOTTOM);
    svg.setAttribute("viewBox", `0 0 ${W} ${height}`);
    const parts = [];
    for (const v of ticks(0, high, 3).filter((v) => !whole || Number.isInteger(v))) {
      parts.push(s("path", { d: `M${L} ${Y(v)}H${W - R}`, stroke: "var(--vo-line)" }));
      parts.push(s("text", { x: L - 8, y: Y(v) + 4, "text-anchor": "end" }, short(show, v)));
    }
    const each = Math.ceil(rows.length / Math.max(2, Math.floor(W / 100)));
    rows.forEach((row, i) => {
      const x = L + i * step + (step - wide) / 2;
      let done = 0;
      for (const sport of Object.keys(SPORTS)) {
        const v = row.parts[sport];
        if (!v) continue;
        const [top, bottom] = [Y(done + v), Y(done)];
        parts.push(s("rect", { x, y: top, width: wide, height: Math.max(1, bottom - top - (done ? 2 : 0)), fill: colour(sport) }));
        done += v;
      }
      if (i % each === 0) parts.push(s("text", { x: x + wide / 2, y: height - 4, "text-anchor": x + wide / 2 < 24 ? "start" : "middle" }, shortDay(row.week)));
    });
    svg.replaceChildren(...parts);
    chart.find = (x) => {
      const i = Math.max(0, Math.min(rows.length - 1, Math.floor((x - L) / step)));
      const row = rows[i];
      const all = Object.entries(row.parts).filter(([, v]) => v);
      place(L + i * step + wide, W, [`Week of ${shortDay(row.week)}`, ...(all.length ? all.map(([sport, v]) => `${sport === "other" ? "Walk and other" : SPORTS[sport]}: ${show(v)}${unit}`) : ["No training"])]);
    };
  });
  follow(svg, tip, (x) => chart.find?.(x));
  return chart;
}

export const colour = (sport) => (["run", "ride", "swim", "strength"].includes(sport) ? `var(--vo-${sport})` : "var(--vo-easy)");

export const legend = (items) => h("p.legend", {}, items.map(([words, fill]) => h("span", {}, h("i", { style: { background: fill } }), words)));

/** How the time was divided: one bar with three parts. */
export function share(shares) {
  const names = ["easy", "moderate", "hard"];
  return h(
    "div",
    {},
    h("div.share", { role: "img", "aria-label": names.map((n) => `${n} ${Math.round(shares[n] * 100)}%`).join(", ") }, names.filter((n) => shares[n] > 0).map((n) => h("i", { style: { "flex-grow": shares[n], "flex-basis": 0, background: `var(--vo-${n})` } }))),
    legend(names.map((n) => [`${capital(n)} ${Math.round(shares[n] * 100)}%`, `var(--vo-${n})`])),
  );
}
