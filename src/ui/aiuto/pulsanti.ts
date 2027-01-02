/**
 * Le scritte dell'app citate nell'Aiuto, e il file da cui vengono. Se una cambia lì e non qui,
 * `aiuto.test.tsx` fallisce: chi legge deve trovare sullo schermo le stesse parole.
 */
export const SCRITTE = {
  // Aggiungere un libro
  salvaDopo: ['Salva e completa dopo', 'aggiungi/PassoFoto.tsx'],
  continua: ['Continua', 'aggiungi/PassoFoto.tsx'],
  rifai: ['Rifai', 'aggiungi/PassoFoto.tsx'],
  incollaTesto: ['Incolla il testo del colophon', 'aggiungi/PassoFoto.tsx'],
  doveLoMetto: ['Dove lo metto?', 'aggiungi/DoveLoMetto.tsx'],
  quantePagine: ['Quante pagine ha?', 'aggiungi/QuantePagine.tsx'],
  genere: ['Genere', 'generi/GeneriLibro.tsx'],
  nuovoGenere: ['+ Nuovo genere', 'generi/SceltaGeneri.tsx'],
  modificaDati: ['Modifica i dati', 'pagine/PaginaLibro.tsx'],
  unAltro: ['Aggiungi un altro', 'pagine/Aggiungi.tsx'],
  desideri: ['Lista dei desideri', 'libreria/testi.ts'],
  completa: ['Completa con le foto', 'libro/DaCompletare.tsx'],
  anchIo: ['Anch’io', 'amici/AnchIo.tsx'],
  // Le citazioni
  aggiungiCitazione: ['Aggiungi una citazione', 'citazioni/VaiACitazione.tsx'],
  riprendiCitazione: ['Riprendi la citazione', 'citazioni/VaiACitazione.tsx'],
  scriviAMano: ['Scrivi a mano', 'pagine/AggiungiCitazione.tsx'],
  scegliAltreRighe: ['Scegli altre righe', 'pagine/AggiungiCitazione.tsx'],
  rifaiPagina: ['Rifai la foto', 'pagine/AggiungiCitazione.tsx'],
  continuaLoStesso: ['Continua lo stesso', 'pagine/AggiungiCitazione.tsx'],
  spostaBordi: ['Sposta i bordi', 'pagine/AggiungiCitazione.tsx'],
  rileggiTraLinee: ['Rileggi tra queste linee', 'pagine/AggiungiCitazione.tsx'],
  schedaCitazioni: ['Citazioni', 'diario/Schede.tsx'],
  // L'emblema
  cambiaEmblema: ['Emblema', 'personale/LaTuaPagina.tsx'],
  aCaso: ['A caso', 'emblemi/SceltaEmblema.tsx'],
  leIniziali: ['Le iniziali', 'emblemi/SceltaEmblema.tsx'],
  haiLetto: ['L’hai letto', 'emblemi/SceltaEmblema.tsx'],
  // La tua pagina
  laTuaPagina: ['La tua pagina', 'personale/LaMiaScheda.tsx'],
  cambiaNome: ['Nome', 'personale/LaTuaPagina.tsx'],
  scegliCinque: ['Cinque libri', 'personale/LaTuaPagina.tsx'],
  exlibris: ['Ex libris', 'personale/LaTuaPagina.tsx'],
  mostraExlibris: ['Mostralo nella tua pagina', 'personale/SceltaExLibris.tsx'],
  // L'aspetto
  aspetto: ['Aspetto e colori', 'pagine/Impostazioni.tsx'],
  colore: ['Colore', 'pagine/Impostazioni.tsx'],
  effetti: ['Effetti di stagione', 'pagine/Impostazioni.tsx'],
  // Il tuo anno in libri
  nascondi: ['Nascondi', 'pagine/Anno.tsx'],
  scarica: ['Scarica', 'Condividi.tsx'],
  nonQuestAnno: ['Non quest’anno', 'anno/InvitoAnno.tsx'],
  // L'obiettivo dell'anno
  fissaObiettivo: ['Fissa un obiettivo per il', 'diario/Obiettivo.tsx'],
  apriAnno: ['Apri il', 'diario/Obiettivo.tsx'],
  cambiaObiettivo: ['Cambia', 'diario/Obiettivo.tsx'],
  togliObiettivo: ['Togli l’obiettivo', 'diario/Obiettivo.tsx'],
  // Goodreads
  importa: ['Importa da Goodreads', 'latua/LaTuaLibreria.tsx'],
  daGuardare: ['Da guardare', 'pagine/Importa.tsx'],
  completaDate: ['Completa le date', 'importa/Gruppi.tsx'],
  annullaImporta: ['Annulla l’importazione', 'importa/AnnullaImportazione.tsx'],
  // Copie e cancellazione
  salvaCopia: ['Salva una copia (.zip)', 'latua/SalvaCopia.tsx'],
  ripristina: ['Ripristina da una copia', 'latua/Ripristina.tsx'],
  cancella: ['Cancella la mia libreria', 'latua/Cancella.tsx'],
  // Dispositivi
  mioInvito: ['Mostra il mio invito', 'inviti/AltroDispositivo.tsx'],
  copiaLink: ['Copia il link', 'inviti/AltroDispositivo.tsx'],
  installa: ['Installa l’app', 'installa/Installa.tsx'],
  condividi: ['Condividi', 'installa/PassoCondividi.tsx'],
  schermataHome: ['Aggiungi alla schermata Home', 'installa/PassoCondividi.tsx'],
  // Libri che stanno per sparire
  nonSonoStatoIo: ['Non sono stato io, tieni i miei libri', 'pagine/LibriSpariti.tsx'],
  rimetti: ['Rimetti i miei libri nel circolo', 'pagine/LibriSpariti.tsx'],
  // Le scritte in alto
  aggiornato: ['Aggiornato', 'IndicatoreSync.tsx'],
  aggiorno: ['Aggiorno…', 'IndicatoreSync.tsx'],
  daInviare: ['modifiche da inviare', 'IndicatoreSync.tsx'],
  senzaRete: ['Senza rete', 'IndicatoreSync.tsx'],
  nonCollegato: ['Non collegato', 'IndicatoreSync.tsx'],
  errore: ['Errore', 'IndicatoreSync.tsx'],
  scelte: ['scelte da fare', 'IndicatoreSync.tsx'],
  controlla: ['Controlla i tuoi libri', 'IndicatoreSync.tsx'],
  fermo: ['Aggiornamento fermo', 'IndicatoreSync.tsx'],
  riprendo: ['Riprendo alle', 'IndicatoreSync.tsx'],
  nonRiesco: ['Non riesco ad aggiornare', 'IndicatoreSync.tsx'],
  tokenDaCambiare: ['Token da cambiare', 'IndicatoreSync.tsx'],
  chiaveDaRinnovare: ['Chiave da rinnovare', 'IndicatoreSync.tsx'],
  cambiaToken: ['Cambia token', 'pagine/TuoToken.tsx'],
  // Per chi gestisce
  invita: ['Invita una persona', 'pagine/Amici.tsx'],
  preparaInvito: ['Prepara l’invito', 'pagine/Inviti.tsx'],
  mandaLink: ['Manda un link', 'pagine/Inviti.tsx'],
  rimuovi: ['Rimuovi dal circolo', 'pagine/Inviti.tsx'],
  riammetti: ['Riammetti', 'pagine/Inviti.tsx'],
  rinnova: ['Rinnova la chiave', 'pagine/Inviti.tsx'],
  preparaChiave: ['Prepara la chiave', 'pagine/Inviti.tsx'],
  nuovaUsala: ['È nuova: usala', 'inviti/ModuloChiave.tsx'],
} as const satisfies Record<string, readonly [testo: string, file: string]>;

export type Scritta = keyof typeof SCRITTE;
