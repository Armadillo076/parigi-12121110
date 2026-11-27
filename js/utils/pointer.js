/*
 * Posizione del puntatore normalizzata (-1…1), ammorbidita. La usano il parallax della stanza,
 * la camera dietro la finestra e il tilt della busta.
 * Su touch non c'è hover: il valore segue il dito solo mentre tocca e poi torna lentamente al centro,
 * mentre una deriva lentissima tiene viva la scena anche senza interazione.
 */
import { loop } from "./loop.js";
import { reducedMotion } from "./dom.js";

export const pointer = { x: 0, y: 0, sx: 0, sy: 0, active: false };

let targetX = 0;
let targetY = 0;
let releaseTimer = 0;

function setFrom(e) {
  targetX = (e.clientX / window.innerWidth) * 2 - 1;
  targetY = (e.clientY / window.innerHeight) * 2 - 1;
}

window.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") {
    // sul touch il movimento è dimezzato: niente scena che "balla" mentre si scorre
    targetX = ((e.clientX / window.innerWidth) * 2 - 1) * 0.5;
    targetY = ((e.clientY / window.innerHeight) * 2 - 1) * 0.5;
  } else setFrom(e);
  pointer.active = true;
}, { passive: true });

window.addEventListener("pointerup", (e) => {
  if (e.pointerType !== "touch") return;
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => { targetX = 0; targetY = 0; pointer.active = false; }, 1200);
}, { passive: true });

document.addEventListener("mouseleave", () => { targetX = 0; targetY = 0; pointer.active = false; });

loop.add((dt, t) => {
  if (reducedMotion()) {
    pointer.x = pointer.y = pointer.sx = pointer.sy = 0;
    return;
  }
  // deriva lentissima (cicli lunghi, ampiezza minima) sommata al puntatore
  const driftX = Math.sin(t * 0.07) * 0.08 + Math.sin(t * 0.031) * 0.05;
  const driftY = Math.cos(t * 0.053) * 0.05;
  const k = 1 - Math.exp(-dt * 2.2); // smoothing indipendente dal frame rate
  pointer.x += (targetX + driftX - pointer.x) * k;
  pointer.y += (targetY + driftY - pointer.y) * k;
  const ks = 1 - Math.exp(-dt * 0.9); // versione ancora più lenta per gli strati lontani
  pointer.sx += (pointer.x - pointer.sx) * ks;
  pointer.sy += (pointer.y - pointer.sy) * ks;
});
