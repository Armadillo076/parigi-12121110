/*
 * Quando la lettera si può aprire.
 *
 * Lo sblocco è un istante preciso — 12 dicembre 2026, 00:00:00, Europe/Rome — convertito in un
 * timestamp assoluto (gestendo fuso e ora legale), non una condizione sul giorno del mese.
 * Da quell'istante in poi la lettera resta apribile per sempre: il 13, a gennaio, negli anni dopo.
 *
 * L'ora "adesso" arriva dall'orologio del sito (ora del server, non del telefono): cambiare
 * l'ora del dispositivo non sblocca nulla.
 */
import { CONFIG } from "../config.js";
import { zonedToInstant, splitDuration } from "../utils/time.js";

export const UNLOCK_AT = zonedToInstant(CONFIG.lettera.sblocco, CONFIG.fuso);

/** true dal 12/12/2026 00:00:00 ora di Roma in poi. */
export function isLetterUnlocked(now) {
  return now >= UNLOCK_AT;
}

export function msUntilUnlock(now) {
  return Math.max(0, UNLOCK_AT - now);
}

/** "3g 04:12:33" oppure "04:12:33" nell'ultimo giorno. */
export function formatUntilUnlock(now) {
  const d = splitDuration(msUntilUnlock(now));
  const hms = [d.hours, d.minutes, d.seconds].map((n) => String(n).padStart(2, "0")).join(":");
  return d.days > 0 ? `${d.days}g ${hms}` : hms;
}
