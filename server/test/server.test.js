import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import server, { forget, garminPath } from "../src/index.js";

const APP = "https://app.example";
const PASSWORD = "a-long-password-for-tests";
const env = { GARMIN_KEY: "made-up-key", PASSWORD, APP_ORIGIN: `${APP}, http://localhost:8080` };
const SLEEP = "/garmin/sleep?start=2026-12-01&end=2026-12-26";

let asked, garmin, tokens;

const jwt = (seconds, name = "t") => {
  const body = Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + seconds, name })).toString("base64url");
  return `head.${body}.sign`;
};

beforeEach(() => {
  forget();
  asked = [];
  tokens = 0;
  garmin = () => Response.json([{ day: 1 }]);
  globalThis.fetch = async (url, init) => {
    asked.push({ url, ...init, auth: init.headers.Authorization });
    if (url.endsWith("/personal-api-key/token")) return new Response(jwt(86_400, `t${++tokens}`));
    return garmin(url, init);
  };
});

const call = (path, { headers = {}, method = "GET", password = PASSWORD, settings = env } = {}) =>
  server.fetch(
    new Request(`https://server.example${path}`, {
      method,
      headers: { ...(password && { Authorization: `Bearer ${password}` }), ...headers },
    }),
    settings,
  );
const code = async (answer) => (await answer.json()).error;

test("passes data on with the token, never with the key", async () => {
  const answer = await call(SLEEP, { headers: { Origin: APP } });
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), [{ day: 1 }]);
  assert.equal(asked[0].auth, "ApiKey made-up-key");
  assert.equal(asked[0].method, "POST");
  assert.match(asked[1].auth, /^Bearer head\./);
  assert.ok(asked.every((a) => a.url.startsWith("https://personal.connectapi.garmin.com/") && a.redirect === "manual"));
  assert.equal(answer.headers.get("Access-Control-Allow-Origin"), APP);
  assert.equal(answer.headers.get("Cache-Control"), "no-store");
});

test("nothing without the right password", async () => {
  for (const password of [null, "wrong", PASSWORD + "x", PASSWORD.slice(1), PASSWORD.toUpperCase()])
    for (const path of [SLEEP, "/check", "/", "/garmin/file/1"]) {
      const answer = await call(path, { password });
      assert.equal(answer.status, 401);
      assert.equal(await code(answer), "password");
    }
  assert.equal((await call(SLEEP, { password: null, headers: { Authorization: PASSWORD } })).status, 401);
  assert.equal(asked.length, 0);
});

test("a line end after a secret does no harm", async () => {
  const settings = { ...env, PASSWORD: `${PASSWORD}\n`, GARMIN_KEY: "made-up-key\n" };
  assert.equal((await call(SLEEP, { settings })).status, 200);
  assert.equal(asked[0].auth, "ApiKey made-up-key");
  assert.equal((await call(SLEEP, { settings: { ...env, PASSWORD: " ".repeat(30) } })).status, 500);
});

test("does not work while it is not set up", async () => {
  for (const change of [{ PASSWORD: undefined }, { PASSWORD: "short" }, { GARMIN_KEY: undefined }, { GARMIN_KEY: " " }]) {
    const settings = { ...env, ...change };
    const answer = await call(SLEEP, { settings, password: settings.PASSWORD ?? "undefined" });
    assert.equal(answer.status, 500);
    assert.equal(await code(answer), "setup");
  }
  assert.equal(asked.length, 0);
});

test("other web pages get nothing", async () => {
  for (const Origin of ["https://evil.example", "null", `${APP}.evil.example`, "http://app.example"])
    for (const method of ["GET", "OPTIONS"]) {
      const answer = await call(SLEEP, { headers: { Origin }, method });
      assert.equal(answer.status, 403);
      assert.equal(answer.headers.get("Access-Control-Allow-Origin"), null);
    }
  assert.equal(asked.length, 0);
});

test("a browser may ask first, without a password", async () => {
  const answer = await call(SLEEP, { method: "OPTIONS", password: null, headers: { Origin: "http://localhost:8080" } });
  assert.equal(answer.status, 204);
  assert.equal(answer.headers.get("Access-Control-Allow-Headers"), "Authorization");
  assert.equal(asked.length, 0);
});

test("the app can read an error too", async () => {
  const answer = await call(SLEEP, { password: "wrong", headers: { Origin: APP } });
  assert.equal(answer.headers.get("Access-Control-Allow-Origin"), APP);
});

test("it can only read", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal((await call(SLEEP, { method })).status, 405);
  assert.equal(asked.length, 0);
});

const path = (question) => garminPath(new URL(question, "https://server.example"));

