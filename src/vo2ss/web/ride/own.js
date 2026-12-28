// A workout that you made yourself: parts with minutes, watts and turns a minute.
// own: { id, name, parts: [{ minutes, watts, cadence }], repeat: { from, to, times } }

export const LIMITS = { minutes: [0.25, 180], watts: [30, 800], cadence: [60, 130], times: [1, 30] };
const LONGEST_S = 6 * 3600;

const within = (value, [low, high]) => Math.min(high, Math.max(low, value));

/** What somebody typed as a number that can be right. Nothing typed gives "empty". */
export function amount(text, kind, empty = null) {
  const value = Number(String(text).replace(",", "."));
  if (String(text).trim() === "" || !Number.isFinite(value)) return empty;
  return within(kind === "minutes" ? Math.round(value * 4) / 4 : Math.round(value), LIMITS[kind]);
}

/** A first try to change: easy, harder, easier. */
export function example(ftp, id) {
  const watts = (part) => Math.round(((ftp ?? 200) * part) / 5) * 5;
  return {
    id,
    name: "My workout",
    parts: [{ minutes: 10, watts: watts(0.5), cadence: 85 }, { minutes: 5, watts: watts(0.85), cadence: 85 }, { minutes: 3, watts: watts(0.55), cadence: 80 }],
    repeat: { from: 2, to: 3, times: 1 },
  };
}

/** Keep the repeat inside the parts, also after one was removed. */
export function tidy(own) {
  const last = own.parts.length;
  const from = within(own.repeat.from, [1, last]);
  own.repeat = { from, to: within(own.repeat.to, [from, last]), times: within(own.repeat.times, LIMITS.times) };
  return own;
}

/** Take a part out. The repeat stays around the same parts. */
export function without(own, i) {
  own.parts.splice(i, 1);
  if (i + 1 < own.repeat.from) own.repeat.from--;
  if (i + 1 <= own.repeat.to) own.repeat.to--;
  return tidy(own);
}

/** The steps to ride, with the repeats written out. */
export function stepsOf(own, ftp) {
  const { parts, repeat } = tidy(own);
  const highest = Math.max(...parts.map(({ watts }) => watts));
  const steps = parts.map(({ minutes, watts, cadence }, i) => ({ name: `part ${i + 1}`, seconds: Math.round(minutes * 60), watts, cadence, level: watts / (ftp || highest), effort: "" }));
  const block = steps.slice(repeat.from - 1, repeat.to);
  const all = [...steps.slice(0, repeat.from - 1), ...Array.from({ length: repeat.times }, () => block).flat(), ...steps.slice(repeat.to)];
  let seconds = 0;
  return all.filter((step) => (seconds += step.seconds) <= LONGEST_S);
}

/** How long it is, and the mean of the watts. */
export function total(steps) {
  const seconds = steps.reduce((sum, step) => sum + step.seconds, 0);
  return { seconds, watts: seconds ? steps.reduce((sum, step) => sum + step.seconds * step.watts, 0) / seconds : 0 };
}
