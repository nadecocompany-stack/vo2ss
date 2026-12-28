// The connection with a trainer and a heart rate strap, over Bluetooth.
// Van Rysel, Wahoo and most others follow the same standard, so there is nothing here for one brand.

import * as ftms from "./ftms.js";

const OLD_MS = 3000; // after this a value no longer says anything about now
const PAUSE_MS = 200; // never talk faster than this: a trainer drops what it cannot keep up with
const ANSWER_MS = 1500;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export const canConnect = () => Boolean(globalThis.navigator?.bluetooth);

/** What every connected thing shares: names, news, and coming back after the signal is lost. */
class Device extends EventTarget {
  state = "off"; // off, connecting, on, lost
  values = {};

  constructor(bluetooth) {
    super();
    this.bluetooth = bluetooth;
  }

  get name() {
    return this.device?.name || "Unknown device";
  }

  now(name) {
    const found = this.values[name];
    return found && performance.now() - found.at < OLD_MS ? found.value : null;
  }

  keep(name, value) {
    if (value !== undefined && value !== null && Number.isFinite(value)) this.values[name] = { value, at: performance.now() };
  }

  become(state) {
    this.state = state;
    this.dispatchEvent(new Event("change"));
  }

  /** The browser shows its own list of devices. Nothing connects without the person choosing it. */
  async choose(options) {
    const device = await this.bluetooth.requestDevice(options);
    if (this.device && this.device !== device) this.close();
    this.device = device;
    this.closed = false;
    this.lost ??= () => this.comeBack();
    device.addEventListener("gattserverdisconnected", this.lost);
    this.become("connecting");
    try {
      await this.open();
    } catch (problem) {
      this.close();
      throw problem;
    }
    this.become("on");
  }

  async open() {
    const server = await this.device.gatt.connect();
    await this.setUp(server);
  }

  async comeBack() {
    if (this.closed || this.state === "connecting" || this.state === "lost") return;
    this.become("lost");
    for (let pause = 500; !this.closed; pause = Math.min(pause * 1.6, 8000)) {
      try {
        await this.open();
        if (!this.closed) this.become("on");
        return;
      } catch {
        await wait(pause);
      }
    }
  }

  close() {
    this.closed = true;
    this.device?.removeEventListener("gattserverdisconnected", this.lost);
    try {
      this.device?.gatt.disconnect();
    } catch {
      /* it was gone already */
    }
    this.values = {};
    this.become("off");
  }

  async listen(service, name, read) {
    const found = await service.getCharacteristic(name);
    if (found !== this.heard?.get(name)) {
      (this.heard ??= new Map()).set(name, found);
      found.addEventListener("characteristicvaluechanged", ({ target }) => {
        try {
          read(target.value);
        } catch (problem) {
          console.warn("A message from the trainer could not be read:", problem.message);
        }
      });
    }
    await found.startNotifications();
    return found;
  }
}

export class Trainer extends Device {
  can = { erg: false, hills: false };
  delay = null; // how long a command takes to be accepted, in ms
  rate = null; // how many times a second new power comes in

  connect() {
    return this.choose({ filters: [{ services: [ftms.FITNESS] }, { services: [ftms.POWER] }], optionalServices: [ftms.FITNESS, ftms.POWER] });
  }

  async setUp(server) {
    // One by one: a browser refuses two Bluetooth questions at the same time.
    const machine = await server.getPrimaryService(ftms.FITNESS).catch(() => null);
    const meter = await server.getPrimaryService(ftms.POWER).catch(() => null);
    if (!machine && !meter) throw new Error("This is not a trainer that apps can use");
    this.control = null;
    this.sent = "";
    this.crank = null;
    if (machine) {
      await this.listen(machine, ftms.BIKE_DATA, (view) => this.hear(ftms.readBike(view), "machine"));
      this.can = await machine
        .getCharacteristic(ftms.FEATURES)
        .then((found) => found.readValue())
        .then(ftms.readFeatures)
        .catch(() => ({ erg: true, hills: true })); // some do not tell, so just try
      const control = await this.listen(machine, ftms.CONTROL, (view) => this.answered(ftms.readAnswer(view))).catch(() => null);
      await this.listen(machine, ftms.STATUS, (view) => {
        if (view.getUint8(0) === ftms.CONTROL_LOST) this.sent = this.owner = "";
      }).catch(() => null); // optional in the standard
      this.control = control;
      this.owner = "";
    }
    if (meter) await this.listen(meter, ftms.POWER_DATA, (view) => this.hearMeter(ftms.readPower(view))).catch(() => null);
    this.talk();
  }

