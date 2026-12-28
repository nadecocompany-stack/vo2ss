// A trainer that does not exist, to try the app or test it. It speaks the same bytes as a real one,
// so everything after the Bluetooth radio is the same code.

import * as ftms from "./ftms.js";

class Part extends EventTarget {
  constructor(on = {}) {
    super();
    Object.assign(this, on);
  }
  async startNotifications() {
    this.open = true;
    return this;
  }
  async readValue() {
    return this.value;
  }
  tell(bytes) {
    if (!this.open) return;
    this.value = new DataView(bytes.buffer);
    this.dispatchEvent(new Event("characteristicvaluechanged"));
  }
}

export class PretendTrainer extends EventTarget {
  name = "Pretend trainer";
  legs = 180; // the power the person wants to give
  cadence = 88;
  power = 0;
  log = []; // every command, for the tests
  control = "";
  gradeWas = 0;

  constructor({ short = false, perSecond = 4 } = {}) {
    super();
    const features = new DataView(new ArrayBuffer(8));
    features.setUint32(4, (1 << 3) | (1 << 13), true);
    this.short = short;
    this.perSecond = perSecond;
    this.data = new Part();
    this.commands = new Part({ writeValueWithResponse: (bytes) => this.obey(bytes) });
    const parts = { [ftms.BIKE_DATA]: this.data, [ftms.CONTROL]: this.commands, [ftms.STATUS]: new Part(), [ftms.FEATURES]: new Part({ value: features }) };
    const service = { getCharacteristic: async (name) => parts[name] ?? Promise.reject(new Error("Not here")) };
    this.gatt = {
      connect: async () => {
        if (this.away) throw new Error("Out of reach");
        clearInterval(this.timer);
        this.timer = setInterval(() => this.turn(), 1000 / this.perSecond);
        return { getPrimaryService: async (name) => (name === ftms.FITNESS ? service : Promise.reject(new Error("Not here"))) };
      },
      disconnect: () => clearInterval(this.timer),
    };
  }

  /** As if the plug was pulled out. */
  vanish() {
    this.away = true;
    this.control = "";
    clearInterval(this.timer);
    this.dispatchEvent(new Event("gattserverdisconnected"));
  }

  async obey(bytes) {
    const view = new DataView(bytes.buffer);
    const command = bytes[0];
    this.log.push([...bytes]);
    let result = 1;
    if (command === 0x00) this.control = "app";
    else if (this.control !== "app") result = ftms.NO_CONTROL;
    else if (command === 0x05) this.target = view.getInt16(1, true);
    else if (command === 0x11) {
      this.target = null;
      this.grade = view.getInt16(3, true) / 10000;
    }
    setTimeout(() => this.commands.tell(new Uint8Array([0x80, command, result])), 40);
  }

  turn() {
    const step = 1 / this.perSecond;
    const wanted = this.target ?? this.legs;
    this.power += (wanted - this.power) * (1 - Math.exp(-step / 0.8));
    const power = this.power < 3 ? 0 : Math.max(0, this.power * (1 + (Math.random() - 0.5) * 0.06));
    const cadence = wanted ? this.cadence + (Math.random() - 0.5) * 3 : 0;
    const view = new DataView(new ArrayBuffer(this.short ? 9 : 10));
    view.setUint16(0, (1 << 2) | (1 << 5) | (1 << 6), true);
    view.setUint16(2, 3000, true);
    view.setUint16(4, Math.round(cadence * 2), true);
    view.setInt16(this.short ? 7 : 8, Math.round(power), true);
    this.data.tell(new Uint8Array(view.buffer));
  }
}

/** In the place of navigator.bluetooth. */
export const pretend = (device) => ({ requestDevice: async () => device });
