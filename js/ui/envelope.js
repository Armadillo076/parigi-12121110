/*
 * La busta 3D al centro della scena.
 *  - levita (CSS) e si inclina seguendo il puntatore (qui, ammorbidito, frame per frame);
 *  - `locked(msg)`: rifiuto elegante (oscilla, compare il lucchetto, un messaggio sotto);
 *  - `open()`: la sequenza fisica di apertura — viene al centro, il sigillo di ceralacca si spezza,
 *    il risvolto si apre in 3D, il foglio esce con un alone di luce. Ritorna il rettangolo del foglio
 *    per far "diventare" il foglio la lettera da leggere;
 *  - `reseal()`: dopo la lettura il foglio rientra, il risvolto si richiude, il sigillo si ricompone
 *    e la busta torna al suo posto, di nuovo sigillata.
 */
import { $, reducedMotion, wait, replayClass } from "../utils/dom.js";
import { loop } from "../utils/loop.js";
import { pointer } from "../utils/pointer.js";

export function createEnvelope(root, { onActivate, roomFx } = {}) {
  const button = $(".envelope", root);
  const tilt = $(".envelope__tilt", root);
  const status = $(".envelope-status", root);
  const hint = $(".envelope-hint", root);
  const seal = $(".envelope__seal", root);
  const sheet = $(".envelope__sheet", root);
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");

  let busy = false;
  let hover = 0;
  let hoverTarget = 0;
  let press = 0;
  let rx = 0;
  let ry = 0;
  let statusTimer = 0;
  let fx = roomFx;

  button.addEventListener("click", () => { if (!busy) onActivate?.(); });
  button.addEventListener("pointerenter", () => { hoverTarget = 1; });
  button.addEventListener("pointerleave", () => { hoverTarget = 0; press = 0; });
  button.addEventListener("pointerdown", () => { press = 1; });
  button.addEventListener("pointerup", () => { press = 0; });

  // tilt: verso il puntatore, più marcato quando ci si passa sopra; su touch solo una lieve pressione
  loop.add((dt) => {
    if (reducedMotion()) return;
    hover += (hoverTarget - hover) * (1 - Math.exp(-dt * 6));
    const strength = fine.matches ? 5 + hover * 7 : 3;
    const trx = -pointer.y * strength + press * 4;
    const tryy = pointer.x * strength * 1.3;
    const k = 1 - Math.exp(-dt * 5);
    rx += (trx - rx) * k;
    ry += (tryy - ry) * k;
    tilt.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(${(hover * 14).toFixed(1)}px)`;
  });

  let untilTimer = 0;
  function showStatus(text, icon = "moon", { until, heart = false } = {}) {
    clearTimeout(statusTimer);
    clearInterval(untilTimer);
    status.innerHTML = "";
    const pill = document.createElement("div");
    pill.className = "status-pill";
    pill.innerHTML = `<span class="status-pill__icon" aria-hidden="true">${icon === "lock" ? LOCK_SVG : MOON_SVG}</span><span class="status-pill__body"><span class="status-pill__text"></span></span>`;
    const t = pill.querySelector(".status-pill__text");
    t.textContent = text;
    if (heart) t.insertAdjacentHTML("beforeend", ` <span class="status-pill__heart" aria-hidden="true">${HEART_SVG}</span>`);
    if (until) {
      // countdown allo sblocco, aggiornato ogni secondo finché il messaggio è visibile
      const u = document.createElement("span");
      u.className = "status-pill__until";
      pill.querySelector(".status-pill__body").appendChild(u);
      const upd = () => { u.textContent = until(); };
      upd();
      untilTimer = setInterval(upd, 1000);
    }
    status.appendChild(pill);
    statusTimer = setTimeout(() => {
      pill.classList.add("is-leaving");
      clearInterval(untilTimer);
      setTimeout(() => pill.remove(), 600);
    }, until ? 6500 : 5200);
  }

  return {
    button,
    setRoomFx(v) { fx = v; },
    setHint(text) { hint.textContent = text; },
    /** La lettera chiede attenzione (es. appena diventa apribile). */
    invite(on = true) { button.classList.toggle("is-inviting", on); },
    locked(text, icon = "moon", opts = {}) {
      if (!reducedMotion()) replayClass(button, "is-locked");
      showStatus(text, icon, opts);
    },
    clearStatus() { clearTimeout(statusTimer); clearInterval(untilTimer); status.innerHTML = ""; },
    sheetRect() { return sheet.getBoundingClientRect(); },

    /** Il foglio rientra, il risvolto si chiude, il sigillo si ricompone, la busta torna al suo posto. */
    async reseal() {
      const reduced = reducedMotion();
      button.classList.remove("is-sheet-out");
      await wait(reduced ? 0 : 950);
      button.classList.remove("is-open");
      await wait(reduced ? 0 : 900);
      button.classList.remove("is-unsealed", "is-unsealing");
      await wait(reduced ? 0 : 700);
      await this.settle();
    },
    get isOpen() { return button.classList.contains("is-open"); },
    setOpen(v) { button.classList.toggle("is-open", v); },

    async open() {
      busy = true;
      button.classList.remove("is-locked", "is-inviting");
      root.classList.add("is-active");
      if (reducedMotion()) {
        button.classList.add("is-open", "is-unsealed");
        return sheet.getBoundingClientRect();
      }
      // 1. al centro dello schermo, un po' più grande
      const r = button.getBoundingClientRect();
      const dx = window.innerWidth / 2 - (r.left + r.width / 2);
      const dy = window.innerHeight * 0.56 - (r.top + r.height / 2);
      const scale = Math.min(1.35, (window.innerWidth * 0.8) / r.width);
      this._move = button.animate(
        [{ transform: "translate(0,0) scale(1)" }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }],
        { duration: 1100, easing: "cubic-bezier(.65,0,.25,1)", fill: "forwards" },
      );
      await wait(950);
      // 2. il sigillo si spezza
      const already = button.classList.contains("is-open");
      if (!already) {
        button.classList.add("is-unsealing");
        const s = seal.getBoundingClientRect();
        fx?.burst(s.left + s.width / 2, s.top + s.height / 2, { count: 60, speed: 2.2, life: 1.3 });
        await wait(520);
        button.classList.add("is-unsealed");
      }
      // 3. il risvolto si apre, 4. il foglio esce nella luce
      button.classList.add("is-open", "is-glowing");
      await wait(already ? 500 : 1150);
      button.classList.add("is-sheet-out");
      await wait(900);
      return sheet.getBoundingClientRect();
    },

    /** Dopo la lettura: il foglio rientra a metà, la busta torna al suo posto. */
    async settle() {
      button.classList.remove("is-sheet-out", "is-glowing");
      root.classList.remove("is-active");
      if (this._move) {
        const m = this._move;
        this._move = null;
        const back = button.animate(
          [{ transform: getComputedStyle(button).transform }, { transform: "translate(0,0) scale(1)" }],
          { duration: 900, easing: "cubic-bezier(.45,0,.2,1)", fill: "forwards" },
        );
        m.cancel();
        await back.finished.catch(() => {});
        back.cancel();
      }
      busy = false;
    },
    release() { busy = false; root.classList.remove("is-active"); },
  };
}

const LOCK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.2" r="1.3" fill="currentColor" stroke="none"/></svg>`;
const HEART_SVG = `<svg viewBox="0 0 24 22"><path d="M12 20.5C5.5 15.6 2 12 2 7.6 2 4.5 4.4 2 7.3 2c2 0 3.7 1 4.7 2.7C13 3 14.7 2 16.7 2 19.6 2 22 4.5 22 7.6c0 4.4-3.5 8-10 12.9z" fill="currentColor"/></svg>`;
const MOON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/><path d="M17 3.5l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z" fill="currentColor" stroke="none"/></svg>`;
