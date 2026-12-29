/** Valori scritti da vite.config.ts al momento della compilazione. */
declare const __VERSIONE__: string;
declare const __COMPILATO_IL__: string;

/** Da `public/aspetto.js`, caricato prima dell'app. */
interface Window {
  aspetto: {
    leggi(): 'vetrina' | 'scaffale';
    scegli(aspetto: 'vetrina' | 'scaffale'): void;
  };
}
