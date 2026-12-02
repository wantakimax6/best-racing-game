// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, countdown, play, paused and results.
//
// ?seed=N fixes the race. ?shot=start|play|battle|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { RACE, TRACK } from './config.js';
import { createRandom } from './random.js';
import { createRace } from './race.js';
import { createParticles } from './particles.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import {
  createRenderer,
  formatTime,
  SCREEN_COUNTDOWN,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_RESULTS,
  SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
const BEST_KEY = 'sunset-coast-gp-best-lap-ms';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const particles = createParticles(random);
const audio = createAudio();
const race = createRace(random, particles, audio);
const renderer = createRenderer(canvas, random);

// Any script error surfaces in the DOM, so a headless run can see it.
window.addEventListener('error', (event) => {
  const el = document.getElementById('err');
  if (el) el.textContent = `ERROR: ${event.message} @ ${event.filename}:${event.lineno}`;
});

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts one visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw({
      cars: race.cars,
      particles,
      screen: scene.screen,
      position: race.position,
      raceMs: race.raceMs,
      flash: scene.flash,
      flashMs: scene.flashMs,
      muted: audio.muted,
      bestMs: readBest(),
      standings: race.standings(),
      playerWon: race.standings()[0].isPlayer,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let bestMs = readBest();
  let accumulator = 0;
  let last = performance.now();
  let countdownLeft = RACE.countdownSeconds;
  let countdownAcc = 0;
  let lastCount = RACE.countdownSeconds + 1;
  let flash = '';
  let flashMs = 0;
  let finishDelay = 0;
  let resultsShown = false;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race.reset();
    accumulator = 0;
    countdownLeft = RACE.countdownSeconds;
    countdownAcc = 0;
    lastCount = RACE.countdownSeconds + 1;
    flash = '';
    flashMs = 0;
    finishDelay = 0;
    resultsShown = false;
    screen = SCREEN_COUNTDOWN;
    audio.unlock();
    announce('Countdown. Get ready.');
  }

  function showResults() {
    screen = SCREEN_RESULTS;
    resultsShown = true;
    const player = race.cars[0];
    if (player.bestLapMs > 0 && (bestMs === 0 || player.bestLapMs < bestMs)) {
      bestMs = player.bestLapMs;
      saveBest(bestMs);
    }
    announce(`Race over. You finished ${race.position === 1 ? 'first' : `in position ${race.position}`}.`);
  }

  function playerInput() {
    return { steer: input.steer(), throttle: input.throttle(), brake: input.brake() };
  }

  function handleButtons(buttons) {
    const p = input.pointer();
    if (!p.clicked) return;
    for (const b of buttons) {
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        audio.unlock();
        if (b.id === 'start' || b.id === 'again') startRace();
        else if (b.id === 'pause' && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
        else if (b.id === 'resume') screen = SCREEN_PLAY;
        else if (b.id === 'mute') audio.toggleMute();
        return;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;

    if (input.mutePressed()) audio.toggleMute();
    if (screen === SCREEN_TITLE && input.confirmPressed()) {
      audio.unlock();
      startRace();
    } else if (screen === SCREEN_RESULTS && input.confirmPressed() && resultsShown) {
      startRace();
    } else if (screen === SCREEN_PLAY && input.pausePressed()) {
      screen = SCREEN_PAUSED;
    } else if (screen === SCREEN_PAUSED && input.pausePressed()) {
      screen = SCREEN_PLAY;
    }

    if (screen === SCREEN_COUNTDOWN) {
      countdownAcc += elapsed;
      const left = Math.max(0, RACE.countdownSeconds - Math.floor(countdownAcc));
      if (left !== lastCount) {
        lastCount = left;
        audio.countBeep(left === 0);
      }
      if (countdownAcc >= RACE.countdownSeconds) {
        screen = SCREEN_PLAY;
        flash = 'GO!';
        flashMs = 900;
        announce('Go!');
      }
    } else if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      let steps = 0;
      while (accumulator >= STEP && steps < 8) {
        accumulator -= STEP;
        steps += 1;
        const result = race.tick(STEP, playerInput());
        for (const e of result.events) {
          if (e.type === 'lap' && e.car.isPlayer) {
            if (e.lap <= TRACK.laps) {
              flash = e.lap > TRACK.laps ? 'FINISH!' : e.lap === TRACK.laps ? 'FINAL LAP!' : `LAP ${e.lap}`;
              flashMs = 1600;
              announce(`Lap ${Math.min(e.lap, TRACK.laps)} of ${TRACK.laps}. Last lap ${formatTime(e.lapMs)}.`);
            }
          }
        }
        if (result.playerFinished && finishDelay === 0) {
          finishDelay = 1.6;
          flash = 'FINISH!';
          flashMs = 1600;
          announce('Finished!');
        }
      }
      if (finishDelay > 0) {
        finishDelay -= elapsed;
        if (finishDelay <= 0) {
          race.finishRace();
          showResults();
        }
      }
      flashMs = Math.max(0, flashMs - elapsed * 1000);
      const player = race.cars[0];
      audio.engine(Math.min(1, player.speed / 560), input.throttle(), true);
      audio.skid(player.drifting ? 0.7 : player.scrape > 0 ? 0.5 : 0);
    } else {
      audio.engine(0, 0, false);
    }

    const buttons = renderer.draw({
      cars: race.cars,
      particles,
      screen,
      position: race.position,
      raceMs: race.raceMs,
      countdown: screen === SCREEN_COUNTDOWN ? Math.max(0, RACE.countdownSeconds - Math.floor(countdownAcc)) : 0,
      flash,
      flashMs,
      muted: audio.muted,
      bestMs,
      standings: screen === SCREEN_RESULTS ? race.standings() : [],
      playerWon: screen === SCREEN_RESULTS ? race.standings()[0].isPlayer : false,
    });
    handleButtons(buttons);
    input.endFrame();
  }

  announce('Sunset Coast Grand Prix. Press Enter or click Start Race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
