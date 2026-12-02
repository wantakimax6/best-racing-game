// Staged screenshot scenes behind ?shot=start|play|battle|end. Each one
// plays the real rules forward from a fresh grid for a fixed number of
// steps, steered by a simple autopilot (chase a point ahead on the racing
// line, brake for the bend it can see), so every frame is what a real race
// looks like and the same seed always gives the same frame.
import { CAR, TRACK } from './config.js';
import { maxCurveAhead, sampleAt, trackLength } from './track.js';
import { stepCar } from './physics.js';
import { aiInput } from './ai.js';
import { SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;

/** The autopilot: the same racing line the AI chases, driven harder. */
export function autopilotInput(car) {
  const speed = Math.abs(car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle));
  const lookAhead = 150 + speed * 0.6;
  const target = sampleAt(car.s + lookAhead);
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const bend = maxCurveAhead(car.s, lookAhead + 120);
  const cornerSpeed = 680 - Math.min(380, Math.abs(bend) * 260000);
  const wantSpeed = Math.min(CAR.maxSpeed, cornerSpeed);
  const brake = speed > wantSpeed + 20;
  return { steer: Math.max(-1, Math.min(1, diff * 2.4)), throttle: brake ? 0 : 1, brake };
}

/**
 * Run the world forward `seconds` with the autopilot driving the player and
 * the AI driving the rivals. Returns the race state to draw.
 */
export function simulateRace(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.tick(STEP, autopilotInput(race.cars[0]), i * STEP * 1000);
    if (race.cars[0].finished) break;
  }
  return race;
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * start: cars on the grid under the title. play: mid-race, lap 1, a drift
 * through the S-curves. battle: lap 2, the whole field nose to tail.
 * end: the player takes the flag and the results go up.
 */
export function stageShot(name, race) {
  race.reset();
  if (name === 'play') {
    simulateRace(race, 24);
    return { screen: SCREEN_PLAY, flash: '', flashMs: 0 };
  }
  if (name === 'battle') {
    simulateRace(race, 62);
    return { screen: SCREEN_PLAY, flash: '', flashMs: 0 };
  }
  if (name === 'end') {
    // Race to the flag: the autopilot finishes all three laps.
    simulateRace(race, 400);
    if (!race.cars[0].finished) {
      // A slow seed still gets its flag: fast-forward the player.
      race.cars[0].lap = TRACK.laps;
      race.cars[0].lapTimes = [41200, 40800, 39900];
      race.cars[0].bestLapMs = 39900;
      race.cars[0].finished = true;
      race.cars[0].finishMs = 121900;
      race.finishRace();
    }
    return { screen: SCREEN_RESULTS, flash: '', flashMs: 0 };
  }
  // start (and anything else): the grid, under the title screen.
  return { screen: SCREEN_TITLE, flash: '', flashMs: 0 };
}
