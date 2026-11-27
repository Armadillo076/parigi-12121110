/*
 * Tutto ciò che si può voler cambiare senza toccare la logica: testi, date, codice.
 * Le date si intendono sempre nel fuso indicato in `fuso` (ora italiana / di Parigi).
 */
export const CONFIG = {
  fuso: "Europe/Rome",

  coppia: { lei: "Ambi", lui: "Federico" },

  viaggio: {
    // Il countdown punta a questo istante.
    partenza: "2026-12-11 00:00:00",
    dal: "2026-12-11",
    al: "2026-12-14",
  },

  biglietto: {
    da: "FCO",
    daCitta: "Roma Fiumicino",
    a: "ORY",
    aCitta: "Paris Orly",
    passeggeri: "Ambi & Federico",
    andata: "11 DIC",
    ritorno: "14 DIC",
    durata: "4 giorni",
    nota: "Il nostro primo viaggio insieme.",
  },

  lettera: {
    titolo: "I nostri primi giorni...",
    intestazione: "Parigi, 12 dicembre 2026",
    // Il testo arriva da lettera.json, che il workflow crea dal Secret LETTERA (mai nel repo).
    file: "lettera.json",
    // Se lettera.json non c'è ancora, la lettera mostra questo segnaposto.
    segnaposto: "Questa lettera è ancora un piccolo segreto... presto sarà pronta per te.",
    // Da questo istante (ora di Roma) la lettera si può aprire, per sempre.
    sblocco: "2026-12-12 00:00:00",
    // Case-sensitive: solo "maracas1112". Va reinserito a ogni apertura.
    codice: "maracas1112",
    // Ogni apertura dura al massimo questo tempo, poi la lettera si richiude da sola.
    durataLetturaSecondi: 600,
    timer: "La lettera si chiuderà tra",
  },

  codice: {
    titolo: "qui serve un codice!",
    sottotitolo: "Una piccola sorpresa ti aspetta...",
    segnaposto: "Inserisci il codice segreto",
    bottone: "Apri la lettera",
    sbagliato: "Mmh... questo non è il codice giusto.",
  },

  busta: {
    // Prima dello sblocco: la busta si tocca, ma non si apre
    bloccata: "Non ancora... il momento giusto deve ancora arrivare",
    sbloccoTra: "Si apre tra",
    suggerimento: "Tocca la lettera",
  },

  compleanno: {
    inizio: "2026-12-11 00:00:00",
    mezzanotte: "2026-12-12 00:00:00",
    // Esclusivo: la modalità finisce alle 23:59:59 del 12.
    fine: "2026-12-13 00:00:00",

    titoloRiga1: "Buon compleanno",
    nome: "Ambi",
    bannerVigilia: "La notte prima del tuo compleanno",
    bannerGiorno: "Buon compleanno, Ambi",

    attivazione: {
      titolo: "Si parte.",
      testo: "Parigi ci aspetta. E stanotte, a mezzanotte, succede qualcosa.",
    },

    messaggi: [
      "Oggi è tutto per te.",
      "La città più bella del mondo oggi ha una persona ancora più speciale.",
      "Buon compleanno, amore.",
      "Questo viaggio è solo l'inizio.",
      "Parigi ci aspetta.",
      "12 dicembre. Un giorno speciale, per una persona speciale.",
    ],
    messaggiVigilia: [
      "Parigi ci aspetta.",
      "Questo viaggio è solo l'inizio.",
    ],
  },

  countdown: {
    prima: "Alla partenza",
    primaNota: "11 dicembre · FCO → ORY",
    vigilia: "Al tuo compleanno",
    vigiliaNota: "Mezzanotte, 12 dicembre",
    giorno: "Oggi è il tuo giorno",
    giornoNota: "12 · XII · 2026",
    parigi: "Siamo a Parigi",
    parigiNota: "Fino al 14 dicembre",
    dopo: "Il primo viaggio è andato. Il prossimo?",
  },

  segreti: {
    cuore: "Le cose più belle non si rivelano tutte insieme.",
    chiave: "C'è qualcosa che potrai leggere soltanto quando avrai ciò che serve per aprirlo.",
  },
};
