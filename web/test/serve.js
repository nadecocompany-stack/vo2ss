// For the test: the built app, and the real small server with a made-up Garmin behind it.

import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };

export function serveApp(folder, port) {
  const asked = [];
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(request.url.split("?")[0]));
    asked.push(path);
    try {
      const file = path === "/" ? "/index.html" : path;
      const data = readFileSync(join(folder, file));
      response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(data);
    } catch {
      response.writeHead(404).end();
    }
  });
  return new Promise((done) => server.listen(port, "127.0.0.1", () => done({ server, asked })));
}

/** Garmin as the small server sees it. */
function madeUpGarmin(folder) {
  const { activities, health } = JSON.parse(readFileSync(join(folder, "garmin.json"), "utf8"));
  const token = `x.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 86400 }))}.x`;
  const json = (value) => new Response(JSON.stringify(value));
  return async (address) => {
    const url = new URL(address);
    const path = url.pathname;
    const [first, last] = [url.searchParams.get("startDate") ?? path.split("/").at(-2), url.searchParams.get("endDate") ?? path.split("/").at(-1)];
    const days = Object.entries(health).filter(([day]) => day >= first && day <= last);
    if (path.endsWith("/token")) return new Response(token);
    if (path.includes("/activitylist-service/")) {
      const from = Number(url.searchParams.get("start"));
      return json(activities.filter((a) => a.day >= first && a.day <= last).slice(from, from + Number(url.searchParams.get("limit"))));
    }
    if (path.includes("/files/activity/")) return new Response(readFileSync(join(folder, `garmin-${path.split("/").at(-1)}.zip`)));
    if (path.includes("/hrv/")) return json({ hrvSummaries: days.map(([day, d]) => ({ calendarDate: day, lastNightAvg: d.hrv })) });
    if (path.includes("dailySleepSummaries")) return json(days.map(([day, d]) => ({ calendarDate: day, sleepTimeSeconds: d.sleep, sleepScores: { overall: { value: d.score } }, deepSleepSeconds: 5000 + (d.sleep % 900), remSleepSeconds: 6000, averageRespirationValue: 14, sleepStartTimestampLocal: Date.parse(day) + d.bed * 60_000 })));
    if (path.includes("dailysummaries")) return json({ data: days.map(([day, d]) => ({ calendarDate: day, heartRate: { restingValue: d.resting, maxValue: d.highest }, movement: { steps: { value: d.steps, goal: 8000 }, floorsAscended: { value: d.steps % 13 } }, calories: { burnedActive: d.steps / 20 }, intensityMinutes: { moderate: d.steps % 20, vigorous: d.steps % 30 }, stress: { avgLevel: 20 + (d.steps % 17) }, bodyBattery: { maxValue: 70 + (d.steps % 25) } })) });
    if (path.includes("/weight/")) return json({ dailyWeightSummaries: days.map(([day, d]) => ({ summaryDate: day, latestWeight: { weight: d.grams } })) });
    if (path.includes("dailyHeartRate")) return json({ heartRateValues: Array.from({ length: 720 }, (_, n) => [n, health[url.searchParams.get("date")]?.average ?? null]) });
    if (path.includes("/maxmet/")) return json(days.filter(([, d]) => d.vo2max).map(([day, d]) => ({ generic: { calendarDate: day, vo2MaxPreciseValue: d.vo2max } })));
    if (path.includes("bodyBattery")) return json([]);
    return new Response("", { status: 404 });
  };
}

/** "slow" is how long every answer takes, in milliseconds. */
export async function serveGarmin(folder, port, origin, password, slow = 0) {
  const { default: worker } = await import("../../server/src/index.js");
  globalThis.fetch = madeUpGarmin(folder);
  const env = { GARMIN_KEY: "made-up-key", PASSWORD: password, APP_ORIGIN: origin };
  const server = createServer(async (request, response) => {
    const answer = await worker.fetch(new Request(`http://localhost:${port}${request.url}`, { method: request.method, headers: request.headers }), env);
    if (slow) await new Promise((done) => setTimeout(done, slow));
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  });
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  return server;
}
