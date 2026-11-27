/*
 * Un solo requestAnimationFrame per tutto il sito: scena esterna, effetti nella stanza, parallax.
 * Il browser lo sospende da solo quando la scheda non è visibile; dt è limitato per evitare salti
 * al ritorno.
 */
const subscribers = new Set();
let last = 0;
let running = false;
let elapsed = 0;

function frame(now) {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  elapsed += dt;
  for (const fn of subscribers) fn(dt, elapsed);
  if (running) requestAnimationFrame(frame);
}

export const loop = {
  add(fn) {
    subscribers.add(fn);
    if (!running) {
      running = true;
      last = 0;
      requestAnimationFrame(frame);
    }
    return () => subscribers.delete(fn);
  },
  get time() { return elapsed; },
};

document.addEventListener("visibilitychange", () => { last = 0; });

/** Misura il frame time medio nei primi secondi: serve per abbassare la qualità se il device fatica. */
export function measureFrames(seconds = 2.5) {
  return new Promise((resolve) => {
    let total = 0;
    let n = 0;
    let skip = 10; // i primi frame includono compilazione shader e layout
    const off = loop.add((dt) => {
      if (skip-- > 0) return;
      total += dt;
      n++;
      if (total >= seconds) {
        off();
        resolve((total / n) * 1000);
      }
    });
  });
}
