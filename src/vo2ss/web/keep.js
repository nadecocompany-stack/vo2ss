// What the browser keeps for riding: your choices, your own roads and a ride that is not saved
// yet. Everything else is with the program. Nothing here goes online.

const NAME = "vo2ss";

const open = () =>
  new Promise((done, fail) => {
    const ask = indexedDB.open(NAME, 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore("keep");
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  });

async function run(mode, work) {
  const db = await open();
  try {
    return await new Promise((done, fail) => {
      const change = db.transaction("keep", mode);
      const ask = work(change.objectStore("keep"));
      change.oncomplete = () => done(ask.result);
      change.onerror = change.onabort = () => fail(change.error);
    });
  } finally {
    db.close();
  }
}

export const get = (name) => run("readonly", (keep) => keep.get(name));
export const put = (name, value) => run("readwrite", (keep) => keep.put(value, name));
export const remove = (name) => run("readwrite", (keep) => keep.delete(name));
export const clear = () => run("readwrite", (keep) => keep.clear());
