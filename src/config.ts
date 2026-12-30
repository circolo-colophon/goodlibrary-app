/**
 * Il ramo con i dati veri, che usa solo il sito pubblicato. Fino al piano 8 era `prova`: quel nome non
 * si riusa, perché una versione vecchia dell'app lo cerca ancora.
 */
const RAMO_DEL_SITO = 'main';
/** Il ramo di sviluppo e prove, con soli dati inventati. */
const RAMO_DELLE_PROVE = 'test';

export const CONFIG = {
  /**
   * Il modello con cui l'app legge le foto. Per cambiarlo basta questa riga: `v5-latin`, oppure
   * `v6-tiny`, la riserva più leggera. Quello non scelto si scarica solo da `#/prova-ocr`.
   */
  modelloOcr: 'v5-latin',
  organizzazione: 'circolo-colophon',
  repositoryDati: 'goodlibrary',
  /** `__DATI_VERI__` è vero solo nella compilazione di `pubblica.yml`: vedi `vite.config.ts`. */
  ramoDati:
    typeof __DATI_VERI__ !== 'undefined' && __DATI_VERI__ ? RAMO_DEL_SITO : RAMO_DELLE_PROVE,
} as const;
