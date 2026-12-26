// A small server that each person runs for themselves. It passes Garmin data on to the VO-2SS web app,
// because Garmin does not answer web pages directly. It only reads, and it stores and logs nothing.

const GARMIN = "https://personal.connectapi.garmin.com";
const TOKEN = "/personalapitoken-service/personal-api/personal-api-key/token";
const SHORTEST_PASSWORD = 20;
const MOST_DAYS = 31; // Garmin refuses longer periods for some kinds
const RENEW_BEFORE_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 30_000;

class Problem extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// --- what may be asked. Nothing else gets through.

const range = ({ start, end }) => `${start}/${end}`;
const query = (values) => `?${new URLSearchParams(values)}`;
const between = ({ start, end }) => query({ startDate: start, endDate: end });

const KINDS = {
  sleep: (p) => `/sleep-service/sleep/dailySleepSummariesByDate${between(p)}`,
  hrv: (p) => `/hrv-service/hrv/daily/${range(p)}`,
  body_battery: (p) => `/wellness-service/wellness/bodyBattery/reports/daily${between(p)}`,
  summary: (p) => `/usersummary-service/v2/dailysummaries${between(p)}`,
  vo2max: (p) => `/metrics-service/metrics/maxmet/daily/${range(p)}`,
  weight: (p) => `/weight-service/weight/range/${range(p)}?includeAll=true`,
};

function day(params, name) {
  const value = params.get(name) ?? "";
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  // 30 February becomes a day in March, so compare it with what was asked.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value)
    throw new Problem(400, "question", `"${name}" must be a day, such as 2026-12-26`);
  return value;
}

function period(params, most = Infinity) {
  const [start, end] = [day(params, "start"), day(params, "end")];
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  if (days < 1) throw new Problem(400, "question", '"end" is before "start"');
  if (days > most) throw new Problem(400, "question", `Ask at most ${most} days at once`);
  return { start, end };
}

function number(params, name, usual, most) {
  const value = params.get(name) ?? String(usual);
  if (!/^\d{1,6}$/.test(value) || Number(value) > most)
    throw new Problem(400, "question", `"${name}" must be a number up to ${most}`);
  return Number(value);
}

/** The address at Garmin for a question to this server. */
export function garminPath(url) {
  const [, first, kind, id, ...rest] = url.pathname.split("/");
  if (first !== "garmin" || rest.length) return null;
  if (kind === "file" && /^[1-9]\d{0,19}$/.test(id ?? "")) return `/download-service/files/activity/${id}`;
  if (id !== undefined) return null;
  const params = url.searchParams;
  if (kind === "activities") {
    const { start, end } = period(params);
    return `/activitylist-service/activities/search/activities${query({
      start: number(params, "from", 0, 999_999),
      limit: number(params, "limit", 50, 100),
      startDate: start,
      endDate: end,
    })}`;
  }
  if (kind === "heart_rate") return `/wellness-service/wellness/dailyHeartRate${query({ date: day(params, "day") })}`;
  return Object.hasOwn(KINDS, kind) ? KINDS[kind](period(params, MOST_DAYS)) : null;
}

// --- who may ask

const digest = async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

async function same(a, b) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  // Always look at every byte, so the time it takes tells nothing about the password.
  return x.reduce((difference, byte, i) => difference | (byte ^ y[i]), 0) === 0;
}

async function checkPassword(request, env) {
  const given = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "")?.[1] ?? "";
  if (!(await same(given, env.PASSWORD.trim()))) throw new Problem(401, "password", "The password is not right");
}

function checkSetup(env) {
  if (!env.GARMIN_KEY?.trim()) throw new Problem(500, "setup", "The secret GARMIN_KEY is missing");
  if ((env.PASSWORD ?? "").trim().length < SHORTEST_PASSWORD)
    throw new Problem(500, "setup", `The secret PASSWORD is missing or shorter than ${SHORTEST_PASSWORD} characters`);
}

const origins = (env) => (env.APP_ORIGIN ?? "").split(",").map((o) => o.trim()).filter(Boolean);

