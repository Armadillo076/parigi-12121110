/*
 * La lettera aperta (modal): il foglio esce dalla busta e si ingrandisce fino a diventare la pagina
 * da leggere (FLIP dal rettangolo del foglio nella busta). Il testo compare a ondate di parole,
 * come inchiostro che si posa; un tocco sul foglio mostra subito tutto.
 *
 * - Un clic sullo sfondo NON chiude la lettera. Si chiude con il pulsante, con Esc o quando
 *   scade il tempo di lettura: in tutti i casi decide chi la usa (onRequestClose).
 * - `setTime()` aggiorna il timer discreto in fondo al foglio.
 * - `close({ toRect, expired })`: se è scaduto il tempo l'inchiostro prima si dissolve; poi il foglio
 *   torna a rimpicciolirsi verso la busta.
 * Il testo è sempre nel DOM per intero: gli screen reader lo leggono senza aspettare l'animazione.
 */
import { $, reducedMotion, trapFocus, setInertExcept, wait } from "../utils/dom.js";
import { CONFIG } from "../config.js";

export function createReader(root, { onRequestClose } = {}) {
  const paper = $(".paper", root);
  const body = $(".paper__body", root);
  const closeBtn = $(".dialog__close", root);
  $(".paper__title", root).textContent = CONFIG.lettera.titolo;
  $(".paper__date", root).textContent = CONFIG.lettera.intestazione;
  const timerText = $(".paper__timer-text", root);
  const timerBar = $(".paper__timer-bar i", root);
  const timerSr = $(".paper__timer-sr", root);
  let lastAnnounced = -1;

  let release = null;
  let isOpen = false;
  let revealTimer = 0;
  let words = [];

  // Una riga che è solo una data ("Ottobre 6", "6 ottobre", "Novembre 20 2026") chiude una pagina di diario
  const MESI = "gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre";
  const DATA = new RegExp(`^(?:\\d{1,2}\\s+)?(?:${MESI})(?:\\s+\\d{1,2})?(?:,?\\s+\\d{4})?[.,]?$`, "i");

  function inkInto(el, line) {
    line.split(/(\s+)/).forEach((tok) => {
      if (!tok) return;
      if (/^\s+$/.test(tok)) { el.appendChild(document.createTextNode(tok)); return; }
      const w = document.createElement("span");
      w.className = "ink";
      w.textContent = tok;
      el.appendChild(w);
      words.push(w);
    });
  }

  function render(text) {
    body.innerHTML = "";
    words = [];
    let p = null;
    const close = () => { if (p) { body.appendChild(p); p = null; } };
    for (const raw of text.replace(/\r/g, "").split("\n")) {
      const line = raw.trim();
      if (!line) { close(); continue; }
      if (DATA.test(line)) {
        // la data va in fondo alla sua pagina, allineata a destra, poi un piccolo stacco
        close();
        const d = document.createElement("p");
        d.className = "paper__entry-date";
        inkInto(d, line);
        body.appendChild(d);
        continue;
      }
      if (!p) p = document.createElement("p");
      else p.appendChild(document.createElement("br"));
      inkInto(p, line);
    }
    close();
    // niente stacco dopo l'ultima data
    const dates = body.querySelectorAll(".paper__entry-date");
    if (dates.length && body.lastElementChild === dates[dates.length - 1]) dates[dates.length - 1].classList.add("is-last");
  }

  function revealAll() {
    clearTimeout(revealTimer);
    words.forEach((w) => w.classList.add("is-shown"));
    root.classList.add("is-complete");
  }

  function reveal() {
    if (reducedMotion()) { revealAll(); return; }
    let i = 0;
    const step = () => {
      // 3 parole alla volta, cadenza come una lettura lenta
      for (let k = 0; k < 3 && i < words.length; k++) words[i++].classList.add("is-shown");
      if (i < words.length) revealTimer = setTimeout(step, 110);
      else root.classList.add("is-complete");
    };
    step();
  }

  paper.addEventListener("click", (e) => { if (!e.target.closest("button")) revealAll(); });
  root.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) onRequestClose?.(); });
  root.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); onRequestClose?.(); } });

  const api = {
    get isOpen() { return isOpen; },

    async open(text, fromRect) {
      isOpen = true;
      render(text);
      root.classList.remove("is-complete", "is-expiring", "is-ending");
      root.hidden = false;
      setInertExcept(root, true);
      release = trapFocus(root);
      $(".paper__scroll", root).scrollTop = 0;
      root.classList.add("is-visible");
      if (!reducedMotion() && fromRect) {
        // FLIP: il foglio parte dalla busta
        const to = paper.getBoundingClientRect();
        const sx = fromRect.width / to.width;
        const sy = fromRect.height / to.height;
        const dx = fromRect.left + fromRect.width / 2 - (to.left + to.width / 2);
        const dy = fromRect.top + fromRect.height / 2 - (to.top + to.height / 2);
        await paper.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.6, filter: "brightness(1.3)" },
            { transform: `translate(${dx * 0.3}px, ${dy * 0.3}px) scale(${(sx + 1) / 2}, ${(sy + 1) / 2})`, opacity: 1, offset: 0.45 },
            { transform: "none", opacity: 1, filter: "brightness(1)" },
          ],
          { duration: 1200, easing: "cubic-bezier(.6,0,.2,1)", fill: "backwards" },
        ).finished.catch(() => {});
      }
      $(".dialog__close", root).focus({ preventScroll: true });
      await wait(reducedMotion() ? 0 : 200);
      reveal();
    },

    /** Tempo rimasto: testo "La lettera si chiuderà tra 09:58" e una linea sottile che si accorcia. */
    setTime(leftMs, totalMs) {
      const secs = Math.ceil(leftMs / 1000);
      const mm = String(Math.floor(secs / 60)).padStart(2, "0");
      const ss = String(secs % 60).padStart(2, "0");
      timerText.textContent = `${CONFIG.lettera.timer} ${mm}:${ss}`;
      timerBar.style.transform = `scaleX(${(leftMs / totalMs).toFixed(4)})`;
      root.classList.toggle("is-ending", secs <= 30);
      // agli screen reader solo pochi avvisi, non ogni secondo
      const marks = [300, 60, 10];
      const mark = marks.find((m) => secs <= m && secs > m - 2);
      if (mark && mark !== lastAnnounced) {
        lastAnnounced = mark;
        timerSr.textContent = `${CONFIG.lettera.timer} ${mark >= 60 ? mark / 60 + (mark === 60 ? " minuto" : " minuti") : mark + " secondi"}`;
      }
    },

    async close({ toRect = null, expired = false } = {}) {
      if (!isOpen) return;
      isOpen = false;
      clearTimeout(revealTimer);
      release?.();
      const reduced = reducedMotion();
      if (expired && !reduced) {
        // l'inchiostro svanisce piano, parola per parola
        root.classList.add("is-expiring");
        await wait(1700);
      }
      root.classList.remove("is-visible");
      if (toRect && !reduced) {
        const from = paper.getBoundingClientRect();
        const sx = toRect.width / from.width;
        const sy = toRect.height / from.height;
        const dx = toRect.left + toRect.width / 2 - (from.left + from.width / 2);
        const dy = toRect.top + toRect.height / 2 - (from.top + from.height / 2);
        await paper.animate(
          [
            { transform: "none", opacity: 1 },
            { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.85, offset: 0.85 },
            { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0 },
          ],
          { duration: 1100, easing: "cubic-bezier(.6,0,.3,1)", fill: "forwards" },
        ).finished.catch(() => {});
      } else {
        root.classList.add("is-leaving");
        await wait(reduced ? 0 : 650);
      }
      setInertExcept(root, false);
      root.hidden = true;
      paper.getAnimations().forEach((a) => a.cancel());
      root.classList.remove("is-leaving", "is-expiring", "is-ending", "is-complete");
      // il testo non resta nel DOM a lettera chiusa
      body.innerHTML = "";
      words = [];
      lastAnnounced = -1;
      timerSr.textContent = "";
    },
  };
  return api;
}
