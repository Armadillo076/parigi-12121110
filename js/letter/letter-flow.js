/*
 * La regia della lettera: busta → (data) → codice → apertura → 10 minuti → richiusura.
 *
 *   Prima del 12/12/2026 00:00 (Roma)  la busta si tocca ma non si apre: lucchetto, messaggio,
 *                                       countdown allo sblocco. Il campo del codice non compare.
 *   Dal 12/12/2026 00:00 in poi        "qui serve un codice!" → solo `maracas1112` (case-sensitive).
 *   Codice giusto                       sequenza cinematografica, poi la lettera è leggibile e parte
 *                                       il tempo di lettura (10 minuti).
 *   Tempo scaduto / chiusura manuale    l'inchiostro svanisce (se scaduto), il foglio torna nella busta,
 *                                       la busta si richiude e si risigilla. Per riaprire: di nuovo il codice.
 *
 * Nessuno stato di "lettera aperta" o "codice già inserito" viene salvato: ricaricare la pagina,
 * chiudere la scheda o tornare un altro giorno fa sempre ripartire dalla busta sigillata.
 */
import { CONFIG } from "../config.js";
import { reducedMotion } from "../utils/dom.js";
import { isLetterUnlocked, formatUntilUnlock } from "./date-logic.js";
import { loadLetterText } from "./content.js";
import { createReadingTimer } from "./reading-timer.js";

export function createLetterFlow({ envelope, codeDialog, reader, getNow, getRoomFx, getScene, isBlocked, onReadingChange }) {
  let state = "sealed"; // sealed | access | opening | reading | closing

  const timer = createReadingTimer({
    seconds: CONFIG.lettera.durataLetturaSecondi,
    onTick: (left, total) => reader.setTime(left, total),
    onExpire: () => close({ expired: true }),
  });

  function onEnvelope() {
    if (state !== "sealed" || isBlocked?.()) return;
    const now = getNow();
    if (!isLetterUnlocked(now)) {
      envelope.locked(CONFIG.busta.bloccata, "lock", {
        heart: true,
        until: () => `${CONFIG.busta.sbloccoTra} ${formatUntilUnlock(getNow())}`,
      });
      return;
    }
    state = "access";
    envelope.clearStatus();
    codeDialog.open(envelope.button);
  }

  async function onCode(value) {
    if (state !== "access") return;
    // Controllo anche qui la data: l'interfaccia non deve permettere scorciatoie.
    if (!isLetterUnlocked(getNow())) { codeDialog.close(); return; }
    // Case-sensitive ed esatto. Si ignorano solo gli spazi ai lati, che le tastiere dei telefoni
    // a volte aggiungono da sole: "maracas1112 " vale, "Maracas1112" o "maracas" no.
    if (value.trim() !== CONFIG.lettera.codice) {
      codeDialog.error(CONFIG.codice.sbagliato);
      return;
    }
    state = "opening";
    const textPromise = loadLetterText();
    await codeDialog.success();
    const r = codeDialog.panelRect();
    getRoomFx?.()?.burst(r.left + r.width / 2, r.top + r.height * 0.3, { count: 90, speed: 2.8, life: 1.6 });
    await codeDialog.close({ restoreFocus: false });
    await open(await textPromise);
  }

  async function open(text) {
    onReadingChange?.(true);
    getScene?.()?.boost(1.45);
    const rect = await envelope.open();
    if (!reducedMotion()) {
      const s = envelope.button.getBoundingClientRect();
      getRoomFx?.()?.burst(s.left + s.width / 2, s.top + s.height * 0.3, { count: 70, speed: 2, life: 1.8 });
      getRoomFx?.()?.heartRise(2);
    }
    state = "reading";
    // il tempo parte quando la lettera è sbloccata e sta per diventare leggibile
    timer.start();
    await reader.open(text, rect);
  }

  async function close({ expired = false } = {}) {
    if (state !== "reading") return;
    state = "closing";
    timer.stop();
    await reader.close({ toRect: envelope.sheetRect(), expired });
    await envelope.reseal();
    onReadingChange?.(false);
    state = "sealed";
    envelope.button.focus({ preventScroll: true });
  }

  return {
    onEnvelope,
    onCode,
    /** Il pannello del codice è stato chiuso senza codice giusto. */
    onAccessClosed() { if (state === "access") state = "sealed"; },
    /** Chiusura manuale (pulsante, Esc). */
    requestClose() { close({ expired: false }); },
    get state() { return state; },
    get reading() { return state !== "sealed" && state !== "access"; },
  };
}
