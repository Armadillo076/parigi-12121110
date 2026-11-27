/*
 * Il momento delle 00:00 del 12 dicembre.
 *
 *   (dal vivo) ultimi 10 secondi: grandi cifre al centro, la stanza si abbassa
 *   0.0s  la scena si oscura, le luci della torre salgono
 *   1.4s  primi razzi che salgono insieme
 *   3.2s  esplosione centrale a cuore + corona di fuochi, la torre scintilla
 *   4.4s  BUON COMPLEANNO / Ambi / cuore: entrano lettera per lettera, in 3D
 *         scintille e cuori nella stanza
 *   →     ~12 s di finale continuo
 *  ~16s   il titolo si ritira, la scena torna a una festa più tranquilla
 *
 * Senza movimento (prefers-reduced-motion) il titolo appare con una dissolvenza, senza fuochi.
 */
import { $, reducedMotion, wait } from "../utils/dom.js";
import { CONFIG } from "../config.js";

const HEART_SVG = `<svg viewBox="0 0 64 58" aria-hidden="true"><defs><linearGradient id="mn-heart" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd2d9"/><stop offset=".45" stop-color="#e8657c"/><stop offset="1" stop-color="#a3203a"/></linearGradient></defs><path class="mn-heart__path" d="M32 55C14 41 3 31 3 18 3 9 10 3 18 3c6 0 11 3 14 8 3-5 8-8 14-8 8 0 15 6 15 15 0 13-11 23-29 37z" fill="url(#mn-heart)" stroke="#ffe3c4" stroke-width="1.4"/></svg>`;

export function createMidnight(root, { getScene, getRoomFx, onTitle } = {}) {
  const count = $(".midnight__count", root);
  const line1 = $(".midnight__line1", root);
  const name = $(".midnight__name", root);
  const heart = $(".midnight__heart", root);
  const cont = $(".midnight__continue", root);

  // il titolo, lettera per lettera
  const split = (el, text) => {
    el.innerHTML = "";
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = text;
    el.appendChild(sr);
    [...text].forEach((ch, i) => {
      const s = document.createElement("span");
      s.className = "mn-char";
      s.setAttribute("aria-hidden", "true");
      s.style.setProperty("--i", i);
      s.textContent = ch === " " ? " " : ch;
      el.appendChild(s);
    });
  };
  split(line1, CONFIG.compleanno.titoloRiga1.toUpperCase());
  split(name, CONFIG.compleanno.nome);
  heart.innerHTML = HEART_SVG;

  let playing = false;
  let skip = null;
  let lastCount = null;

  function sleep(ms) {
    return new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      skip = () => { clearTimeout(t); resolve(); };
    });
  }

  cont.addEventListener("click", () => skip?.("all"));
  root.addEventListener("keydown", (e) => { if (e.key === "Escape") skip?.("all"); });

  return {
    get playing() { return playing; },

    /** Ultimi secondi prima della mezzanotte (chiamato ogni secondo). */
    countdown(secondsLeft) {
      if (secondsLeft === lastCount) return;
      lastCount = secondsLeft;
      if (secondsLeft > 10 || secondsLeft < 1) return;
      document.body.classList.add("is-midnight-soon");
      root.hidden = false;
      root.classList.add("is-counting");
      count.textContent = String(secondsLeft);
      count.classList.remove("is-tick");
      void count.offsetWidth;
      count.classList.add("is-tick");
    },

    async play({ live = false } = {}) {
      if (playing) return;
      playing = true;
      let aborted = false;
      const scene = getScene?.();
      const fx = getRoomFx?.();
      const fw = scene?.fireworks;
      const reduced = reducedMotion();

      root.hidden = false;
      root.classList.remove("is-counting", "is-title", "is-settling", "is-done");
      count.textContent = "";
      document.body.classList.remove("is-midnight-soon");
      document.body.classList.add("is-midnight");
      cont.hidden = true;
      requestAnimationFrame(() => root.classList.add("is-dark"));

      const step = async (ms) => {
        if (aborted) return;
        const r = await sleep(reduced ? Math.min(ms, 400) : ms);
        skip = null;
        if (r === "all") aborted = true;
      };

      scene?.boost(1.9);
      await step(live ? 900 : 1400);

      if (fw && !reduced) {
        for (let k = 0; k < 5; k++) fw.launch({ type: "peony", x: (k - 2) * 70, y: 200 + Math.random() * 50, flight: 1.3, festive: true }, k * 0.18);
      }
      await step(1800);

      if (fw && !reduced) {
        fw.launch({ type: "heart", x: 0, y: 268, z: -700, scale: 1, flight: 1.25, colors: ["rose", "red"] });
        fw.launch({ type: "willow", x: -150, y: 290, flight: 1.4 }, 0.15);
        fw.launch({ type: "willow", x: 150, y: 290, flight: 1.4 }, 0.3);
        fw.launch({ type: "chrysanthemum", x: -95, y: 230, flight: 1.2, colors: ["gold", "white"] }, 0.5);
        fw.launch({ type: "chrysanthemum", x: 95, y: 230, flight: 1.2, colors: ["blush", "gold"] }, 0.65);
      }
      scene?.sparkle(1);
      await step(1250);

      // il titolo
      root.classList.add("is-title");
      cont.hidden = false;
      onTitle?.();
      if (fx && !reduced) {
        fx.burst(window.innerWidth / 2, window.innerHeight * 0.45, { count: 240, speed: 4, spread: 1.3, life: 2.6 });
        fx.heartRise(window.innerWidth < 700 ? 4 : 7);
      }
      navigator.vibrate?.([30, 60, 30]);
      if (fw && !reduced) fw.salvo(16, 12, { festive: true });
      await step(reduced ? 6000 : 11500);

      // ritorno alla festa tranquilla
      root.classList.add("is-settling");
      fw?.clear();
      await sleep(reduced ? 300 : 2200);
      skip = null;
      root.classList.remove("is-dark", "is-title", "is-settling");
      document.body.classList.remove("is-midnight");
      scene?.boost(1.3);
      setTimeout(() => scene?.sparkle(0), reduced ? 0 : 20000);
      await wait(reduced ? 0 : 900);
      root.hidden = true;
      cont.hidden = true;
      playing = false;
    },
  };
}