  hear(found, from) {
    const now = performance.now();
    if (found.power !== undefined) {
      if (from === "machine") this.machineAt = now;
      // The same power comes in twice from many trainers. One source at a time keeps it steady.
      else if (now - (this.machineAt ?? -Infinity) < OLD_MS) delete found.power;
    }
    if (found.power !== undefined) {
      if (this.powerAt) {
        const rate = 1000 / Math.max(1, now - this.powerAt);
        this.rate = this.rate ? this.rate * 0.9 + rate * 0.1 : rate;
      }
      this.powerAt = now;
    }
    for (const name of ["power", "cadence", "speed", "heart"]) this.keep(name, found[name]);
    if (found.cadence !== undefined && from === "machine") this.machineCadence = now;
  }

  hearMeter({ power, crank }) {
    this.hear({ power }, "meter");
    if (!crank || performance.now() - (this.machineCadence ?? -Infinity) < OLD_MS) return;
    const now = performance.now();
    if (this.crank) {
      const cadence = ftms.cadenceBetween(this.crank, crank);
      if (cadence !== null) {
        if (cadence < 220) this.keep("cadence", cadence);
        this.crankAt = now;
      } else if (now - this.crankAt > 2000) this.keep("cadence", 0); // the crank stands still
    } else this.crankAt = now;
    this.crank = crank;
  }

  // Only the newest wish counts. Old ones are never sent, so nothing can pile up.
  hold(watts) {
    this.ask(ftms.setPower(watts));
  }
  road(road) {
    this.ask(ftms.setRoad(road));
  }
  ask(bytes) {
    this.wish = bytes;
    this.talk();
  }

  async talk() {
    if (this.talking) return;
    this.talking = true;
    let wrong = 0;
    try {
      while (this.control && this.wish && this.wish.join() !== this.sent && !this.closed) {
        const [wish, control] = [this.wish, this.control];
        try {
          if (this.owner !== "us") {
            await this.command(control, ftms.takeControl());
            await this.command(control, ftms.start()); // some trainers only listen after this
            this.owner = "us";
          }
          const result = await this.command(control, wish);
          if (result === ftms.NO_CONTROL && wrong++ < 3) this.owner = "";
          else {
            this.sent = wish.join();
            wrong = 0;
          }
        } catch {
          if (this.state !== "on" || wrong++ > 5) break; // coming back sends the last wish again
        }
        await wait(PAUSE_MS);
      }
    } finally {
      this.talking = false;
    }
  }

  async command(control, bytes) {
    const from = performance.now();
    const answer = new Promise((done) => {
      this.waiting = { command: bytes[0], done };
      setTimeout(done, ANSWER_MS, null);
    });
    await control.writeValueWithResponse(bytes);
    const result = await answer;
    if (result !== null) {
      const took = performance.now() - from;
      this.delay = this.delay === null ? took : this.delay * 0.8 + took * 0.2;
    }
    return result;
  }

  answered(answer) {
    if (answer && answer.command === this.waiting?.command) this.waiting.done(answer.result);
  }
}

export class HeartRate extends Device {
  connect() {
    return this.choose({ filters: [{ services: [ftms.HEART] }] });
  }
  async setUp(server) {
    await this.listen(await server.getPrimaryService(ftms.HEART), ftms.HEART_DATA, (view) => this.keep("heart", ftms.readHeart(view)));
  }
}
