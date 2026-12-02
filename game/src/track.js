// The circuit: a closed Catmull-Rom spline through the control points in
// config.js, sampled into a lookup table the physics, AI and renderer share.
// Every sample knows its position, tangent (the racing direction), normal,
// curvature and distance along the lap, so "where am I on track?" is one
// nearest-sample lookup.
import { TRACK } from './config.js';

/** Catmull-Rom interpolation of four points at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = TRACK.points;
  const count = pts.length;
  const per = TRACK.samples / count;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = pts[(i - 1 + count) % count];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % count];
    const p3 = pts[(i + 2) % count];
    const steps = Math.max(4, Math.round(per));
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample to equal arc length so "s" means metres along the lap.
  const samples = [];
  let total = 0;
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  const step = total / TRACK.samples;
  let j = 0;
  for (let i = 0; i < TRACK.samples; i += 1) {
    const target = i * step;
    while (j < cum.length - 2 && cum[j + 1] < target) j += 1;
    const a = raw[j % raw.length];
    const b = raw[(j + 1) % raw.length];
    const seg = Math.max(0.0001, cum[j + 1] - cum[j]);
    const f = Math.min(1, Math.max(0, (target - cum[j]) / seg));
    samples.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  // Tangents, normals and curvature per sample.
  const out = [];
  const n = samples.length;
  for (let i = 0; i < n; i += 1) {
    const prev = samples[(i - 1 + n) % n];
    const next = samples[(i + 1) % n];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    // Signed curvature (1/metre): turn angle over a 12-sample window divided
    // by its arc length. Positive bends left. Magnitude drives braking.
    const behind = samples[(i - 6 + n) % n];
    const ahead = samples[(i + 6) % n];
    const aBehind = Math.atan2(behind[1] - samples[(i - 7 + n) % n][1], behind[0] - samples[(i - 7 + n) % n][0]);
    const aAhead = Math.atan2(samples[(i + 7) % n][1] - ahead[1], samples[(i + 7) % n][0] - ahead[0]);
    let turn = aAhead - aBehind;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    const arc = 12 * (total / n);
    out.push({
      x: samples[i][0],
      y: samples[i][1],
      tx,
      ty,
      nx: -ty,
      ny: tx,
      s: (i / n) * total,
      curve: turn / arc,
    });
  }
  return { samples: out, length: total };
}

const built = buildSamples();

export const trackLength = built.length;
export const trackSamples = built.samples;

/** Wrap a distance into [0, trackLength). */
export function wrapS(s) {
  let v = s % trackLength;
  if (v < 0) v += trackLength;
  return v;
}

/** The sample at distance `s` along the lap (s wraps). */
export function sampleAt(s) {
  const idx = Math.floor((wrapS(s) / trackLength) * trackSamples.length) % trackSamples.length;
  return trackSamples[idx];
}

/**
 * Nearest sample to a point, searching around a hint index first (cars move
 * a little per step, so the hint is almost always right) and falling back to
 * a coarse full scan. Returns { index, sample, dist, signed } where `signed`
 * is the signed distance from the centreline (positive = left of travel).
 */
export function nearestSample(x, y, hint = 0) {
  const n = trackSamples.length;
  let best = -1;
  let bestD = Infinity;
  const probe = (i) => {
    const s = trackSamples[((i % n) + n) % n];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = ((i % n) + n) % n;
    }
  };
  for (let k = -40; k <= 40; k += 1) probe(hint + k);
  if (bestD > 120 * 120) {
    for (let i = 0; i < n; i += 8) probe(i);
    for (let k = -8; k <= 8; k += 1) probe(best + k);
  }
  const s = trackSamples[best];
  const dx = x - s.x;
  const dy = y - s.y;
  const signed = dx * s.nx + dy * s.ny;
  return { index: best, sample: s, dist: Math.sqrt(bestD), signed, absOff: Math.abs(signed) };
}

/** True when a point is on the asphalt (inside the track edges). */
export function isOnTrack(x, y, hint = 0) {
  return nearestSample(x, y, hint).absOff <= TRACK.halfWidth;
}

/**
 * The sharpest bend in the next `ahead` metres from s: the AI brakes for
 * this, and the racing line eases through it. Returns 0 on a straight.
 */
export function maxCurveAhead(s, ahead) {
  const n = trackSamples.length;
  const start = Math.floor((wrapS(s) / trackLength) * n);
  const steps = Math.max(1, Math.round((ahead / trackLength) * n));
  let worst = 0;
  for (let i = 0; i < steps; i += 1) {
    const c = Math.abs(trackSamples[(start + i) % n].curve);
    if (c > worst) worst = c;
  }
  return worst;
}

/** World position of the start/finish line (sample 0) and its direction. */
export function startLine() {
  return trackSamples[0];
}
