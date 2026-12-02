// The rival drivers: each one chases a point ahead on the racing line,
// brakes for the bend it can see coming, and runs its own line through the
// corner. A little rubber-banding keeps the field close for a whole race:
// a rival far behind the player finds a touch more pace, one far ahead
// eases off, so the fight never spreads out into a procession.
import { CAR, TRACK } from './config.js';
import { maxCurveAhead, sampleAt, trackLength, wrapS } from './track.js';

/** A fresh AI brain for one rival. */
export function createAi(def) {
  return { def, wobble: Math.random() * Math.PI * 2, wobbleSpeed: 0.4 + Math.random() * 0.5 };
}

/**
 * Drive `car` for one step. Returns the input { steer, throttle, brake }
 * physics.stepCar wants. `player` is the human car, for rubber-banding.
 */
export function aiInput(ai, car, player, dt) {
  const speed = Math.abs(car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle));
  // Look ahead further the faster the car goes.
  const lookAhead = 130 + speed * 0.55;
  const target = sampleAt(car.s + lookAhead);
  // Each rival holds its own line: offset from the centreline, eased toward
  // the inside of the coming bend so the cars fan out through corners.
  const bend = maxCurveAhead(car.s, lookAhead + 120);
  // Cut toward the inside of the coming bend (left bend = +normal side).
  const inside = bend !== 0 ? Math.sign(bend) * 18 : 0;
  const wob = Math.sin(ai.wobble) * 8;
  ai.wobble += ai.wobbleSpeed * dt;
  const tx = target.x + target.nx * (ai.def.offset + inside + wob);
  const ty = target.y + target.ny * (ai.def.offset + inside + wob);

  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Brake for the bend ahead: the sharper the bend, the slower the corner.
  // A bend of 0.0016 /m wants about 380 u/s; a straight wants full pace.
  const cornerSpeed = 680 - Math.min(380, Math.abs(bend) * 260000);
  let pace = CAR.maxSpeed * ai.def.pace;
  // Rubber-band: within 500 m either way the pace shifts up to 6%.
  if (player && !player.finished) {
    const gap = player.totalDistance - car.totalDistance;
    pace *= 1 + Math.max(-0.05, Math.min(0.07, gap / 9000));
  }
  if (car.boost > 0) pace = CAR.boostMaxSpeed;
  const wantSpeed = Math.min(pace, cornerSpeed);
  const brake = speed > wantSpeed + 25;
  return {
    steer,
    throttle: brake ? 0 : 1,
    brake,
  };
}

/** Where the grid puts a rival: slot order behind the player. */
export function gridSlot(index) {
  return index + 1;
}

export { TRACK, trackLength, wrapS };
