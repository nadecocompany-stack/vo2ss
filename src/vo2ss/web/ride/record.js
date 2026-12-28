// What happened during a ride, once a second, and a TCX file of it that every training site can read.

const xml = (text) => String(text).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class Record {
  points = [];

  constructor({ name = "Ride", points = [] } = {}) {
    this.name = name;
    this.points = points;
  }

  add({ time, power, cadence, heart, speed, distance, height }) {
    this.points.push([time, Math.round(power), cadence === null ? null : Math.round(cadence), heart === null ? null : Math.round(heart), Math.round(speed * 100) / 100, Math.round(distance * 10) / 10, Math.round(height * 10) / 10]);
  }

  /** The numbers for afterwards. A pause does not count. */
  sum() {
    const { points } = this;
    const mean = (column) => {
      const values = points.map((p) => p[column]).filter((v) => v !== null);
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    let up = 0;
    for (let i = 1; i < points.length; i++) up += Math.max(0, points[i][6] - points[i - 1][6]);
    const power = mean(1) ?? 0;
    const seconds = points.length;
    let best = 0;
    for (let i = 0, sum = 0; i < seconds; i++) {
      sum += points[i][1] - (i >= 1200 ? points[i - 1200][1] : 0);
      if (i >= 1199) best = Math.max(best, sum / 1200);
    }
    return {
      seconds, power, cadence: mean(2), heart: mean(3), up, best20: best || null,
      metres: points.at(-1)?.[5] ?? 0,
      kj: (power * seconds) / 1000, // for a cyclist this is also about the food burnt, in kcal
    };
  }

  /** No places on the map: this ride was indoors, and should not count as having been somewhere. */
  tcx() {
    const { points } = this;
    const at = (ms) => new Date(ms).toISOString();
    const sum = this.sum();
    const rows = points.map(
      ([time, power, cadence, heart, speed, distance, height]) =>
        `<Trackpoint><Time>${at(time)}</Time><AltitudeMeters>${height}</AltitudeMeters><DistanceMeters>${distance}</DistanceMeters>` +
        (heart ? `<HeartRateBpm><Value>${heart}</Value></HeartRateBpm>` : "") +
        (cadence === null ? "" : `<Cadence>${Math.min(254, cadence)}</Cadence>`) +
        `<Extensions><TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2"><Speed>${speed}</Speed><Watts>${power}</Watts></TPX></Extensions></Trackpoint>`,
    );
    return (
      `<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking">` +
      `<Id>${at(points[0][0])}</Id><Lap StartTime="${at(points[0][0])}"><TotalTimeSeconds>${sum.seconds}</TotalTimeSeconds><DistanceMeters>${sum.metres}</DistanceMeters>` +
      `<Calories>${Math.round(sum.kj)}</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>\n${rows.join("\n")}\n</Track><Extensions><Climbed xmlns="urn:vo2ss">${Math.round(sum.up)}</Climbed></Extensions></Lap>` +
      `<Notes>${xml(`${this.name}, indoors with VO-2SS`)}</Notes></Activity></Activities></TrainingCenterDatabase>\n`
    );
  }
}
