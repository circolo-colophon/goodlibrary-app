/** Valori scritti da vite.config.ts al momento della compilazione. */
declare const __VERSIONE__: string;
declare const __COMPILATO_IL__: string;
/** Se l'app deve usare i dati veri. Fuori da Vite, per esempio nei test di Playwright, non esiste. */
declare const __DATI_VERI__: boolean | undefined;

/** Da `public/aspetto.js`, caricato prima dell'app. */
interface Window {
  aspetto: {
    leggi(): 'vetrina' | 'scaffale';
    scegli(aspetto: 'vetrina' | 'scaffale'): void;
  };
}
