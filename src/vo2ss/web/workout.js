// The workout as a picture: grain is the effort, a hairline is the target, a point is where you are.

import { capital, h, minutes } from "./ui.js";

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** From a part of the threshold to a height between 0 and 1. */
const height = (level) => Math.max(0.12, Math.min(1, (level - 0.35) / 0.8));

/** The same block again and again becomes one row, such as 4 × 6 min. */
export function rows(steps) {
  const found = [];
  let start = 0;
  for (const step of steps) {
    const same = found.find((row) => row.step.name === step.name && row.step.seconds === step.seconds && row.step.target === step.target);
    if (same) same.times += 1;
    else found.push({ step, times: 1, middle: start + step.seconds / 2 });
    start += step.seconds;
  }
  return found;
}

const target = (step) => step.target ?? step.effort;
const size = (row) => `${row.times > 1 ? `${row.times} × ` : ""}${minutes(row.step.seconds)} min`;

export function workout(session) {
  const steps = session.steps;
  const total = steps.reduce((sum, step) => sum + step.seconds, 0);
  const list = rows(steps);
  const canvas = h("canvas", {
    role: "img",
    "aria-label": `From start to end: ${list.map((row) => `${row.step.name} ${size(row)}, ${target(row.step)}`).join("; ")}`,
  });
  let at = (list.find((row) => row.step.name === "work") ?? list.at(0)).middle;

  const stepAt = (time) => {
    let end = 0;
    for (const step of steps) if (time <= (end += step.seconds)) return step;
    return steps.at(-1);
  };

  function draw() {
    const [W, H, dpr] = [canvas.clientWidth, canvas.clientHeight, Math.min(2, devicePixelRatio || 1)];
    if (!W) return;
    [canvas.width, canvas.height] = [W * dpr, H * dpr];
    const g = canvas.getContext("2d");
    g.scale(dpr, dpr);
    const floor = H - 24;
    const X = (time) => (time / total) * W;
    const Y = (v) => floor - v * (floor - 34);
    const reach = total / 300;
    const soft = (time) => {
      let sum = 0;
      for (let k = -3; k <= 3; k++) sum += height(stepAt(Math.max(0, Math.min(total, time + k * reach))).level);
      return sum / 7;
    };
    let seed = 7; // the same workout always gives the same picture
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = css("--vo-ink");
    for (let i = 0, n = (W * H) / 3.2; i < n; i++) {
      const [time, deep] = [random() * total, random()];
      const v = soft(time);
      const y = Y(v * deep) + (random() - 0.5) * 5;
      if (random() > 0.1 + 0.75 * deep * deep * (0.35 + v * 0.8)) continue;
      g.globalAlpha = Math.min(1, 0.16 + 0.95 * deep * v * random());
      g.fillRect(X(time), y, random() > 0.93 ? 1.6 : 1, 1);
    }
    g.globalAlpha = 1;
    g.strokeStyle = css("--vo-ink");
    g.beginPath();
    let time = 0;
    steps.forEach((step, i) => {
      const y = Math.round(Y(height(step.level))) + 0.5;
      if (i) g.lineTo(X(time), y);
      else g.moveTo(0, y);
      g.lineTo(X((time += step.seconds)), y);
    });
    g.stroke();
    // minutes below
    const tick = total > 7200 ? 30 : total > 3600 ? 15 : total > 1200 ? 10 : 5;
    g.strokeStyle = css("--vo-line-2");
    g.fillStyle = css("--vo-ink-3");
    g.font = '12px "DM Mono", monospace';
    g.beginPath();
    for (let m = 0; m * 60 <= total; m += tick) {
      const x = Math.min(W - 0.5, Math.round(X(m * 60)) + 0.5);
      g.moveTo(x, floor);
      g.lineTo(x, floor + 5);
      g.textAlign = m ? "center" : "left";
      if (x < W - 14) g.fillText(m, x, H - 4);
    }
    g.stroke();
    // the point
    const step = stepAt(at);
    const [x, y] = [X(at), Y(height(step.level))];
    const signal = css("--vo-signal");
    g.strokeStyle = g.fillStyle = signal;
    g.globalAlpha = 0.6;
    g.beginPath();
    g.moveTo(Math.round(x) + 0.5, y);
    g.lineTo(Math.round(x) + 0.5, floor);
    g.stroke();
    g.globalAlpha = 1;
    g.shadowColor = signal;
    g.shadowBlur = 10;
    g.fillRect(x - 3.5, y - 3.5, 7, 7);
    g.shadowBlur = 0;
    g.font = '13px "DM Mono", monospace';
    g.fillStyle = css("--vo-ink");
    const text = `${Math.round(at / 60)} min  ${step.target ?? step.name}`;
    const wide = g.measureText(text).width;
    g.textAlign = "left";
    g.fillText(text, Math.max(0, Math.min(W - wide, x - wide / 2)), 14);
  }

  const go = (time) => {
    at = Math.max(1, Math.min(total, time));
    draw();
  };
  const follow = (event) => {
    const box = canvas.getBoundingClientRect();
    go(((event.clientX - box.left) / box.width) * total);
  };
  canvas.addEventListener("pointermove", follow);
  canvas.addEventListener("pointerdown", follow);
  new ResizeObserver(draw).observe(canvas);
  document.fonts.ready.then(draw);
  const theme = () => (canvas.isConnected ? draw() : removeEventListener("theme", theme));
  addEventListener("theme", theme);

  return h(
    "div.graph",
    {},
    canvas,
    h(
      "ol.steps",
      {},
      list.map((row) =>
        h("li", {}, h("button", { type: "button", onclick: () => go(row.middle) }, h("b", {}, size(row)), h("span", {}, `${capital(row.step.name)}, ${target(row.step)}`))),
      ),
    ),
  );
}
