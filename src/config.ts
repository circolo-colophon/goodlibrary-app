export const CONFIG = {
  /**
   * Il modello con cui l'app legge le foto. Per cambiarlo basta questa riga: `v5-latin`, oppure
   * `v6-tiny`, la riserva più leggera. Quello non scelto si scarica solo da `#/prova-ocr`.
   */
  modelloOcr: 'v5-latin',
  organizzazione: 'circolo-colophon',
  repositoryDati: 'goodlibrary',
  /** Resta `prova` anche sul sito pubblicato: si passa a `main` solo nel piano 8. */
  ramoDati: 'prova',
} as const;
