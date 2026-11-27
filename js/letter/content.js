/*
 * Il contenuto della lettera.
 *
 * Il testo non è nel repository (è pubblico): il workflow di pubblicazione lo prende dal Secret
 * LETTERA e lo mette nel sito come lettera.json. Lo si legge così com'è, senza modificarlo.
 * Se il file mancasse, si mostra il segnaposto del CONFIG.
 */
import { CONFIG } from "../config.js";

let cache = null;

export async function loadLetterText() {
  if (cache) return cache;
  try {
    const r = await fetch(CONFIG.lettera.file, { cache: "no-store" });
    if (r.ok) {
      const j = await r.json();
      if (typeof j.testo === "string" && j.testo.trim()) cache = j.testo;
    }
  } catch (e) { /* non pubblicata: segnaposto */ }
  return cache || CONFIG.lettera.segnaposto;
}
