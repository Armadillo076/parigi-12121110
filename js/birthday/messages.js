/*
 * Messaggi romantici occasionali. Regole:
 *  - rari: il primo dopo un po', poi a distanza di diversi minuti;
 *  - mai due uguali di fila e mai ripetuti finché non sono usciti tutti (ordine mescolato e
 *    ricordato tra un ricaricamento e l'altro);
 *  - mai mentre è aperto un dialog, la lettera o la sequenza di mezzanotte, mai a scheda nascosta.
 */
import { store } from "../utils/dom.js";

const KEY = "parigi-messaggi";

function shuffle(n, avoidFirst) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (n > 1 && a[0] === avoidFirst) [a[0], a[1]] = [a[1], a[0]];
  return a;
}

export function createMessageScheduler({ whisper, isBusy }) {
  let timer = 0;
  let list = [];
  let listKey = "";
  let gaps = [180, 420];

  function nextIndex() {
    let s;
    try { s = JSON.parse(store.get(KEY) || "null"); } catch (e) { s = null; }
    if (!s || s.key !== listKey || !Array.isArray(s.order) || s.order.length !== list.length) {
      s = { key: listKey, order: shuffle(list.length), i: 0, last: -1 };
    }
    if (s.i >= s.order.length) s = { key: listKey, order: shuffle(list.length, s.last), i: 0, last: s.last };
    const idx = s.order[s.i++];
    s.last = idx;
    store.set(KEY, JSON.stringify(s));
    return idx;
  }

  function schedule(seconds) {
    clearTimeout(timer);
    timer = setTimeout(fire, seconds * 1000);
  }

  async function fire() {
    if (document.hidden || isBusy() || whisper.busy) { schedule(25); return; }
    await whisper.show(list[nextIndex()]);
    schedule(gaps[0] + Math.random() * (gaps[1] - gaps[0]));
  }

  return {
    start(messages, { first = 60, min = 180, max = 420 } = {}) {
      list = messages;
      listKey = messages.join("|").length + ":" + messages.length;
      gaps = [min, max];
      schedule(first + Math.random() * first * 0.5);
    },
    stop() { clearTimeout(timer); },
  };
}
