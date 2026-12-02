// Everything the eye sees: the sunset coast, the circuit, the cars, the
// particles and every screen. The world is drawn once into an offscreen
// canvas (grass, sea, palms, grandstands); each frame paints the track, the
// cars and the HUD over it through a camera that follows the player and
// pulls back as speed rises.
import { CAR, RACE, TRACK, VIEW, WORLD } from './config.js';
import { createRandom, range } from './random.js';
import { isOnTrack, nearestSample, sampleAt, startLine, trackLength, trackSamples, wrapS } from './track.js';
import { kmh } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

/** mm:ss.t for race and lap times. */
export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.-';
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const t = Math.floor((ms % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${t}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  const W = VIEW.width;
  const H = VIEW.height;
  canvas.width = W;
  canvas.height = H;

  // ---- the world, painted once -------------------------------------------
  const bg = document.createElement('canvas');
  bg.width = WORLD.width;
  bg.height = WORLD.height;
  const b = bg.getContext('2d');

  function paintBackground() {
    // Sunset grass: warm green with mown stripes.
    const g = b.createLinearGradient(0, 0, WORLD.width, WORLD.height);
    g.addColorStop(0, '#7fae4e');
    g.addColorStop(0.5, '#6f9f43');
    g.addColorStop(1, '#5d8f3a');
    b.fillStyle = g;
    b.fillRect(0, 0, WORLD.width, WORLD.height);
    b.save();
    b.globalAlpha = 0.08;
    b.fillStyle = '#ffffff';
    for (let x = -WORLD.height; x < WORLD.width; x += 180) {
      b.beginPath();
      b.moveTo(x, 0);
      b.lineTo(x + 90, 0);
      b.lineTo(x + 90 + WORLD.height, WORLD.height);
      b.lineTo(x + WORLD.height, WORLD.height);
      b.closePath();
      b.fill();
    }
    b.restore();
    // Speckles so the grass is not flat.
    for (let i = 0; i < 9000; i += 1) {
      const x = random() * WORLD.width;
      const y = random() * WORLD.height;
      b.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,60,0,0.07)';
      b.fillRect(x, y, 3, 3);
    }
    // The sea along the east edge, with a sandy beach and breaking waves.
    const sea = b.createLinearGradient(4437, 0, WORLD.width, 0);
    sea.addColorStop(0, '#e8d5a0');
    sea.addColorStop(0.12, '#f2e3bb');
    sea.addColorStop(0.2, '#3fa7c9');
    sea.addColorStop(1, '#1d6f9e');
    b.fillStyle = sea;
    b.fillRect(4437, 0, WORLD.width - 4437, WORLD.height);
    b.strokeStyle = 'rgba(255,255,255,0.55)';
    b.lineWidth = 4;
    for (let y = 30; y < WORLD.height; y += 90) {
      b.beginPath();
      for (let x = 4524; x <= WORLD.width; x += 24) {
        const yy = y + Math.sin(x / 55 + y) * 7;
        if (x === 4524) b.moveTo(x, yy);
        else b.lineTo(x, yy);
      }
      b.stroke();
    }
    // A lake in the infield, top-left, ringed with sand.
    b.fillStyle = '#e8d5a0';
    b.beginPath();
    b.ellipse(1522, 1377, 348, 190, -0.3, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = '#4aa8cf';
    b.beginPath();
    b.ellipse(1522, 1377, 312, 160, -0.3, 0, Math.PI * 2);
    b.fill();
    b.strokeStyle = 'rgba(255,255,255,0.5)';
    b.lineWidth = 3;
    b.beginPath();
    b.ellipse(1522, 1377, 276, 134, -0.3, 0, Math.PI * 2);
    b.stroke();
  }

  function paintPalm(x, y, s) {
    b.save();
    b.translate(x, y);
    b.scale(s, s);
    b.strokeStyle = '#7a5230';
    b.lineWidth = 7;
    b.beginPath();
    b.moveTo(0, 0);
    b.quadraticCurveTo(6, -22, 14, -34);
    b.stroke();
    b.strokeStyle = '#2f8f3e';
    b.lineWidth = 5;
    b.lineCap = 'round';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      b.beginPath();
      b.moveTo(14, -34);
      b.quadraticCurveTo(14 + Math.cos(a) * 22, -34 + Math.sin(a) * 20 - 8, 14 + Math.cos(a) * 34, -34 + Math.sin(a) * 26 + 8);
      b.stroke();
    }
    b.fillStyle = '#6b4a1f';
    b.beginPath();
    b.arc(12, -32, 5, 0, Math.PI * 2);
    b.arc(18, -30, 4, 0, Math.PI * 2);
    b.fill();
    b.restore();
  }

  function paintTireStack(x, y) {
    b.save();
    b.translate(x, y);
    for (let i = 0; i < 3; i += 1) {
      b.fillStyle = '#1d1f24';
      b.beginPath();
      b.arc(0, -i * 9, 13, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = '#3a3f47';
      b.beginPath();
      b.arc(0, -i * 9, 6, 0, Math.PI * 2);
      b.fill();
    }
    b.restore();
  }

  function paintGrandstand(x, y, w, rows) {
    b.save();
    b.translate(x, y);
    b.fillStyle = '#e8e2d2';
    b.fillRect(-6, -6, w + 12, rows * 16 + 22);
    const cols = ['#ff5a2a', '#ffd75e', '#2f7fe0', '#f2f2f2', '#37b24d'];
    for (let r = 0; r < rows; r += 1) {
      for (let i = 0; i < w / 14; i += 1) {
        b.fillStyle = cols[Math.floor(random() * cols.length)];
        b.fillRect(i * 14, r * 16, 11, 12);
      }
    }
    b.fillStyle = '#c94f2e';
    b.fillRect(-6, -16, w + 12, 12);
    b.fillStyle = '#fff';
    b.font = 'bold 11px sans-serif';
    b.textAlign = 'center';
    b.fillText('SUNSET COAST', w / 2, -7);
    b.restore();
  }

  function paintScenery() {
    // Palms: scattered, never on the asphalt.
    let placed = 0;
    let guard = 0;
    while (placed < 90 && guard < 3000) {
      guard += 1;
      const x = range(random, 60, WORLD.width - 60);
      const y = range(random, 60, WORLD.height - 60);
      if (x > 4408) continue;
      if (Math.hypot(x - 1522, y - 1377) < 400) continue;
      if (!isOnTrack(x, y) && nearestSample(x, y).absOff > TRACK.halfWidth + 70) {
        paintPalm(x, y, range(random, 0.8, 1.5));
        placed += 1;
      }
    }
    // Tyre stacks guard the outside of the sharpest bends.
    const sharp = [];
    for (let i = 0; i < trackSamples.length; i += 1) {
      if (Math.abs(trackSamples[i].curve) > 0.0011) sharp.push(trackSamples[i]);
    }
    for (let k = 0; k < sharp.length; k += 14) {
      const s = sharp[k];
      const side = s.curve > 0 ? -1 : 1;
      for (let j = -1; j <= 1; j += 1) {
        paintTireStack(s.x + s.nx * side * (TRACK.halfWidth + 34) + s.tx * j * 34, s.y + s.ny * side * (TRACK.halfWidth + 34) + s.ty * j * 34);
      }
    }
    // Grandstands and tents along the start straight.
    paintGrandstand(1102, 2842, 420, 4);
    paintGrandstand(2175, 2842, 300, 3);
    for (const [tx, ty, col] of [[899, 2262, '#ff5a2a'], [3016, 2146, '#2f7fe0'], [3712, 899, '#ffd75e']]) {
      b.save();
      b.translate(tx, ty);
      b.fillStyle = col;
      b.beginPath();
      b.moveTo(-34, 20);
      b.lineTo(0, -26);
      b.lineTo(34, 20);
      b.closePath();
      b.fill();
      b.fillStyle = 'rgba(255,255,255,0.85)';
      b.fillRect(-34, 20, 68, 4);
      b.restore();
    }
  }

  paintBackground();
  paintScenery();

  // Corner boards: the four sharpest bends get a numbered sign.
  const corners = [];
  {
    const cand = trackSamples.map((s, i) => ({ s, i, c: Math.abs(s.curve) }));
    cand.sort((a, b) => b.c - a.c);
    for (const c of cand) {
      if (corners.length >= 5) break;
      if (corners.every((k) => Math.abs(k.s.s - c.s.s) > 500 && Math.abs(k.s.s - c.s.s) < trackLength - 500)) {
        corners.push({ s: c.s, n: corners.length + 1 });
      }
    }
    corners.sort((a, b) => a.s.s - b.s.s);
    corners.forEach((c, i) => { c.n = i + 1; });
  }

  const camera = { x: 0, y: 0, zoom: VIEW.zoomSlow, ready: false };

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTrack() {
    const n = trackSamples.length;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(trackSamples[0].x, trackSamples[0].y);
      for (let i = 1; i < n; i += 1) ctx.lineTo(trackSamples[i].x, trackSamples[i].y);
      ctx.closePath();
    };
    // Runoff gravel, then asphalt, then a lighter racing surface.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#c9b183';
    ctx.lineWidth = TRACK.width + 26;
    path();
    ctx.stroke();
    ctx.strokeStyle = '#33363f';
    ctx.lineWidth = TRACK.width + 6;
    path();
    ctx.stroke();
    ctx.strokeStyle = '#41454f';
    ctx.lineWidth = TRACK.width;
    path();
    ctx.stroke();
    // Edge lines.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= n; i += 1) {
        const s = trackSamples[i % n];
        const x = s.x + s.nx * side * (TRACK.halfWidth - 5);
        const y = s.y + s.ny * side * (TRACK.halfWidth - 5);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    // Dashed centre line.
    ctx.setLineDash([30, 34]);
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 3;
    path();
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white curbs on the outside of sharp bends.
    for (let i = 0; i < n; i += 1) {
      const s = trackSamples[i];
      if (Math.abs(s.curve) < 0.0009) continue;
      const side = s.curve > 0 ? -1 : 1;
      const ex = s.x + s.nx * side * (TRACK.halfWidth + 1);
      const ey = s.y + s.ny * side * (TRACK.halfWidth + 1);
      ctx.strokeStyle = Math.floor(i / 5) % 2 === 0 ? '#e23b2e' : '#f5f2ea';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(ex - s.tx * 12, ey - s.ty * 12);
      ctx.lineTo(ex + s.tx * 12, ey + s.ty * 12);
      ctx.stroke();
    }
    // Boost pads: orange chevrons on the racing line.
    for (const pad of TRACK.boostPads) {
      const s = sampleAt(pad * trackLength);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      for (let k = 0; k < 3; k += 1) {
        ctx.fillStyle = k === 1 ? '#ffd75e' : '#ff7a1a';
        ctx.beginPath();
        const ox = -26 + k * 26;
        ctx.moveTo(ox, -34);
        ctx.lineTo(ox + 16, 0);
        ctx.lineTo(ox, 34);
        ctx.lineTo(ox + 9, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    // Start/finish: a checkered band across the asphalt, plus a gantry.
    const sl = startLine();
    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.rotate(Math.atan2(sl.ty, sl.tx));
    const cols = 10;
    const cell = TRACK.width / cols;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f2ea';
        ctx.fillRect(-8 + r * 16, -TRACK.halfWidth + c * cell, 16, cell);
      }
    }
    ctx.restore();
    // Corner number boards.
    for (const corner of corners) {
      const s = corner.s;
      const side = s.curve > 0 ? 1 : -1;
      const bx = s.x + s.nx * side * (TRACK.halfWidth + 62);
      const by = s.y + s.ny * side * (TRACK.halfWidth + 62);
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(bx, by, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffd75e';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`T${corner.n}`, bx, by + 1);
    }
  }

  function drawCar(car) {
    const def = car.def;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Long sunset shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(10, 12, 30, 15, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Wheels.
    ctx.fillStyle = '#141519';
    for (const [wx, wy] of [[-14, -13], [12, -13], [-14, 13], [12, 13]]) {
      roundRect(wx - 7, wy - 4, 14, 8, 2);
      ctx.fill();
    }
    // Body: silhouette by nose type.
    ctx.fillStyle = def.dark;
    ctx.beginPath();
    if (def.nose === 'wedge') {
      ctx.moveTo(24, 0);
      ctx.lineTo(14, -12);
      ctx.lineTo(-20, -12);
      ctx.lineTo(-23, -8);
      ctx.lineTo(-23, 8);
      ctx.lineTo(-20, 12);
      ctx.lineTo(14, 12);
      ctx.closePath();
    } else if (def.nose === 'round') {
      ctx.moveTo(16, 0);
      ctx.quadraticCurveTo(22, -10, 10, -12);
      ctx.lineTo(-18, -12);
      ctx.quadraticCurveTo(-24, -12, -24, -6);
      ctx.lineTo(-24, 6);
      ctx.quadraticCurveTo(-24, 12, -18, 12);
      ctx.lineTo(10, 12);
      ctx.quadraticCurveTo(22, 10, 16, 0);
    } else {
      roundRect(-24, -12, 48, 24, 5);
    }
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    if (def.nose === 'wedge') {
      ctx.moveTo(22, 0);
      ctx.lineTo(13, -10);
      ctx.lineTo(-18, -10);
      ctx.lineTo(-21, -6);
      ctx.lineTo(-21, 6);
      ctx.lineTo(-18, 10);
      ctx.lineTo(13, 10);
      ctx.closePath();
    } else if (def.nose === 'round') {
      ctx.moveTo(14, 0);
      ctx.quadraticCurveTo(20, -8, 9, -10);
      ctx.lineTo(-16, -10);
      ctx.quadraticCurveTo(-21, -10, -21, -5);
      ctx.lineTo(-21, 5);
      ctx.quadraticCurveTo(-21, 10, -16, 10);
      ctx.lineTo(9, 10);
      ctx.quadraticCurveTo(20, 8, 14, 0);
    } else {
      roundRect(-22, -10, 44, 20, 4);
    }
    ctx.fill();
    // Windshield, roof and spoiler.
    ctx.fillStyle = '#101826';
    ctx.beginPath();
    ctx.moveTo(8, -8);
    ctx.lineTo(2, -8);
    ctx.lineTo(2, 8);
    ctx.lineTo(8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.dark;
    roundRect(-14, -8, 13, 16, 3);
    ctx.fill();
    ctx.fillStyle = def.dark;
    roundRect(-25, -13, 5, 26, 2);
    ctx.fill();
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.beginPath();
    ctx.arc(21, -7, 2.4, 0, Math.PI * 2);
    ctx.arc(21, 7, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Number on the roof.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(def.number), -7, 0.5);
    // The player gets a white ring so the eye finds them at once.
    if (car.isPlayer) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // Boost flames behind the car.
    if (car.boost > 0) {
      ctx.save();
      ctx.translate(car.x - Math.cos(car.angle) * 28, car.y - Math.sin(car.angle) * 28);
      ctx.fillStyle = 'rgba(255,154,60,0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 7 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,224,138,0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function panel(x, y, w, h, alpha = 0.72) {
    ctx.fillStyle = `rgba(12, 16, 28, ${alpha})`;
    roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function button(id, x, y, w, h, label, accent) {
    ctx.fillStyle = accent ? '#ff5a2a' : 'rgba(255,255,255,0.14)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = accent ? '#ff8a5c' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    return { id, x, y, w, h };
  }

  function drawMinimap(x, y, w, h, cars, big) {
    panel(x, y, w, h, 0.66);
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    const s = Math.min(sx, sy) * 0.92;
    const ox = x + (w - WORLD.width * s) / 2;
    const oy = y + (h - WORLD.height * s) / 2;
    ctx.save();
    ctx.beginPath();
    roundRect(x, y, w, h, 12);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = big ? 7 : 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    trackSamples.forEach((p, i) => {
      const px = ox + p.x * s;
      const py = oy + p.y * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    const sl = startLine();
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + (sl.x - sl.nx * 8) * s, oy + (sl.y - sl.ny * 8) * s);
    ctx.lineTo(ox + (sl.x + sl.nx * 8) * s, oy + (sl.y + sl.ny * 8) * s);
    ctx.stroke();
    for (const car of cars) {
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, car.isPlayer ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawHud(state) {
    const player = state.cars[0];
    const pos = state.position;
    const buttons = [];
    // Lap + times, top left.
    panel(18, 16, 250, 108);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('LAP', 34, 42);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(`${Math.min(player.lap, TRACK.laps)}/${TRACK.laps}`, 88, 50);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '16px sans-serif';
    ctx.fillText(`TIME  ${formatTime(state.raceMs)}`, 34, 80);
    ctx.fillText(`BEST  ${formatTime(player.bestLapMs)}`, 34, 104);
    // Position, top centre.
    panel(W / 2 - 85, 16, 170, 76);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POSITION', W / 2, 38);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(`P${pos}`, W / 2, 76);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '15px sans-serif';
    ctx.fillText(`${ordinal(pos)} of ${state.cars.length}`, W / 2, 100 - 12);
    // Speed, top right.
    panel(W - 268, 16, 250, 108);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh(player)), W - 66, 66);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('km/h', W - 34, 62);
    const speed01 = Math.min(1, player.speed / CAR.boostMaxSpeed);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(W - 252, 84, 218, 10, 5);
    ctx.fill();
    ctx.fillStyle = player.boost > 0 ? '#ff9a3c' : '#37b24d';
    roundRect(W - 252, 84, 218 * speed01, 10, 5);
    ctx.fill();
    ctx.fillStyle = player.boost > 0 ? '#ff9a3c' : 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(player.boost > 0 ? 'BOOST!' : player.offTrack ? 'OFF TRACK' : player.drifting ? 'DRIFT!' : 'SUNSET COAST GP', W - 252, 116);
    // Minimap, bottom right.
    drawMinimap(W - 258, H - 176, 240, 158, state.cars, false);
    // Controls hint, bottom left.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD / Arrows — drive    P — pause    M — mute', 20, H - 18);
    // Pause + mute buttons (mouse): wide enough for their labels.
    buttons.push(button('pause', W - 268, 134, 52, 36, '❚❚', false));
    buttons.push(button('mute', W - 206, 134, 96, 36, state.muted ? '♪ OFF' : '♪ ON', false));
    // Centre flash message.
    if (state.flash && state.flashMs > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.flashMs / 300);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 46px sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 18;
      ctx.fillText(state.flash, W / 2, 190);
      ctx.restore();
    }
    return buttons;
  }

  function drawCountdown(state) {
    const n = state.countdown;
    ctx.fillStyle = 'rgba(10, 12, 22, 0.35)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 150px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255,90,42,0.9)';
    ctx.shadowBlur = 40;
    ctx.fillText(n > 0 ? String(n) : 'GO!', W / 2, H / 2 - 20);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('Hold W / ↑ when the lights go out', W / 2, H / 2 + 90);
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(8, 10, 20, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('MAKE.FUN  •  SUNSET COAST', W / 2, 108);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 84px sans-serif';
    ctx.shadowColor = 'rgba(255,90,42,0.8)';
    ctx.shadowBlur = 34;
    ctx.fillText('GRAND PRIX', W / 2, 190);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '21px sans-serif';
    ctx.fillText('Four cars. Three laps. One sunset. First across the line wins.', W / 2, 236);
    // The whole circuit, large, so the track reads in one look.
    drawMinimap(W / 2 - 210, 268, 420, 272, state.cars, true);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '16px sans-serif';
    ctx.fillText('You are EMBER #7 — the red car with the white ring.', W / 2, 566);
    const buttons = [];
    buttons.push(button('start', W / 2 - 130, 592, 260, 56, '▶  START RACE', true));
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '15px sans-serif';
    ctx.fillText('WASD / Arrow keys to drive  •  brake with S / ↓  •  orange chevrons are boost pads', W / 2, 676);
    if (state.bestMs > 0) {
      ctx.fillStyle = '#ffd75e';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`Your best lap here: ${formatTime(state.bestMs)}`, W / 2, 700 - 8);
    }
    return buttons;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 10, 20, 0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2 - 30);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '20px sans-serif';
    ctx.fillText('Press P or click Resume to keep racing', W / 2, H / 2 + 18);
    return [button('resume', W / 2 - 110, H / 2 + 48, 220, 52, 'RESUME', true)];
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(8, 10, 20, 0.62)';
    ctx.fillRect(0, 0, W, H);
    const rows = state.standings;
    const pw = 640;
    const ph = 150 + rows.length * 52;
    const px = W / 2 - pw / 2;
    const py = H / 2 - ph / 2 - 10;
    panel(px, py, pw, ph, 0.92);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(state.playerWon ? '🏆  YOU WIN THE SUNSET COAST GP!' : 'RACE COMPLETE', W / 2, py + 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${ordinal(state.position)}  •  ${formatTime(state.raceMs)}`, W / 2, py + 84);
    ctx.font = '17px sans-serif';
    ctx.textAlign = 'left';
    const colX = [px + 36, px + 96, px + 300, px + 470];
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('POS', colX[0], py + 122);
    ctx.fillText('DRIVER', colX[1], py + 122);
    ctx.fillText('BEST LAP', colX[2], py + 122);
    ctx.fillText('TIME', colX[3], py + 122);
    rows.forEach((row, i) => {
      const y = py + 122 + (i + 1) * 44;
      const mine = row.isPlayer;
      ctx.fillStyle = mine ? '#ffd75e' : '#fff';
      ctx.font = mine ? 'bold 19px sans-serif' : '19px sans-serif';
      ctx.fillText(`${ordinal(row.pos)}`, colX[0], y);
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(colX[1] - 14, y - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mine ? '#ffd75e' : '#fff';
      ctx.fillText(`#${row.number} ${row.name}${mine ? '  (YOU)' : ''}`, colX[1] + 4, y);
      ctx.fillText(formatTime(row.bestLapMs), colX[2], y);
      ctx.fillText(row.finished ? formatTime(row.timeMs) : `+${row.gap}`, colX[3], y);
    });
    const buttons = [];
    buttons.push(button('again', W / 2 - 130, py + ph + 22, 260, 54, '↻  RACE AGAIN', true));
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Press Enter or click Race Again', W / 2, py + ph + 108);
    return buttons;
  }

  /** Paint one frame. `state` carries cars, race data, screen and particles. Returns clickable buttons. */
  function draw(state) {
    const player = state.cars[0];
    // Camera follows the player with a look-ahead in the direction of travel.
    const speed01 = Math.min(1, player.speed / CAR.maxSpeed);
    const zoom = VIEW.zoomSlow + (VIEW.zoomFast - VIEW.zoomSlow) * speed01;
    camera.zoom += (zoom - camera.zoom) * 0.06;
    const lookX = player.x + player.vx * 0.28;
    const lookY = player.y + player.vy * 0.28;
    // Snap on the very first frame (a staged screenshot paints twice): a
    // camera that lerps in from the world origin shows empty grass.
    if (!camera.ready) {
      camera.x = lookX;
      camera.y = lookY;
      camera.ready = true;
    }
    camera.x += (lookX - camera.x) * 0.12;
    camera.y += (lookY - camera.y) * 0.12;

    ctx.fillStyle = '#1d6f9e';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    const z = camera.zoom;
    ctx.translate(W / 2, H / 2);
    ctx.scale(z, z);
    ctx.translate(-camera.x, -camera.y);
    ctx.drawImage(bg, 0, 0);
    // Skid marks on the asphalt.
    for (const m of state.particles.marks) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.fillStyle = `rgba(15, 15, 18, ${0.5 * m.life * m.strength})`;
      ctx.fillRect(-9, -2.2, 18, 4.4);
      ctx.restore();
    }
    drawTrack();
    for (const p of state.particles.puffs) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const car of state.cars) drawCar(car);
    ctx.restore();

    // Warm sunset vignette over the world.
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(255,120,40,0)');
    vg.addColorStop(1, 'rgba(120,40,10,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    let buttons = [];
    if (state.screen === SCREEN_TITLE) {
      buttons = drawTitle(state);
    } else if (state.screen === SCREEN_COUNTDOWN) {
      buttons = drawHud(state);
      drawCountdown(state);
    } else if (state.screen === SCREEN_PLAY) {
      buttons = drawHud(state);
    } else if (state.screen === SCREEN_PAUSED) {
      buttons = drawHud(state);
      buttons = buttons.concat(drawPaused());
    } else if (state.screen === SCREEN_RESULTS) {
      buttons = drawResults(state);
    }
    return buttons;
  }

  return { draw, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_RESULTS };
}
