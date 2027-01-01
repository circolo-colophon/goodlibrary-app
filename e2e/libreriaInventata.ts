import type { Page } from '@playwright/test';
import { CONFIG } from '../src/config';
import type { Amicizie, Citazione, Lettura, Libro } from '../src/dominio/schemi';
import type { Sito } from './sito';

// Libri inventati scritti direttamente nell'archivio, come se ci fossero già da tempo.

export type LibroFinto = Partial<Libro> & {
  id: string;
  titolo: string;
  lettura?: Partial<Lettura>;
  /** Quella di Bea. Come per gli altri, se il libro non è suo ne ha una copia: `idCopia`. */
  diBea?: Partial<Lettura>;
  /** Le letture di altri ancora, per login. */
  di?: Record<string, Partial<Lettura>>;
  /** Le mie citazioni da questo libro, dalla più vecchia. */
  citazioni?: Partial<Citazione>[];
  /** Quelle di Bea, che ha lo stesso libro: serve anche `diBea`. */
  citazioniDiBea?: Partial<Citazione>[];
  /** Colore della copertina; con due colori il secondo occupa la fascia in basso. */
  foto?: [string, string?];
  /** La copertina è solo su GitHub, con questo SHA: qui non è mai stata scaricata. */
  soloLi?: string;
};

export const LOGIN = 'anna';

/** L'id della copia che `utente` ha fatto di un libro. */
export const idCopia = (id: string, utente: string) =>
  id.slice(0, -6) + utente.slice(0, 6).padEnd(6, '0');

/** Un libro per stato, con e senza foto, e titoli difficili da far stare nei disegni. */
export const LIBRI: LibroFinto[] = [
  {
    id: 'verdi-il-faro-di-carta-aaaaaa',
    titolo: 'Il faro di carta',
    autori: ['Anna Verdi'],
    editore: 'Edizioni del Molo',
    annoEdizione: 1994,
    pagine: 320,
    foto: ['#b3281e', '#f1e0b0'],
    lettura: { stato: 'in-lettura', inizio: '2026-01-02' },
  },
  {
    id: 'cadorin-quello-che-resta-bbbbbb',
    titolo: 'Quello che resta della neve',
    autori: ['Nives Cadorin'],
    editore: 'Carta Bianca',
    foto: ['#fbfaf5', '#22405e'],
    lettura: { stato: 'letto', voto: 4.5, fine: '2025-06-01' },
  },
  {
    id: 'dvorak-parola-cccccc',
    titolo: 'Precipitevolissimevolmente',
    autori: ['Šárka Dvořák', 'Łucja Nowak'],
    lettura: { stato: 'letto', voto: 3 },
  },
  {
    id: 'moro-lunga-storia-dddddd',
    titolo: 'Storia vera e verosimile di un faro costruito interamente con la carta',
    autori: ['Ada Moro'],
    lettura: { stato: 'da-leggere' },
  },
  { id: 'senza-autore-eeeeee', titolo: 'Mare', foto: ['#1d5c63', '#e6b422'] },
];

/**
 * Riempie l'archivio e apre l'app su `rotta`. L'utente risulta collegato ma senza rete: così le
 * letture sono le sue e nulla può partire verso GitHub.
 */
