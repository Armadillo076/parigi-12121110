/*
 * Le fasi del sito, calcolate da un solo istante.
 *
 *   prima       → prima delle 00:00 dell'11/12           countdown alla partenza
 *   vigilia     → 11/12 00:00 – 11/12 23:59:59           modalità compleanno "notturna", countdown alla mezzanotte
 *   compleanno  → 12/12 00:00 – 12/12 23:59:59           festa piena
 *   parigi      → 13/12 – 14/12                          ancora in viaggio
 *   dopo        → dal 15/12
 */
import { CONFIG } from "../config.js";
import { zonedToInstant, localDateString, zonedParts } from "../utils/time.js";

export const T = {
  partenza: zonedToInstant(CONFIG.viaggio.partenza),
  inizio: zonedToInstant(CONFIG.compleanno.inizio),
  mezzanotte: zonedToInstant(CONFIG.compleanno.mezzanotte),
  fine: zonedToInstant(CONFIG.compleanno.fine),
};

export function phaseAt(ts) {
  if (ts < T.inizio) return "prima";
  if (ts < T.mezzanotte) return "vigilia";
  if (ts < T.fine) return "compleanno";
  if (localDateString(ts) <= CONFIG.viaggio.al) return "parigi";
  return "dopo";
}

export const isBirthdayPhase = (phase) => phase === "vigilia" || phase === "compleanno";

/*
 * Luce del giorno a Parigi a metà dicembre (alba ~8:40, tramonto ~16:55).
 * day: 0 notte → 1 pieno giorno. golden: luce calda attorno ad alba e tramonto.
 */
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (center, width, x) => Math.max(0, 1 - Math.abs(x - center) / width);

export function daylightAt(ts) {
  const p = zonedParts(ts);
  const m = p.hour * 60 + p.minute + p.second / 60;
  const day = smooth(8 * 60 + 5, 9 * 60 + 25, m) * (1 - smooth(16 * 60 + 15, 17 * 60 + 35, m));
  const golden = Math.max(bell(8 * 60 + 40, 55, m), bell(16 * 60 + 45, 60, m));
  return { day, golden: golden * golden };
}
