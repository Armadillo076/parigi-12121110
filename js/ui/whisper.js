/*
 * Messaggi sussurrati: una riga elegante che compare con le lettere che si posano una dopo l'altra,
 * resta qualche secondo e si dissolve. Non è un popup: non blocca nulla e non ruba il focus.
 */
import { reducedMotion, wait } from "../utils/dom.js";

export function createWhisper(root) {
  let busy = false;

  return {
    get busy() { return busy; },
    async show(text, { duration = 7000, eyebrow = "" } = {}) {
      if (busy) return false;
      busy = true;
      root.innerHTML = "";
      const box = document.createElement("div");
      box.className = "whisper__box";
      if (eyebrow) {
        const e = document.createElement("span");
        e.className = "whisper__eyebrow";
        e.textContent = eyebrow;
        box.appendChild(e);
      }
      const line = document.createElement("p");
      line.className = "whisper__text";
      const sr = document.createElement("span");
      sr.className = "sr-only";
      sr.textContent = text;
      line.appendChild(sr);
      [...text].forEach((ch, i) => {
        const s = document.createElement("span");
        s.textContent = ch;
        s.setAttribute("aria-hidden", "true");
        s.style.setProperty("--i", i);
        line.appendChild(s);
      });
      box.appendChild(line);
      root.appendChild(box);
      requestAnimationFrame(() => box.classList.add("is-in"));
      await wait(duration + (reducedMotion() ? 0 : text.length * 28));
      box.classList.add("is-out");
      await wait(reducedMotion() ? 0 : 1400);
      box.remove();
      busy = false;
      return true;
    },
  };
}