test("knows these questions", () => {
  const days = "start=2026-12-01&end=2026-12-26";
  const search = "/activitylist-service/activities/search/activities";
  assert.equal(path(`/garmin/activities?${days}`), `${search}?start=0&limit=50&startDate=2026-12-01&endDate=2026-12-26`);
  assert.equal(path("/garmin/activities?start=2020-01-01&end=2026-12-26&from=50"), `${search}?start=50&limit=50&startDate=2020-01-01&endDate=2026-12-26`);
  assert.equal(path("/garmin/file/123"), "/download-service/files/activity/123");
  assert.equal(path(`/garmin/hrv?${days}`), "/hrv-service/hrv/daily/2026-12-01/2026-12-26");
  assert.equal(path(`/garmin/weight?${days}`), "/weight-service/weight/range/2026-12-01/2026-12-26?includeAll=true");
  assert.equal(path("/garmin/heart_rate?day=2026-12-26"), "/wellness-service/wellness/dailyHeartRate?date=2026-12-26");
});

test("and no others", async () => {
  const strange = [
    "/garmin", "/garmin/", "/garmin/unknown?start=2026-12-01&end=2026-12-02", "/garmin/toString?start=2026-12-01&end=2026-12-02",
    "/garmin/__proto__?start=2026-12-01&end=2026-12-02", "/garmin/file", "/garmin/file/", "/garmin/file/0", "/garmin/file/1/2",
    "/garmin/file/..%2F..%2Fuserprofile-service", "/garmin/file/1%3Fa=b", "/garmin/sleep/1?start=2026-12-01&end=2026-12-02",
    "/userprofile-service/userprofile/settings", "//personal.connectapi.garmin.com/x", "/",
  ];
  for (const question of strange) {
    const answer = await call(question);
    assert.equal(answer.status, 404, question);
  }
  assert.equal(asked.length, 0);
});

test("refuses strange days and numbers", async () => {
  const wrong = [
    "sleep", "sleep?start=2026-12-01", "sleep?start=2026-02-30&end=2026-03-05", "sleep?start=2026-12-02&end=2026-12-01",
    "sleep?start=2026-11-01&end=2026-12-02", "sleep?start=../../x&end=2026-12-01", "hrv?start=2026-12-01%2F..&end=2026-12-02",
    "activities?start=2026-12-01&end=2026-12-02&limit=1000", "activities?start=2026-12-01&end=2026-12-02&from=-1",
    "heart_rate?day=today",
  ];
  for (const question of wrong) assert.equal((await call(`/garmin/${question}`)).status, 400, question);
  assert.equal(asked.length, 0);
});

test("uses one token for many questions, and a new one when it ends", async () => {
  await call(SLEEP);
  await call(SLEEP);
  assert.equal(tokens, 1);
  await call(SLEEP, { settings: { ...env, GARMIN_KEY: "another-key" } });
  assert.equal(tokens, 2);
  const real = Date.now;
  Date.now = () => real() + 23.5 * 3_600_000;
  try {
    await call(SLEEP, { settings: { ...env, GARMIN_KEY: "another-key" } });
  } finally {
    Date.now = real;
  }
  assert.equal(tokens, 3);
});

test("tries once more when Garmin ended the token early", async () => {
  await call(SLEEP);
  let times = 0;
  garmin = () => (++times === 1 ? new Response("", { status: 401 }) : Response.json([]));
  assert.equal((await call(SLEEP)).status, 200);
  assert.equal(tokens, 2);
  garmin = () => new Response("", { status: 401 });
  const answer = await call(SLEEP);
  assert.equal(await code(answer), "key");
  assert.equal(tokens, 3);
});

test("explains Garmin's errors and never repeats its text", async () => {
  const expected = { 302: [502, "garmin"], 403: [502, "refused"], 404: [404, "nothing"], 429: [429, "slow"], 500: [502, "garmin"] };
  for (const [status, [ours, name]] of Object.entries(expected)) {
    garmin = () => new Response("private text", { status, headers: { Location: "https://elsewhere.example" } });
    const answer = await call(SLEEP);
    const text = await answer.text();
    assert.equal(answer.status, ours);
    assert.equal(JSON.parse(text).error, name);
    assert.ok(!text.includes("private text"));
  }
  garmin = () => {
    throw new TypeError("made-up-key");
  };
  const text = await (await call(SLEEP)).text();
  assert.ok(text.includes("could not be reached") && !text.includes("made-up-key"));
});

test("check says if the key works, and always asks Garmin", async () => {
  assert.deepEqual(await (await call("/check")).json(), { ok: true });
  await call("/check");
  assert.equal(tokens, 2);
  globalThis.fetch = async () => new Response("", { status: 401 });
  assert.equal(await code(await call("/check")), "key");
  globalThis.fetch = async () => new Response("not a token");
  assert.equal(await code(await call("/check")), "garmin");
});

test("a file arrives byte for byte", async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(50_000));
  garmin = () => new Response(bytes);
  const answer = await call("/garmin/file/42");
  assert.equal(answer.headers.get("Content-Type"), "application/zip");
  assert.deepEqual(new Uint8Array(await answer.arrayBuffer()), bytes);
});
