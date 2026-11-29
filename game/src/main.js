// Entry point: reads the URL, starts the game, and runs one fixed-step-ish loop.
// ?shot=start|play|build|end&seed=N stages a screenshot scene and raises
// window.__shotReady once a frame has actually been drawn.

import { Game } from './game.js';

const params = new URLSearchParams(location.search);
const shotParam = params.get('shot');
const shot = shotParam && ['start', 'play', 'build', 'end'].includes(shotParam) ? shotParam : null;
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;

const canvas = document.getElementById('view');
const game = new Game({ canvas, seed, shot });

// Exposed for the Playwright checks and for curious players.
window.__sproutbound = game;

let last = performance.now();
let frames = 0;
let readySent = false;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  try {
    game.update(dt);
  } catch (err) {
    window.__sproutboundError = String(err && err.stack ? err.stack : err);
    console.error(err);
    throw err;
  }
  frames++;
  if (!readySent && frames >= (shot ? 6 : 2)) {
    readySent = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && game.state !== 'title') game.restart();
  if (e.code === 'Enter' && game.state === 'title' && !shot) game.begin();
});
