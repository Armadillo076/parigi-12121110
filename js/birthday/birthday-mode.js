/*
 * Regia della modalità compleanno (11–12 dicembre, Europe/Rome).
 *
 *  - Entrando in "vigilia" (o aprendo il sito l'11): attivazione cinematografica una volta sola,
 *    luci più calde, fuochi rari, countdown alla mezzanotte.
 *  - Allo scoccare delle 00:00 del 12, con la pagina aperta: sequenza di mezzanotte dal vivo.
 *    Se si arriva dopo, la sequenza parte da sola al primo ingresso del giorno (una volta sola;
 *    si può rivivere con il pulsante apposito).
 *  - Durante il 12: festa piena, scintillio della torre ogni quarto d'ora, fuochi occasionali
 *    (piccole raffiche ogni pochi minuti, una più ricca allo scoccare di ogni ora),
 *    messaggi rari. Alla fine del 12 tutto rientra da solo.
 *
 * Gli stati "già visto" stanno nel localStorage: ricaricare la pagina non ripete gli eventi.
 */
import { store, reducedMotion, wait } from "../utils/dom.js";
import { zonedParts } from "../utils/time.js";
import { CONFIG } from "../config.js";
import { T, isBirthdayPhase, daylightAt } from "./schedule.js";
import { createMessageScheduler } from "./messages.js";

export const FLAGS = {
  activation: "parigi-festa-attivata",
  midnight: "parigi-mezzanotte-vista",
};

