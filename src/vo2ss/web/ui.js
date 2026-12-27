// Small helpers to make a page. Text always goes in as text, so a strange name can do no harm.

export const $ = (what, from = document) => from.querySelector(what);

/** h("p", { class: "soft", onclick }, "text", otherElement) */
export function h(tag, options = {}, ...inside) {
  const [name, ...classes] = tag.split(".");
  const element = document.createElement(name || "div");
  if (classes.length) element.className = classes.join(" ");
  for (const [key, value] of Object.entries(options ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on")) element.addEventListener(key.slice(2), value);
    else if (key === "class") element.className += ` ${value}`;
    else if (key === "style") for (const [n, v] of Object.entries(value)) element.style.setProperty(n, v);
    else if (key === "value") element.value = value;
    else element.setAttribute(key, value === true ? "" : value);
  }
  element.append(...inside.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return element;
}

const SVG = "http://www.w3.org/2000/svg";
export function s(tag, options = {}, ...inside) {
  const element = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(options)) if (value !== undefined) element.setAttribute(key, value);
  element.append(...inside.flat(9).filter(Boolean));
  return element;
}

export const icon = (name) => s("svg", { class: "icon", "aria-hidden": "true" }, s("use", { href: `#i-${name}` }));

// --- words and numbers

export const parseDay = (text) => new Date(`${text}T12:00:00`);
export const isoDay = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const addDays = (text, days) => {
  const date = parseDay(text);
  date.setDate(date.getDate() + days);
  return isoDay(date);
};
const format = (options) => {
  const maker = new Intl.DateTimeFormat("en-GB", options);
  return (text) => maker.format(parseDay(text));
};
export const longDay = format({ weekday: "long", day: "numeric", month: "long" });
export const shortDay = format({ day: "numeric", month: "short" });
export const fullDay = format({ day: "numeric", month: "short", year: "numeric" });
export const weekday = format({ weekday: "short" });

export const minutes = (seconds) => (seconds % 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : `${seconds / 60}`);
export const clock = (seconds) => {
  const all = Math.round(seconds);
  const [hour, min, sec] = [Math.floor(all / 3600), Math.floor((all % 3600) / 60), all % 60];
  const two = (n) => String(n).padStart(2, "0");
  return hour ? `${hour}:${two(min)}:${two(sec)}` : `${min}:${two(sec)}`;
};
export const hours = (value) => {
  const all = Math.round(value * 60);
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, "0")}`;
};
export const pace = (speed) => {
  const all = Math.round(1000 / speed);
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, "0")}`;
};
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const count = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

export const SPORTS = { run: "Run", ride: "Ride", swim: "Swim", strength: "Strength", walk: "Walk", other: "Other" };
export const DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

// --- parts of a page

const GRADES = { strong: 3, moderate: 2, weak: 1, judgement: 0 };
export function evidence({ grade, text, link }) {
  const level = GRADES[grade] ?? 0;
  const mark = s("svg", { viewBox: "0 0 34 10", "aria-hidden": "true" });
  if (!level) mark.append(s("path", { d: "M2 5H32", stroke: "var(--vo-ink)", "stroke-width": 1.5 }));
  else
    for (let i = 0; i < 3; i++)
      mark.append(
        s("rect", { x: 1 + i * 12, y: 1.5, width: 7, height: 7, fill: i < level ? "var(--vo-ink)" : "none", stroke: i < level ? "none" : "var(--vo-line-2)" }),
      );
  const words = [mark, capital(grade)];
  return link && /^https:\/\//.test(link)
    ? h("a.ev", { href: link, target: "_blank", rel: "noreferrer", title: text }, words)
    : h("span.ev", { title: text }, words);
}

export const section = (title, note, ...inside) =>
  h("section.part", {}, h("h2", {}, title, note ? h("span", {}, note) : null), inside);

