'use strict';
/* ============================================================
   10. ЗАПУСК
   ============================================================ */
const game = new Game(document.getElementById('game'));
window.GAME = game;

let lastT = performance.now();
function frame(now) {
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;
  const w0 = performance.now();
  game.update(dt);
  game.render();
  const work = performance.now() - w0;
  game.tickPerf(dt * 1000, work);
  game.calibrate(work);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