export function createBirthdayMode({ getScene, getRoomFx, whisper, midnight, isBusy, onModeChange, getNow, ready = Promise.resolve() }) {
  const messages = createMessageScheduler({ whisper, isBusy: () => isBusy() || midnight.playing });
  let phase = null;
  let nextShow = 0;
  let lastHourShown = -1;
  let lastSparkleSlot = -1;
  let sparkleOffAt = 0;
  let nextShot = 0;

  /** Il 12 la scena segue l'ora vera: notte, alba, giorno, tramonto, di nuovo notte. */
  function applyDaylight(now) {
    const { day, golden } = phase === "compleanno" ? daylightAt(now) : { day: 0, golden: 0 };
    scene()?.setDaylight?.(day, golden);
    const root = document.documentElement.style;
    root.setProperty("--day", day.toFixed(3));
    root.setProperty("--golden", golden.toFixed(3));
  }

  const scene = () => getScene?.();

  function applyLook(p) {
    const s = scene();
    const fx = getRoomFx?.();
    const festive = p === "compleanno" ? 1 : p === "vigilia" ? 0.6 : 0;
    s?.setFestive(festive);
    s?.boost(p === "compleanno" ? 1.3 : p === "vigilia" ? 1.15 : 1);
    fx?.setParty(isBirthdayPhase(p));
    document.body.dataset.mode = isBirthdayPhase(p) ? "festa" : "";
  }

  function scheduleNextShow(now) {
    const [a, b] = phase === "compleanno" ? [3.5, 8] : [7, 14];
    nextShow = now + (a + Math.random() * (b - a)) * 60000;
  }

  async function activation() {
    store.set(FLAGS.activation, "1");
    // a meno di un minuto dalla mezzanotte si lascia spazio solo alla mezzanotte
    if (T.mezzanotte - getNow() < 60000) return;
    document.body.classList.add("is-activating");
    const s = scene();
    s?.boost(1.6);
    s?.sparkle(1);
    await wait(reducedMotion() ? 0 : 1800);
    if (!reducedMotion()) s?.fireworks?.salvo(6, 6, { festive: true });
    whisper.show(CONFIG.compleanno.attivazione.testo, { duration: 8000, eyebrow: CONFIG.compleanno.attivazione.titolo });
    await wait(reducedMotion() ? 0 : 3200);
    document.body.classList.remove("is-activating");
    s?.boost(1.15);
    setTimeout(() => s?.sparkle(0), 9000);
  }

  async function playMidnight({ live }) {
    await midnight.play({ live });
    scheduleNextShow(getNow());
  }

  return {
    /** Chiamato al primo avvio e a ogni cambio di fase. */
    setPhase(p, { initial = false } = {}) {
      const prev = phase;
      phase = p;
      applyLook(p);
      applyDaylight(getNow());
      onModeChange?.(p);
      messages.stop();

      // al primo avvio gli eventi aspettano che la scena 3D sia pronta, poi lasciano finire l'ingresso
      const later = (fn, ms) => ready.then(() => setTimeout(fn, ms));

      if (p === "vigilia") {
        if (!store.get(FLAGS.activation)) later(activation, initial ? 2200 : 200);
        messages.start(CONFIG.compleanno.messaggiVigilia, { first: 240, min: 600, max: 1100 });
      }
      if (p === "compleanno") {
        store.set(FLAGS.activation, "1");
        const seen = store.get(FLAGS.midnight);
        if (!initial && prev === "vigilia") playMidnight({ live: true });
        else if (!seen) later(() => { if (!store.get(FLAGS.midnight)) playMidnight({ live: false }); }, 2000);
        messages.start(CONFIG.compleanno.messaggi, { first: seen ? 50 : 120, min: 200, max: 460 });
      }
      if (!isBirthdayPhase(p) && isBirthdayPhase(prev)) {
        // la festa rientra piano
        scene()?.sparkle(0);
        scene()?.fireworks?.clear();
      }
      scheduleNextShow(getNow());
    },

    /** Ogni secondo. */
    tick(now) {
      const s = scene();
      const p = zonedParts(now);
      applyDaylight(now);

      // ultimi 10 secondi prima della mezzanotte
      if (phase === "vigilia") {
        const left = Math.ceil((T.mezzanotte - now) / 1000);
        if (left <= 10 && left >= 1 && !isBusy()) midnight.countdown(left);
      }

      // scintillio della torre: allo scoccare dell'ora (ogni 15' il 12, ogni 30' l'11) per 60s
      const every = phase === "compleanno" ? 15 : phase === "vigilia" ? 30 : 60;
      const slot = Math.floor((p.hour * 60 + p.minute) / every);
      if (p.minute % every === 0 && p.second < 2 && slot !== lastSparkleSlot && !midnight.playing) {
        lastSparkleSlot = slot;
        s?.sparkle(1);
        sparkleOffAt = now + 60000;
      }
      if (sparkleOffAt && now > sparkleOffAt && !midnight.playing) {
        sparkleOffAt = 0;
        s?.sparkle(0);
      }

      if (!isBirthdayPhase(phase) || reducedMotion() || document.hidden || midnight.playing) return;
      const fw = s?.fireworks;
      if (!fw) return;

      // il 12, dalle 00:00:00 a mezzanotte: fuochi continui, un razzo ogni pochi secondi
      if (phase === "compleanno") {
        if (p.minute === 0 && p.second < 3 && p.hour !== lastHourShown && p.hour !== 0) {
          lastHourShown = p.hour;
          fw.salvo(10, 14, { festive: true }); // allo scoccare di ogni ora una raffica più ricca
          nextShot = now + 15000;
        }
        if (now >= nextShot) {
          fw.launch({ festive: true });
          if (Math.random() < 0.3) fw.launch({ festive: true }, 0.4 + Math.random() * 0.8);
          nextShot = now + 1800 + Math.random() * 3200;
        }
        return;
      }
      if (isBusy()) return;

      // vigilia: raffiche occasionali
      if (now >= nextShow) {
        const n = phase === "compleanno" ? 3 + Math.floor(Math.random() * 4) : 2 + Math.floor(Math.random() * 2);
        fw.salvo(n, n * 1.6, { festive: true });
        scheduleNextShow(now);
      }
    },

    /** Riapplica luci e modalità della fase corrente (es. quando la scena 3D finisce di caricarsi). */
    refreshLook() { if (phase) { applyLook(phase); applyDaylight(getNow()); } },

    replayMidnight() { if (!midnight.playing) playMidnight({ live: false }); },
    get phase() { return phase; },
  };
}
