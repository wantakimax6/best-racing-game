// Car physics and race progress: one step function drives the player and
// every rival the same way, so the race is fair and the AI cannot cheat.
// The model is arcade, not simulation: a velocity vector with strong lateral
// grip on asphalt, a drift state when the wheel is hard over at speed, walls
// that scrape instead of stopping the car dead, and boost pads.
import { CAR, TRACK } from './config.js';
import { nearestSample, sampleAt, trackLength, wrapS } from './track.js';

/** A fresh car on the grid: `slot` 0 is the front row, 3 the back. */
export function createCar(def, slot, isPlayer) {
  const start = sampleAt(-90 - slot * 55);
  const side = slot % 2 === 0 ? -26 : 26;
  const angle = Math.atan2(start.ty, start.tx);
  return {
    def,
    isPlayer,
    slot,
    x: start.x + start.nx * side,
    y: start.y + start.ny * side,
    angle,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: false,
    drifting: false,
    slipAngle: 0,
    offTrack: false,
    boost: 0,
    boostCooldown: 0,
    hint: 0,
    absOff: 0,
    s: wrapS(-90 - slot * 55),
    lap: 1,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    lapTimes: [],
    checkpoints: 0,
    finished: false,
    finishMs: 0,
    totalDistance: 0,
    scrape: 0,
    spin: 0,
  };
}

/** Put a finished car back on the grid for a new race. */
export function resetCar(car) {
  const fresh = createCar(car.def, car.slot, car.isPlayer);
  Object.assign(car, fresh);
}

/**
 * Advance one car by `dt` seconds. `input` is { steer (-1..1), throttle
 * (0..1), brake (bool) }. Returns events the game reacts to: wall scrape,
 * boost pickup, checkpoint and lap. `events` is filled, not returned.
 */
