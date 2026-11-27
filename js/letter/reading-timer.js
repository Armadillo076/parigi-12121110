/*
 * Il tempo di lettura: ogni apertura dura al massimo N secondi.
 *
 * Non è un contatore che si decrementa: all'avvio si memorizza l'istante di apertura e il tempo
 * rimasto si ricalcola ogni volta. Si usano due orologi insieme e vale quello più avanti:
 *   - Date.now(): avanza anche mentre il telefono è in standby o la scheda è sospesa;
 *   - performance.now(): non si lascia ingannare se qualcuno sposta indietro l'ora del dispositivo.
 * Al ritorno sulla scheda il controllo è immediato. Niente viene salvato nello storage:
 * ricaricare la pagina chiude la lettera.
 */
export function createReadingTimer({ seconds, onTick, onExpire }) {
  const duration = seconds * 1000;
  let startWall = 0;
  let startPerf = 0;
  let interval = 0;
  let running = false;

  const elapsed = () => Math.max(Date.now() - startWall, performance.now() - startPerf);

  function check() {
    if (!running) return;
    const left = Math.max(0, duration - elapsed());
    onTick?.(left, duration);
    if (left <= 0) {
      stop();
      onExpire?.();
    }
  }

  function onVisibility() { if (!document.hidden) check(); }

  function stop() {
    running = false;
    clearInterval(interval);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("focus", check);
    window.removeEventListener("pageshow", check);
  }

  return {
    start() {
      stop();
      startWall = Date.now();
      startPerf = performance.now();
      running = true;
      interval = setInterval(check, 250);
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("focus", check);
      window.addEventListener("pageshow", check);
      check();
    },
    stop,
    get running() { return running; },
    remaining() { return running ? Math.max(0, duration - elapsed()) : 0; },
  };
}