// --- Garmin

// Garmin gives a temporary token for the key. It stays in memory only, never on a disk.
let token = null;

export const forget = () => (token = null); // for the tests

async function ask(path, init) {
  let answer;
  try {
    // Never follow a redirect: the key must not go to another address.
    answer = await fetch(GARMIN + path, { ...init, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new Problem(502, "garmin", "Garmin could not be reached. Try again later");
  }
  if (answer.ok || answer.status === 401) return answer;
  // Never pass on Garmin's own text: it may hold personal data.
  await answer.body?.cancel();
  if (answer.status === 403) throw new Problem(502, "refused", "Garmin refused this. The key may have expired");
  if (answer.status === 404) throw new Problem(404, "nothing", "Garmin does not have this");
  if (answer.status === 429) throw new Problem(429, "slow", "Garmin asks to slow down. Try again later");
  throw new Problem(502, "garmin", `Garmin answered with ${answer.status}. Try again later`);
}

const badKey = () => new Problem(502, "key", "Garmin refused the key. It may have expired: make a new one");

async function newToken(key) {
  const answer = await ask(TOKEN, { method: "POST", headers: { Accept: "*/*", Authorization: `ApiKey ${key}` } });
  const value = (await answer.text()).trim();
  if (answer.status === 401) throw badKey();
  let ends;
  try {
    ends = JSON.parse(atob(value.split(".")[1].replaceAll("-", "+").replaceAll("_", "/"))).exp * 1000;
  } catch {
    /* handled below */
  }
  if (!Number.isFinite(ends)) throw new Problem(502, "garmin", "Garmin sent a token in an unknown form");
  token = { key, value, ends };
  return value;
}

async function fromGarmin(path, env) {
  const key = env.GARMIN_KEY.trim();
  const saved = token?.key === key && token.ends - Date.now() > RENEW_BEFORE_MS ? token.value : null;
  const get = (value) => ask(path, { headers: { Accept: "*/*", Authorization: `Bearer ${value}` } });
  let answer = await get(saved ?? (await newToken(key)));
  if (answer.status === 401 && saved) {
    await answer.body?.cancel();
    answer = await get(await newToken(key));
  }
  if (answer.status === 401) {
    await answer.body?.cancel();
    throw badKey();
  }
  return answer;
}

// --- answers

const PRIVATE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (status, value) =>
  new Response(JSON.stringify(value), { status, headers: { ...PRIVATE, "Content-Type": "application/json" } });

async function answer(request, env) {
  const url = new URL(request.url);
  if (request.method !== "GET") throw new Problem(405, "question", "This server can only read");
  checkSetup(env);
  await checkPassword(request, env);
  if (url.pathname === "/check") {
    await newToken(env.GARMIN_KEY.trim());
    return json(200, { ok: true });
  }
  const path = garminPath(url);
  if (!path) throw new Problem(404, "question", "This server does not know that question");
  const found = await fromGarmin(path, env);
  const type = path.startsWith("/download-service/") ? "application/zip" : "application/json";
  // The data goes straight through, without being kept.
  return new Response(found.body, { status: found.status, headers: { ...PRIVATE, "Content-Type": type } });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const known = origin !== null && origins(env).includes(origin);
    let result;
    if (origin !== null && !known) result = json(403, { error: "origin", message: "This web page may not use this server" });
    else if (request.method === "OPTIONS") result = new Response(null, { status: 204 });
    else {
      try {
        result = await answer(request, env);
      } catch (problem) {
        result =
          problem instanceof Problem
            ? json(problem.status, { error: problem.code, message: problem.message })
            : json(500, { error: "server", message: "Something went wrong in this server" });
      }
    }
    result.headers.set("Vary", "Origin");
    if (known) {
      result.headers.set("Access-Control-Allow-Origin", origin);
      result.headers.set("Access-Control-Allow-Headers", "Authorization");
      result.headers.set("Access-Control-Allow-Methods", "GET");
      result.headers.set("Access-Control-Max-Age", "86400");
    }
    return result;
  },
};
