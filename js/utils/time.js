/*
 * Tempo affidabile, sempre ragionato nel fuso Europe/Rome.
 *
 * - L'ora di riferimento arriva dall'header `Date` del server (GitHub Pages), non dall'orologio
 *   del telefono, che potrebbe essere sbagliato. Se il server non risponde si ripiega sul dispositivo.
 * - Tra una sincronizzazione e l'altra il tempo avanza con performance.now(), che è monotono:
 *   cambiare l'ora del telefono non sposta gli eventi.
 * - Si risincronizza quando la pagina torna visibile (es. telefono sbloccato dopo ore) e ogni 15 minuti.
 * - Per i test, solo in locale: ?ora=2026-12-11T23:59:50 simula quell'istante (ora italiana) e lo fa scorrere.
 */
import { CONFIG } from "../config.js";

const TZ = CONFIG.fuso;
const formatters = new Map();

function formatter(tz) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }));
  }
  return formatters.get(tz);
}

/** Componenti di data/ora di un istante nel fuso dato. */
export function zonedParts(ts, tz = TZ) {
  const o = {};
  for (const p of formatter(tz).formatToParts(new Date(ts))) {
    if (p.type !== "literal") o[p.type] = Number(p.value);
  }
  if (o.hour === 24) o.hour = 0;
  return o;
}

function offsetAt(ts, tz) {
  const p = zonedParts(ts, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/** "2026-12-11 00:00:00" (ora locale del fuso) → timestamp UTC in ms. Gestisce l'ora legale. */
export function zonedToInstant(str, tz = TZ) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(str.trim());
  if (!m) throw new Error("Data non valida: " + str);
  const [y, mo, d, h = 0, mi = 0, s = 0] = m.slice(1).map((v) => Number(v || 0));
  const wall = Date.UTC(y, mo - 1, d, h, mi, s);
  let guess = wall;
  for (let i = 0; i < 3; i++) guess = wall - offsetAt(guess, tz);
  return guess;
}

/* ---------------- Orologio ---------------- */

const params = new URLSearchParams(location.search);
// La simulazione funziona solo in locale: sul sito pubblico ?ora=... viene ignorato,
// così nessuno può "spostarsi" al 12 dicembre e aprire la lettera prima del tempo.
const isLocal = ["localhost", "127.0.0.1", ""].includes(location.hostname);
const simulated = isLocal ? params.get("ora") : null;

let mode = "device"; // "device" | "server" | "simulated"
let baseTs = Date.now();
let basePerf = performance.now();
const listeners = new Set();

if (simulated) {
  try {
    baseTs = zonedToInstant(simulated);
    mode = "simulated";
  } catch (e) {
    console.warn(e);
  }
}

export const clock = {
  now() {
    if (mode === "device") return Date.now();
    return baseTs + (performance.now() - basePerf);
  },
  get mode() { return mode; },
  /** Avvisato quando una sincronizzazione sposta l'ora in modo significativo. */
  onJump(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

async function sync() {
  if (mode === "simulated") return;
  try {
    const t0 = performance.now();
    const r = await fetch(location.href.split("#")[0], { method: "HEAD", cache: "no-store" });
    const t1 = performance.now();
    const header = r.headers.get("Date");
    if (!header) return;
    // L'header ha precisione al secondo (troncata): +500ms in media, + metà del round trip.
    const server = new Date(header).getTime() + 500 + (t1 - t0) / 2;
    if (!Number.isFinite(server)) return;
    const before = clock.now();
    baseTs = server;
    basePerf = t1;
    mode = "server";
    if (Math.abs(clock.now() - before) > 2000) listeners.forEach((fn) => fn());
  } catch (e) {
    /* offline o file:// → si resta sull'ora del dispositivo */
  }
}

export const clockReady = sync();

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) sync();
});
setInterval(sync, 15 * 60 * 1000);

/* ---------------- Utility per il countdown ---------------- */

export function splitDuration(ms) {
  // per eccesso: "00:00:00" compare esattamente all'istante dell'evento, non un secondo prima
  const total = Math.max(0, Math.ceil(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    total,
  };
}

/** "2026-12-14" nel fuso → data di calendario in quel giorno? */
export function localDateString(ts, tz = TZ) {
  const p = zonedParts(ts, tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}
