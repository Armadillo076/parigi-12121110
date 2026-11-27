/*
 * Livello di qualità degli effetti. Tutto ciò che costa GPU (pixel ratio, particelle, cuori)
 * legge da qui, così su un telefono modesto la scena resta fluida.
 * Forzabile per i test con ?qualita=alta|media|bassa.
 */
import { reducedMotion } from "./dom.js";

const coarse = window.matchMedia("(pointer: coarse)").matches;
const small = Math.min(window.innerWidth, window.innerHeight) < 760;
const cores = navigator.hardwareConcurrency || 4;
const memory = navigator.deviceMemory || 4;

function detectTier() {
  const forced = new URLSearchParams(location.search).get("qualita");
  if (forced === "alta") return "high";
  if (forced === "media") return "medium";
  if (forced === "bassa") return "low";
  if (coarse || small) return cores <= 4 || memory <= 3 ? "low" : "medium";
  return cores <= 2 ? "medium" : "high";
}

const PRESETS = {
  high:   { dpr: 2,    stars: 900, city: 5200, sparks: 7000, hearts: 3, heartsParty: 5, dust: 130, clouds: true },
  medium: { dpr: 1.6,  stars: 650, city: 3200, sparks: 4200, hearts: 2, heartsParty: 4, dust: 80,  clouds: true },
  low:    { dpr: 1.15, stars: 380, city: 1800, sparks: 2200, hearts: 1, heartsParty: 3, dust: 40,  clouds: false },
};

export const tier = detectTier();
export const quality = { ...PRESETS[tier], tier, coarse, reduced: reducedMotion() };

export function pixelRatio(cap = quality.dpr) {
  return Math.min(window.devicePixelRatio || 1, cap);
}

export function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch (e) {
    return false;
  }
}