export const button = (text, onclick, options = {}) => h("button.btn", { type: "button", onclick, ...options }, text);

export function field(label, input, note, around = input) {
  const id = input.id || `f${Math.random().toString(36).slice(2, 9)}`;
  input.id = id;
  return h("div.field", {}, h("label", { for: id }, label), around, note ? h("p.note", {}, note) : null, h("p.wrong", { role: "alert" }));
}

/** A number with small arrows, for whoever does not like typing. Under the lowest number it is empty. */
export function stepper(input, name, { step = 5, low = 20, high = 600, first = 30 } = {}) {
  const move = (up) => {
    const now = Number(input.value) || 0;
    let next = up ? Math.floor(now / step) * step + step : Math.ceil(now / step) * step - step;
    if (!now) next = up ? first : 0;
    input.value = next < low ? (up ? low : "") : Math.min(high, next);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const arrow = (up) => {
    let wait;
    const stop = () => clearTimeout(wait);
    const again = (after) => (wait = setTimeout(() => (move(up), again(90)), after));
    const b = h("button", { type: "button", tabindex: -1, "aria-label": `${name}: ${up ? "more" : "less"}` }, s("svg", { viewBox: "0 0 12 8", "aria-hidden": "true" }, s("path", { d: up ? "M1.5 6.5 6 2 10.5 6.5" : "M1.5 1.5 6 6 10.5 1.5" })));
    b.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      event.preventDefault(); // keeps the keyboard of a phone away
      stop();
      move(up);
      again(450); // hold it to go on
    });
    for (const end of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(end, stop);
    b.addEventListener("click", (event) => event.detail || move(up)); // without a pointer, such as a screen reader
    b.addEventListener("contextmenu", (event) => event.preventDefault());
    return b;
  };
  input.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    move(event.key === "ArrowUp");
  });
  return h("div.stepper", {}, input, arrow(true), arrow(false));
}

/** One choice out of a few. The value is on the element, as with an input. */
export function choice(name, options, value, onchange) {
  const group = h("div.choice", { role: "group", "aria-label": name });
  const set = (now) => {
    group.value = now;
    for (const b of group.children) b.setAttribute("aria-pressed", b.dataset.v === String(now));
  };
  for (const [key, words] of Object.entries(options))
    group.append(
      h("button", { type: "button", "data-v": key, onclick: () => (set(key), onchange?.(key)) }, words),
    );
  set(value);
  return group;
}

/** A yes or no question that starts without an answer. */
export const yesNo = (question, value, onchange) => {
  const group = choice(question, { yes: "Yes", no: "No" }, value === undefined ? "" : value ? "yes" : "no", onchange);
  return h("div.question", {}, h("p", {}, question), group);
};

/** A window over the page. It closes with Escape, the cross, or by giving back something. */
export function dialog(title, fill) {
  const box = h("dialog", { "aria-label": title });
  const close = () => box.close();
  box.append(
    h("div.dialog-top", {}, h("h2", {}, title), h("button.close", { type: "button", "aria-label": "Close", onclick: close }, "×")),
    h("div.dialog-body", {}, fill(close)),
  );
  box.addEventListener("close", () => box.remove());
  document.body.append(box);
  box.showModal();
  return box;
}

/** A window with a few inputs. It stays open while something is not right. */
export function add(name, inputs, send, done) {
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

let hiding;
export function say(text, action) {
  const place = $("#say");
  place.replaceChildren(h("p", {}, text), ...(action ? [action] : []));
  place.hidden = false;
  clearTimeout(hiding);
  if (!action) hiding = setTimeout(() => (place.hidden = true), 5000);
}

/** Give a file to the person: the share sheet on a phone, a download elsewhere. */
export async function giveFile(name, content, type) {
  const file = new File([content], name, { type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (problem) {
      if (problem.name === "AbortError") return; // closed by the person
    }
  }
  const link = h("a", { href: URL.createObjectURL(file), download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
