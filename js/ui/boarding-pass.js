/*
 * Carta d'imbarco: riempie i campi dal CONFIG e aggiunge un tilt 3D leggero al passaggio del mouse,
 * con un riflesso "olografico" che segue l'inclinazione.
 */
import { $, reducedMotion } from "../utils/dom.js";
import { CONFIG } from "../config.js";

export function createBoardingPass(root) {
  const b = CONFIG.biglietto;
  const set = (sel, v) => { const el = $(sel, root); if (el) el.textContent = v; };
  set("[data-f=da]", b.da);
  set("[data-f=daCitta]", b.daCitta);
  set("[data-f=a]", b.a);
  set("[data-f=aCitta]", b.aCitta);
  set("[data-f=passeggeri]", b.passeggeri);
  set("[data-f=andata]", b.andata);
  set("[data-f=ritorno]", b.ritorno);
  set("[data-f=durata]", b.durata);
  set("[data-f=nota]", b.nota);
  root.setAttribute("aria-label", `Carta d'imbarco: da ${b.daCitta} (${b.da}) a ${b.aCitta} (${b.a}), ${b.passeggeri}, ${b.andata} – ${b.ritorno}`);

  const card = $(".pass__card", root);
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");

  root.addEventListener("pointermove", (e) => {
    if (!fine.matches || reducedMotion()) return;
    const r = root.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`);
    card.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
    card.style.setProperty("--foil", `${(x + 0.5) * 100}%`);
  });
  root.addEventListener("pointerleave", () => {
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
  });

  // l'aereo segue la rotta con SMIL: si ferma se l'utente preferisce meno movimento
  const svg = $(".pass__route svg", root);
  if (reducedMotion() && svg?.pauseAnimations) svg.pauseAnimations();
}
