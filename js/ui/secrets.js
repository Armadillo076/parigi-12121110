/*
 * I due piccoli segreti del sito originale, ridisegnati: un cuore sul muro e una chiave accanto
 * alla busta. Ognuno apre una nota al tocco; si richiude ritoccando, toccando altrove o con Esc.
 * Una sola nota aperta alla volta; subito dopo l'apertura un doppio tocco involontario non la chiude.
 */
import { $ } from "../utils/dom.js";
import { CONFIG } from "../config.js";

const all = [];

function createSecret(button, note, { onOpen } = {}) {
  const s = { open: false, openedAt: 0 };
  s.set = (open, force = false) => {
    if (!open && !force && Date.now() - s.openedAt < 600) return;
    if (open) {
      all.forEach((o) => { if (o !== s) o.set(false, true); });
      s.openedAt = Date.now();
      onOpen?.(button);
    }
    s.open = open;
    note.classList.toggle("is-open", open);
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => s.set(!s.open));
  note.addEventListener("click", () => s.set(false));
  document.addEventListener("click", (e) => {
    if (s.open && !button.contains(e.target) && !note.contains(e.target)) s.set(false);
  });
  document.addEventListener("keydown", (e) => { if (s.open && e.key === "Escape") s.set(false); });
  all.push(s);
  return s;
}

export function createSecrets({ roomFx } = {}) {
  let fx = roomFx;
  const heartBtn = $("#secret-heart");
  const heartNote = $("#secret-heart-note");
  const keyBtn = $("#secret-key");
  const keyNote = $("#secret-key-note");
  heartNote.textContent = CONFIG.segreti.cuore;
  keyNote.textContent = CONFIG.segreti.chiave;

  createSecret(heartBtn, heartNote, {
    onOpen(b) {
      const r = b.getBoundingClientRect();
      fx?.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 26, speed: 1.4, life: 1.1 });
    },
  });
  createSecret(keyBtn, keyNote, {
    onOpen(b) {
      b.classList.remove("is-turning");
      void b.offsetWidth;
      b.classList.add("is-turning");
    },
  });
  return { setRoomFx(v) { fx = v; } };
}
