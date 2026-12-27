// The way to the program on this computer. The pages get everything from here.

const KEY = "vo2ss-key";

/** The program is not there, or does not know this page. */
export class Away extends Error {}

/** The shortcut opens the page with a key behind the #. It goes out of the address at once. */
function key() {
  const [, given] = /^#key=([\w-]+)$/.exec(location.hash) ?? [];
  if (given) {
    localStorage.setItem(KEY, given);
    history.replaceState(null, "", "#home");
  }
  return localStorage.getItem(KEY) ?? "";
}

async function post(path, body) {
  let answer;
  try {
    answer = await fetch(`api/${path}`, { method: "POST", body, headers: { Authorization: `Bearer ${key()}` } });
  } catch {
    throw new Away("VO-2SS is not running");
  }
  if (answer.status === 401) throw new Away("This page does not have the key");
  return answer;
}

const ending = (name) => /(\.(fit|gpx|tcx)(\.gz)?|\.zip)$/i.exec(name)?.[0].toLowerCase() ?? "";

/** One question. A problem for the person comes back as { error }. */
export async function ask(name, args = {}) {
  if (name === "backup") return { bytes: await (await post(name, "{}")).arrayBuffer() };
  const answer = await (args.file ? post(`${name}?end=${ending(args.file.name)}`, args.file) : post(name, JSON.stringify(args))).then((a) => a.json());
  if (answer.failed) throw new Error(answer.failed);
  return answer;
}

key();