export async function apriLibreria(
  pagina: Page,
  sito: Sito,
  libri: LibroFinto[],
  {
    rotta = '#/libri',
    collegato = true,
    amici = { bea: 'Bea' },
    amicizie = {},
    emblemi = {},
    obiettivi = {},
    pagine = {},
    gestisce = null,
    scadenza = null,
    avvisoLetto = true,
    invitoAnno = false,
    promemoria = false,
    effetti = false,
  }: {
    rotta?: string;
    collegato?: boolean;
    /** Login e nome di chi altro usa la libreria; `{}` per essere soli. */
    amici?: Record<string, string>;
    /** Che cosa ha deciso ognuno, per login. Chi non c'è è amico di tutti quelli come lui. */
    amicizie?: Record<string, Amicizie>;
    /** L'emblema di ognuno, per login, com'è scritto nel profilo. */
    emblemi?: Record<string, unknown>;
    /** Gli obiettivi di lettura di ognuno, per login: `{ anna: { 2026: 24 } }`. */
    obiettivi?: Record<string, unknown>;
    /** Ciò che ognuno ha messo nella sua pagina, per login, com'è scritto nel profilo. */
    pagine?: Record<string, { cinque?: unknown; exlibris?: unknown }>;
    /** Chi amministra il circolo. */
    gestisce?: string | null;
    /** Quando scade il token; `undefined` non si può: vedi `scadenza.spec.ts`. */
    scadenza?: string | null;
    /** Se su iPhone si è già letto che l'app non è installata: in WebKit occuperebbe la Libreria. */
    avvisoLetto?: boolean;
    /**
     * Se tra dicembre e gennaio può comparire l'invito a guardare il proprio anno. Di solito no: i
     * test cambierebbero esito secondo il giorno in cui girano.
     */
    invitoAnno?: boolean;
    /** Se in Libreria può comparire il promemoria per installare l'app. */
    promemoria?: boolean;
    /** Se dietro la Libreria possono passare neve, petali, lucciole o foglie, secondo il giorno. */
    effetti?: boolean;
  } = {},
) {
  if (effetti) sito.conEffetti();
  await pagina.context().route('https://api.github.com/**', (r) => r.abort('internetdisconnected'));
  // La prima apertura crea le tabelle.
  await pagina.goto(`${sito.url}#/impostazioni`);
  await pagina.getByText('Informazioni tecniche').waitFor();
  await pagina
    .locator('.indicatore')
    .getByText('Non collegato')
    .or(pagina.getByText('Senza rete'))
    .first()
    .waitFor();
  await pagina.evaluate(
    async ({
      ramo,
      libri,
      collegato,
      login,
      amici,
      amicizie,
      emblemi,
      obiettivi,
      pagine,
      gestisce,
      scadenza,
      avvisoLetto,
      invitoAnno,
      promemoria,
    }) => {
      const attendi = <T>(richiesta: IDBRequest<T>) =>
        new Promise<T>((risolvi, rifiuta) => {
          richiesta.onsuccess = () => risolvi(richiesta.result);
          richiesta.onerror = () => rifiuta(richiesta.error);
        });
      const voce = (id: string, dati: unknown) => ({
        id,
        dati,
        base: null,
        modificato: false,
        cancellato: false,
      });
      const copertine = new Map<string, Uint8Array>();
      for (const { id, foto } of libri) {
        if (!foto) continue;
        const tela = document.createElement('canvas');
        tela.width = 400;
        tela.height = 600;
        const disegno = tela.getContext('2d');
        if (!disegno) throw new Error('canvas');
        disegno.fillStyle = foto[0];
        disegno.fillRect(0, 0, 400, 600);
        disegno.fillStyle = foto[1] ?? foto[0];
        disegno.fillRect(0, 450, 400, 150);
        const jpeg = await new Promise<Blob | null>((f) => tela.toBlob(f, 'image/jpeg', 0.9));
        if (!jpeg) throw new Error('jpeg');
        copertine.set(id, new Uint8Array(await jpeg.arrayBuffer()));
      }
      const db = await attendi(indexedDB.open('goodlibrary'));
      const t = db.transaction(
        ['libri', 'letture', 'citazioni', 'utenti', 'copertine', 'meta'],
        'readwrite',
      );
      let quante = 0;
      const cita = (utente: string, libroId: string, campi: Record<string, unknown>) => {
        const id = `01${String(quante++).padStart(24, '0')}`;
        const sua = { schema: 1, id, libroId, utente, testo: '', pagina: null, ...campi };
        t.objectStore('citazioni').put(voce(id, sua));
      };
      libri.forEach(
        ({ lettura, diBea, di, foto, soloLi, citazioni, citazioniDiBea, ...libro }, i) => {
          for (const una of citazioni ?? []) cita(login, libro.id, una);
          // Il primo dell'elenco è l'ultimo aggiunto.
          const creatoIl = new Date(Date.UTC(2026, 0, 1) - i * 86_400_000)
            .toISOString()
            .replace('.000', '');
          const dati = {
            schema: 1,
            creatoIl,
            modificatoIl: creatoIl,
            copertina: !!foto || !!soloLi,
            creatoDa: collegato ? login : null,
            ...libro,
          };
          t.objectStore('libri').put(voce(libro.id, dati));
          if (soloLi) {
            const base = { sha: soloLi };
            t.objectStore('copertine').put({ ...voce(libro.id, null), base });
          }
          for (const [utente, campi] of Object.entries({
            [login]: lettura,
            bea: diBea,
            ...di,
          })) {
            if (!campi) continue;
            let libroId = libro.id;
            if (utente !== (dati.creatoDa ?? login)) {
              libroId = libro.id.slice(0, -6) + utente.slice(0, 6).padEnd(6, '0');
              const copia = { ...dati, id: libroId, copiaDi: libro.id, creatoDa: utente };
              t.objectStore('libri').put(voce(libroId, copia));
              const immagine = copertine.get(libro.id);
              if (immagine) copertine.set(libroId, immagine);
            }
            const id = `01${String(quante++).padStart(24, '0')}`;
            const sua = { schema: 1, id, libroId, utente, stato: 'letto', ...campi };
            t.objectStore('letture').put(voce(sua.id, sua));
            if (utente === 'bea')
              for (const una of citazioniDiBea ?? []) cita(utente, libroId, una);
          }
        },
      );
      for (const [chi, nome] of Object.entries({ [login]: 'Anna', ...amici })) {
        const sue = amicizie[chi] ?? { diPrima: true, verso: {} };
        const emblema = emblemi[chi];
        const pagina = pagine[chi];
        const utente = {
          schema: 1,
          login: chi,
          nome,
          copie: [],
          amicizie: sue,
          emblema,
          ...pagina,
        };
        const suoi = obiettivi[chi];
        const dati = suoi === undefined ? utente : { ...utente, obiettivi: suoi };
        t.objectStore('utenti').put(voce(chi, dati));
      }
      for (const [id, dati] of copertine) t.objectStore('copertine').put(voce(id, dati));
      if (gestisce) {
        const dati = { versione: 1, servizio: 'circolo-bot', impronta: '0'.repeat(16), gestisce };
        const valore = {
          ramo,
          commit: '0',
          albero: '0',
          schema: 1,
          conSchema: true,
          scarti: [],
          circolo: { sha: '0', dati },
        };
        t.objectStore('meta').put({ id: 'sync', valore });
      }
      t.objectStore('meta').put({ id: 'avviso-safari', valore: avvisoLetto });
      if (!promemoria) {
        t.objectStore('meta').put({ id: 'installazione', valore: { chiuso: true } });
      }
      if (!invitoAnno) {
        const anno = new Date().getFullYear();
        const anni = { [anno]: { mai: true }, [anno - 1]: { mai: true } };
        t.objectStore('meta').put({ id: 'anno-in-libri', valore: { io: login, anni } });
      }
      if (collegato) {
        // `scadenza` nulla: altrimenti l'app la chiederebbe in ogni pagina.
        const token = `github_pat_${'x'.repeat(40)}`;
        const valore = { token, login, nome: 'Anna', scadenza };
        t.objectStore('meta').put({ id: 'accesso', valore });
      }
      await new Promise((fatto) => {
        t.oncomplete = fatto;
      });
      db.close();
    },
    {
      ramo: CONFIG.ramoDati,
      libri,
      collegato,
      login: LOGIN,
      amici,
      amicizie,
      emblemi,
      obiettivi,
      pagine,
      gestisce,
      scadenza,
      avvisoLetto,
      invitoAnno,
      promemoria,
    },
  );
  await pagina.goto(`${sito.url}${rotta}`);
  await pagina.reload();
}
