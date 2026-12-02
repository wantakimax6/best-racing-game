// The race itself: the cars, the clock, the positions and the finish. No
// DOM in here — main.js owns the screen and the input, shots.js drives this
// with an autopilot, and a Node test can run a whole race headless.
import { CAR, RACE, TRACK } from './config.js';
import { createCar, racePosition, resetCar, stepCar } from './physics.js';
import { aiInput, createAi } from './ai.js';
import { trackLength } from './track.js';

export function createRace(random, particles, audio) {
  const cars = [];
  const ais = [];
  let raceMs = 0;
  let finished = false;
  let standingsCache = null;

  function buildCars() {
    cars.length = 0;
    ais.length = 0;
    cars.push(createCar(RACE.player, 0, true));
    RACE.rivals.forEach((def, i) => {
      cars.push(createCar(def, i + 1, false));
      ais.push(createAi(def));
    });
  }
  buildCars();

  function reset() {
    for (const car of cars) resetCar(car);
    raceMs = 0;
    finished = false;
    standingsCache = null;
    particles.marks.length = 0;
    particles.puffs.length = 0;
  }

  function standings() {
    if (standingsCache) return standingsCache;
    const score = (c) => (c.finished ? 1e9 - c.finishMs : (c.lap - 1) * trackLength + c.s);
    const order = [...cars].sort((a, b) => score(b) - score(a));
    const winner = order[0];
    standingsCache = order.map((car, i) => {
      // Gap in seconds from the winner's distance, at a typical 420 u/s.
      const gapSec = Math.max(0, (winner.totalDistance - car.totalDistance) / 420);
      return {
        pos: i + 1,
        number: car.def.number,
        name: car.def.name,
        color: car.def.color,
        isPlayer: car.isPlayer,
        bestLapMs: car.bestLapMs,
        timeMs: car.finished ? car.finishMs : raceMs,
        finished: car.finished,
        gap: car.finished ? '' : `+${gapSec.toFixed(1)}s`,
      };
    });
    return standingsCache;
  }

  function finishRace() {
    finished = true;
    standingsCache = null;
    standings();
  }

  /**
   * Advance the race by `dt` seconds. `playerInput` is { steer, throttle,
   * brake }. Returns the events of this step (lap, finish, boost, scrape).
   */
  function tick(dt, playerInput) {
    raceMs += dt * 1000;
    const events = [];
    const nowMs = raceMs;
    // The player first, then each rival on its own brain.
    stepCar(cars[0], playerInput, dt, events, nowMs);
    for (let i = 1; i < cars.length; i += 1) {
      const input = aiInput(ais[i - 1], cars[i], cars[0], dt);
      stepCar(cars[i], input, dt, events, nowMs);
    }
    // Skid marks, dust, sparks and boost flames follow the cars.
    for (const car of cars) {
      const rearX = car.x - Math.cos(car.angle) * 16;
      const rearY = car.y - Math.sin(car.angle) * 16;
      if (car.drifting && car.speed > 200) {
        particles.addSkid(rearX, rearY, car.angle, 0.8);
        if (random() < 0.5) particles.dust(rearX, rearY);
      } else if (car.offTrack && car.speed > 150) {
        particles.dust(rearX, rearY);
      }
      if (car.boost > 0) particles.flame(car.x, car.y, car.angle);
    }
    for (const e of events) {
      if (e.type === 'scrape') {
        particles.sparks(e.x, e.y, 0, 0);
        if (e.car.isPlayer) audio.scrape();
      } else if (e.type === 'boost') {
        if (e.car.isPlayer) audio.boostWhoosh();
      } else if (e.type === 'lap') {
        if (e.car.isPlayer) audio.lapChime();
      } else if (e.type === 'finish') {
        if (e.car.isPlayer) {
          audio.fanfare();
          particles.confetti(e.car.x, e.car.y);
        }
      }
    }
    particles.update(dt);
    const player = cars[0];
    const position = racePosition(cars, player);
    return {
      events,
      position,
      playerFinished: player.finished,
      raceMs,
      finished,
    };
  }

  return {
    cars,
    reset,
    tick,
    standings,
    finishRace,
    get raceMs() {
      return raceMs;
    },
    get finished() {
      return finished;
    },
    get position() {
      return racePosition(cars, cars[0]);
    },
  };
}

export { CAR, TRACK };
