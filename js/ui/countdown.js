/*
 * Countdown con cifre che "rotolano": quando una cifra cambia, la vecchia sale e si dissolve,
 * la nuova arriva dal basso. Solo le cifre che cambiano si animano (i secondi, quasi sempre).
 */
import { $, reducedMotion } from "../utils/dom.js";
import { splitDuration } from "../utils/time.js";

const UNITS = [
  { key: "days", label: ["giorno", "giorni"] },
  { key: "hours", label: ["ora", "ore"] },
  { key: "minutes", label: ["minuto", "minuti"] },
  { key: "seconds", label: ["secondo", "secondi"] },
];

export function createCountdown(root) {
  const labelEl = $(".countdown__label", root);
  const noteEl = $(".countdown__note", root);
  const grid = $(".countdown__grid", root);
  const message = $(".countdown__message", root);
  const live = $(".countdown__sr", root);

  const cells = {};
  grid.innerHTML = "";
  for (const u of UNITS) {
    const cell = document.createElement("div");
    cell.className = "cd-unit";
    cell.dataset.unit = u.key;
    cell.innerHTML = `<div class="cd-digits" aria-hidden="true"></div><div class="cd-name"></div>`;
    grid.appendChild(cell);
    cells[u.key] = { cell, digits: $(".cd-digits", cell), name: $(".cd-name", cell), slots: [], label: u.label };
  }

  function setDigits(c, str) {
    // allinea il numero di slot alla lunghezza (i giorni possono essere 3 cifre)
    while (c.slots.length < str.length) {
      const slot = document.createElement("span");
      slot.className = "cd-slot";
      slot.innerHTML = `<span class="cd-glyph">0</span>`;
      c.digits.prepend(slot);
      c.slots.unshift({ el: slot, value: null });
    }
    while (c.slots.length > str.length) c.slots.shift().el.remove();
    const animate = !reducedMotion();
    c.slots.forEach((s, i) => {
      const ch = str[i];
      if (s.value === ch) return;
      const first = s.value === null;
      s.value = ch;
      const old = s.el.querySelector(".cd-glyph:not(.is-out)");
      const next = document.createElement("span");
      next.className = "cd-glyph" + (animate && !first ? " is-in" : "");
      next.textContent = ch;
      s.el.appendChild(next);
      if (old) {
        if (animate && !first) {
          old.classList.add("is-out");
          setTimeout(() => old.remove(), 700);
        } else old.remove();
      }
    });
  }

  let lastSpoken = "";
  let mode = null;

  return {
    /** Mostra il conto alla rovescia verso un istante. */
    count({ label, note, remaining, showDays = true }) {
      if (mode !== "count") {
        root.dataset.mode = "count";
        grid.hidden = false;
        message.hidden = true;
        mode = "count";
      }
      labelEl.textContent = label;
      noteEl.textContent = note || "";
      const d = splitDuration(remaining);
      cells.days.cell.hidden = !showDays;
      const values = { days: d.days, hours: d.hours, minutes: d.minutes, seconds: d.seconds };
      for (const u of UNITS) {
        const c = cells[u.key];
        setDigits(c, String(values[u.key]).padStart(2, "0"));
        c.name.textContent = values[u.key] === 1 ? u.label[0] : u.label[1];
      }
      // per gli screen reader: un riepilogo che cambia solo ogni minuto
      const spoken = `${label}: ${showDays ? d.days + " giorni, " : ""}${d.hours} ore e ${d.minutes} minuti`;
      if (spoken !== lastSpoken) { live.textContent = spoken; lastSpoken = spoken; }
    },
    /** Mostra un messaggio al posto delle cifre (giorno del compleanno, a Parigi, dopo). */
    message({ label, text, note }) {
      root.dataset.mode = "message";
      grid.hidden = true;
      message.hidden = false;
      mode = "message";
      labelEl.textContent = label || "";
      message.textContent = text;
      noteEl.textContent = note || "";
      live.textContent = text;
    },
  };
}