export function stepCar(car, input, dt, events, nowMs) {
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  const rightX = -fwdY;
  const rightY = fwdX;

  // --- steering: the wheel only bites while the car is moving, and less so
  // at very high speed, so the car stays controllable on the straight.
  const forwardSpeed = car.vx * fwdX + car.vy * fwdY;
  const speedAbs = Math.abs(forwardSpeed);
  const steerAuthority = Math.min(1, speedAbs / 90) * (1 - Math.min(0.45, speedAbs / 2200));
  const targetSteer = input.steer * steerAuthority;
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 10);
  const turnRate = CAR.steerRate * car.steer * Math.sign(forwardSpeed || 1) * Math.min(1, speedAbs / 120 + 0.25);
  car.angle += turnRate * dt;

  // --- engine and brakes along the new heading.
  const nFwdX = Math.cos(car.angle);
  const nFwdY = Math.sin(car.angle);
  const maxSpeed = car.boost > 0 ? CAR.boostMaxSpeed : CAR.maxSpeed;
  const accel = car.boost > 0 ? CAR.boostAccel : CAR.engineAccel;
  let fSpeed = car.vx * nFwdX + car.vy * nFwdY;
  if (input.throttle > 0 && fSpeed < maxSpeed) {
    fSpeed += accel * input.throttle * dt * (1 - Math.max(0, fSpeed) / (maxSpeed * 1.15));
  }
  if (input.brake) {
    if (fSpeed > 30) fSpeed -= CAR.brakeAccel * dt;
    else fSpeed -= CAR.reverseAccel * dt;
  }
  if (fSpeed > maxSpeed) fSpeed -= (fSpeed - maxSpeed) * Math.min(1, dt * 1.2);
  if (fSpeed < -CAR.maxReverse) fSpeed = -CAR.maxReverse;
  // Rolling drag.
  fSpeed -= fSpeed * CAR.drag * dt * 0.35;

  // --- lateral grip: asphalt holds, grass slides, a hard steer at speed
  // breaks the rear loose into a drift (kept, because drifts are fun).
  let latSpeed = car.vx * -nFwdY + car.vy * nFwdX;
  const onTrack = car.absOff <= TRACK.halfWidth;
  car.offTrack = !onTrack;
  const wantDrift = Math.abs(car.steer) > 0.72 && speedAbs > 300 && onTrack;
  car.drifting = wantDrift;
  let grip = onTrack ? (wantDrift ? CAR.gripDrift : CAR.gripOnTrack) : CAR.gripOffTrack;
  latSpeed *= Math.max(0, 1 - grip * dt);
  if (car.offTrack && fSpeed > CAR.offTrackMaxSpeed) {
    fSpeed -= (fSpeed - CAR.offTrackMaxSpeed) * Math.min(1, dt * 1.6);
  }
  car.vx = nFwdX * fSpeed + -nFwdY * latSpeed;
  car.vy = nFwdY * fSpeed + nFwdX * latSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.slipAngle = Math.atan2(latSpeed, Math.abs(fSpeed) + 1);

  // --- walls: the track edge pushes the car back and scrubs speed, with a
  // scrape event for sparks and sound. Never a dead stop.
  const near = nearestSample(car.x, car.y, car.hint);
  car.hint = near.index;
  car.absOff = near.absOff;
  const edge = TRACK.halfWidth + 6;
  if (near.absOff > edge) {
    const over = near.absOff - edge;
    const sign = near.signed >= 0 ? 1 : -1;
    car.x -= near.sample.nx * sign * over;
    car.y -= near.sample.ny * sign * over;
    const outward = car.vx * near.sample.nx * sign + car.vy * near.sample.ny * sign;
    if (outward > 0) {
      car.vx -= near.sample.nx * sign * outward * 1.4;
      car.vy -= near.sample.ny * sign * outward * 1.4;
      car.speed = Math.hypot(car.vx, car.vy);
    }
    if (car.speed > 140) {
      car.scrape = 1;
      events.push({ type: 'scrape', x: car.x, y: car.y, car });
    }
  }
  car.scrape = Math.max(0, car.scrape - dt * 3);

  // --- boost pads: chevrons on the racing line, one pickup per pass.
  car.boostCooldown = Math.max(0, car.boostCooldown - dt);
  car.boost = Math.max(0, car.boost - dt);
  if (car.boostCooldown <= 0) {
    for (const pad of TRACK.boostPads) {
      const padS = pad * trackLength;
      const ds = Math.abs(wrapS(car.s - padS));
      const along = Math.min(ds, trackLength - ds);
      if (along < 55 && Math.abs(near.signed) < TRACK.halfWidth * 0.75) {
        car.boost = CAR.boostSeconds;
        car.boostCooldown = 4;
        events.push({ type: 'boost', x: car.x, y: car.y, car });
        break;
      }
    }
  }

  // --- race progress: distance along the lap, checkpoints, laps, finish.
  const prevS = car.s;
  car.s = wrapS(near.sample.s);
  let ds = car.s - prevS;
  if (ds < -trackLength / 2) ds += trackLength;
  if (ds > trackLength / 2) ds -= trackLength;
  // Only count forward progress (reversing over the line does not count).
  if (ds > 0 && ds < 200) car.totalDistance += ds;
  for (const cp of TRACK.checkpoints) {
    if (prevS < cp * trackLength && car.s >= cp * trackLength) car.checkpoints += 1;
  }
  if (prevS > trackLength * 0.85 && car.s < trackLength * 0.15 && car.checkpoints >= TRACK.checkpoints.length) {
    const lapMs = nowMs - car.lapStart;
    car.lapTimes.push(lapMs);
    if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    car.lastLapMs = lapMs;
    car.lap += 1;
    car.lapStart = nowMs;
    car.checkpoints = 0;
    events.push({ type: 'lap', car, lap: car.lap, lapMs });
    if (car.lap > TRACK.laps && !car.finished) {
      car.finished = true;
      car.finishMs = nowMs;
      events.push({ type: 'finish', car });
    }
  }
}

/** Race position of a car: 1 is first. Ranked by laps, then distance. */
export function racePosition(cars, car) {
  const score = (c) => (c.finished ? 1e9 - c.finishMs : (c.lap - 1) * trackLength + c.s);
  let pos = 1;
  for (const other of cars) {
    if (other !== car && score(other) > score(car)) pos += 1;
  }
  return pos;
}

/** Speed in km/h for the HUD (1 world unit/s reads as 0.372 km/h, so the 560 u/s top speed shows 208 km/h). */
export function kmh(car) {
  return Math.round(car.speed * 0.372);
}
