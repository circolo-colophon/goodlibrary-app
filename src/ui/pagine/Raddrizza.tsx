import { useEffect, useState } from 'react';
import type { CambioCopertina } from '../../archivio/archivio';
import { autoreCopertina, conCopertina, giaDritta, modificaLibro } from '../../dominio/crea';
import { FOTO_INTERA } from '../../dominio/prospettiva';
import type { Libro } from '../../dominio/schemi';
import { EditorCopertina } from '../copertina/EditorCopertina';
import { cercaBordi, ricavaCopertina } from '../copertina/elabora';
import { RITOCCO_INIZIALE, type Ritocco } from '../copertina/ritocco';
import { archivio, servizio, useSync } from '../dati';
import { indirizzoLibro } from '../rotte';
import { useBlob } from '../useBlob';
import '../copertina/raddrizza.css';

/** Sotto questa larghezza, ritagliata, una copertina si vede sgranata nella scheda. */
const LARGHEZZA_MINIMA = 300;

interface Voce {
  libro: Libro;
  prima: Blob;
  ritocco: Ritocco;
  /** `null` finché nessuno ha indicato gli angoli. */
  dopo: { jpeg: Blob; larghezza: number } | null;
  scelta: boolean;
  nota: string;
}
interface Saltata {
  libro: Libro;
  motivo: 'dritta' | 'altri' | 'assente';
}
interface Applicate {
  /** Il libro com'era, con le due immagini: serve per annullare. */
  voci: { libro: Libro; cambio: CambioCopertina }[];
  strette: Libro[];
  /** Cambiate da qualcun altro mentre si guardava la griglia. */
  intoccate: number;
}

/** L'ultima volta che si è applicato: si può annullare finché l'app resta aperta. */
let ultime: Applicate | null = null;

const inOrdine = new Intl.Collator('it').compare;
const messaggio = (problema: unknown) =>
  problema instanceof Error ? problema.message : 'Non riuscito.';
const quante = (n: number) => (n === 1 ? '1 copertina' : `${n} copertine`);

/** Cerca i bordi in una copertina salvata intera, e prepara quella raddrizzata. */
async function esamina(libro: Libro): Promise<Voce | null> {
  const prima = await servizio.copertina(libro.id).catch(() => null);
  if (!prima) return null;
  // Se è già dritta, cercando si troverebbe il bordo di un disegno.
  if (giaDritta(libro)) {
    const ritocco = { ...RITOCCO_INIZIALE, angoli: FOTO_INTERA };
    return { libro, prima, ritocco, dopo: null, scelta: false, nota: 'Tocca per sistemarla.' };
  }
  const bordi = await cercaBordi(prima).catch(() => null);
  const ritocco = { ...RITOCCO_INIZIALE, angoli: bordi?.angoli ?? null };
  if (!bordi) {
    const nota = 'Bordi non trovati: tocca per indicarli.';
    return { libro, prima, ritocco, dopo: null, scelta: false, nota };
  }
  return {
    libro,
    prima,
    ritocco,
    dopo: await ricavaCopertina(prima, ritocco),
    scelta: bordi.affidabile,
    nota: bordi.affidabile ? '' : 'Bordi dubbi: tocca per controllarli.',
  };
}

/** Raddrizza insieme le copertine salvate quando l'app conservava ancora la foto intera. */
export function Raddrizza() {
  const { login, fase } = useSync();
  const pronto = fase !== 'avvio';
  const [giro, setGiro] = useState(0);
  const [voci, setVoci] = useState<Voce[]>([]);
  const [saltate, setSaltate] = useState<Saltata[]>([]);
  const [cerco, setCerco] = useState<{ fatte: number; totali: number } | null>({
    fatte: 0,
    totali: 0,
  });
  const [aperta, setAperta] = useState<string | null>(null);
  const [applicate, setApplicate] = useState(ultime);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `giro` fa ricominciare la ricerca.
  useEffect(() => {
    if (!pronto) return;
    let attiva = true;
    const cerca = async () => {
      setCerco({ fatte: 0, totali: 0 });
      const { dati } = await archivio.elenca('libri');
      const libri = dati
        .filter(({ copertina }) => copertina)
        .sort((a, b) => inOrdine(a.titolo, b.titolo));
      const motivo = (libro: Libro): Saltata['motivo'] | null => {
        const autore = autoreCopertina(libro);
        if (giaDritta(libro)) return 'dritta';
        return autore !== null && autore !== login ? 'altri' : null;
      };
      const daSaltare = libri.flatMap((libro) => {
        const perche = motivo(libro);
        return perche ? [{ libro, motivo: perche }] : [];
      });
      const daVedere = libri.filter((libro) => !motivo(libro));
      const trovate: Voce[] = [];
      // Una alla volta: sul telefono aprire molte immagini insieme riempie la memoria.
      for (const [fatte, libro] of daVedere.entries()) {
        if (!attiva) return;
        setCerco({ fatte, totali: daVedere.length });
        const voce = await esamina(libro).catch(() => null);
        if (voce) trovate.push(voce);
        else daSaltare.push({ libro, motivo: 'assente' });
      }
      if (!attiva) return;
      setVoci(trovate);
      setSaltate(daSaltare);
      setCerco(null);
    };
    cerca().catch((problema) => {
      if (!attiva) return;
      setErrore(messaggio(problema));
      setCerco(null);
    });
    return () => {
      attiva = false;
    };
  }, [pronto, login, giro]);

  const cambia = (id: string, parte: Partial<Voce>) =>
    setVoci((v) => v.map((voce) => (voce.libro.id === id ? { ...voce, ...parte } : voce)));
  const prova = async (lavoro: () => Promise<void>) => {
    setOccupato(true);
    setErrore(null);
    try {
      await lavoro();
    } catch (problema) {
      setErrore(messaggio(problema));
    } finally {
      setOccupato(false);
    }
  };
  const ricorda = (nuove: Applicate | null) => {
    ultime = nuove;
    setApplicate(nuove);
  };

  const includi = ({ libro }: Saltata) =>
    void prova(async () => {
      const voce = await esamina(libro);
      if (!voce) throw new Error('L’immagine non è su questo dispositivo. Riprova con la rete.');
      setSaltate((s) => s.filter((altra) => altra.libro.id !== libro.id));
      setVoci((v) => [voce, ...v]);
    });

  const scelte = voci.filter(({ scelta, dopo }) => scelta && dopo);
  const applica = () =>
    void prova(async () => {
      const cambi = scelte.flatMap(({ libro, prima, dopo }) =>
        dopo ? [{ id: libro.id, da: prima, a: dopo.jpeg }] : [],
      );
      const prima = await archivio.cambiaCopertine(cambi, (l) => conCopertina(l, true, login));
      const riuscite = new Map(prima.map((libro) => [libro.id, libro]));
      ricorda({
        voci: cambi.flatMap((cambio) => {
          const libro = riuscite.get(cambio.id);
          return libro ? [{ libro, cambio }] : [];
        }),
        strette: scelte
          .filter(({ libro, dopo }) => riuscite.has(libro.id) && stretta(dopo))
          .map(({ libro }) => libro),
        intoccate: cambi.length - prima.length,
      });
      setVoci((v) => v.filter((voce) => !scelte.includes(voce)));
      window.scrollTo(0, 0);
    });
  const annulla = ({ voci: fatte }: Applicate) =>
    void prova(async () => {
      const comeErano = new Map(fatte.map(({ libro }) => [libro.id, libro]));
      const rimesse = await archivio.cambiaCopertine(
        fatte.map(({ cambio: { id, da, a } }) => ({ id, da: a, a: da })),
        (libro) => {
          const { copertinaDa, copertinaDritta } = comeErano.get(libro.id) ?? libro;
          return modificaLibro(libro, { copertinaDa, copertinaDritta }, login);
        },
      );
      ricorda(null);
      setGiro((g) => g + 1);
      if (rimesse.length < fatte.length) {
        throw new Error('Alcune copertine nel frattempo erano cambiate: quelle restano così.');
      }
    });

  const inEditor = voci.find(({ libro }) => libro.id === aperta);
  return (
    <>
      <p>
        Prima l’app salvava la foto intera, con il tavolo intorno. Qui le copertine si ritagliano
        sui bordi del libro. Tocca un’immagine per correggere gli angoli.
      </p>
      <div role="status">
        {applicate && (
          <Fatto applicate={applicate} occupato={occupato} annulla={() => annulla(applicate)} />
        )}
        {cerco && (
          <p>Cerco i bordi…{cerco.totali > 0 && ` ${cerco.fatte + 1} di ${cerco.totali}`}</p>
        )}
        {!cerco && !voci.length && <p>Non ci sono altre copertine da raddrizzare.</p>}
      </div>
      {!cerco && voci.length > 0 && (
        <>
          <ul className="confronti">
            {voci.map((voce) => (
              <Confronto
                key={voce.libro.id}
                voce={voce}
                apri={() => setAperta(voce.libro.id)}
                scegli={(scelta) => cambia(voce.libro.id, { scelta })}
              />
            ))}
          </ul>
          <div className="comandi">
            <div className="azioni">
              <button type="button" disabled={!scelte.length || occupato} onClick={applica}>
                {scelte.length ? `Applica a ${quante(scelte.length)}` : 'Nessuna scelta'}
              </button>
            </div>
          </div>
        </>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      {!cerco && <Saltate saltate={saltate} occupato={occupato} includi={includi} />}
      <p>
        <a href="#/impostazioni">Torna alle impostazioni</a>
      </p>
      {inEditor && (
        <EditorCopertina
          foto={inEditor.prima}
          iniziale={inEditor.ritocco}
          conferma="Usa questa"
          girabile
          usa={async (ritocco) => {
            const dopo = await ricavaCopertina(inEditor.prima, ritocco);
            cambia(inEditor.libro.id, { ritocco, dopo, scelta: true, nota: 'Sistemata da te.' });
            setAperta(null);
          }}
          escludi={() => {
            cambia(inEditor.libro.id, { scelta: false });
            setAperta(null);
          }}
          chiudi={() => setAperta(null)}
        />
      )}
    </>
  );
}

const stretta = (dopo: Voce['dopo']) => dopo !== null && dopo.larghezza < LARGHEZZA_MINIMA;

function Confronto({
  voce: { libro, prima, dopo, scelta, nota },
  apri,
  scegli,
}: {
  voce: Voce;
  apri: () => void;
  scegli: (scelta: boolean) => void;
}) {
  return (
    <li>
      <button
        type="button"
        className="confronto"
        aria-label={`Sistema gli angoli: ${libro.titolo}`}
        onClick={apri}
      >
        <Vista jpeg={prima} nome="Prima" />
        <Vista jpeg={dopo?.jpeg} nome="Dopo" />
      </button>
      <label className="opzione">
        <input
          type="checkbox"
          checked={scelta}
          disabled={!dopo}
          onChange={(evento) => scegli(evento.target.checked)}
        />
        <span>
          <strong>{libro.titolo}</strong>
          {nota && <small>{nota}</small>}
        </span>
      </label>
      {dopo && stretta(dopo) && (
        <p className="avviso-foto">
          Resta larga solo {dopo.larghezza} px: conviene rifare la foto.
        </p>
      )}
    </li>
  );
}

function Vista({ jpeg, nome }: { jpeg: Blob | undefined; nome: string }) {
  const indirizzo = useBlob(jpeg);
  return (
    <span>
      <small>{nome}</small>
      {indirizzo ? <img src={indirizzo} alt="" /> : <span className="vuota">?</span>}
    </span>
  );
}

function Fatto({
  applicate: { voci, strette, intoccate },
  occupato,
  annulla,
}: {
  applicate: Applicate;
  occupato: boolean;
  annulla: () => void;
}) {
  return (
    <section className="scheda">
      <p>
        <strong>
          {voci.length === 1 ? '1 copertina raddrizzata.' : `${voci.length} copertine raddrizzate.`}
        </strong>
        {intoccate > 0 && ` ${quante(intoccate)} nel frattempo era cambiata: non l’ho toccata.`}
      </p>
      {strette.length > 0 && (
        <>
          <p>Per queste conviene rifare la foto, da «Cambia immagine»:</p>
          <ul>
            {strette.map(({ id, titolo }) => (
              <li key={id}>
                <a href={indirizzoLibro(id)}>{titolo}</a>
              </li>
            ))}
          </ul>
        </>
      )}
      {voci.length > 0 && (
        <div className="azioni">
          <button type="button" className="secondario" disabled={occupato} onClick={annulla}>
            Annulla
          </button>
        </div>
      )}
      <p className="nota">Si può annullare finché non chiudi l’app.</p>
    </section>
  );
}

const MOTIVI: Record<Saltata['motivo'], string> = {
  dritta: 'Già raddrizzate',
  altri: 'Messe da altri',
  assente: 'Non ancora su questo dispositivo',
};

function Saltate({
  saltate,
  occupato,
  includi,
}: {
  saltate: Saltata[];
  occupato: boolean;
  includi: (saltata: Saltata) => void;
}) {
  if (!saltate.length) return null;
  return (
    <details className="scheda">
      <summary>{quante(saltate.length)} da parte</summary>
      <p className="nota">
        Non si toccano da sole. Le copertine sono in comune: cambiando quella messa da un amico,
        cambia per tutti.
      </p>
      {(Object.keys(MOTIVI) as Saltata['motivo'][]).map((motivo) => {
        const queste = saltate.filter((s) => s.motivo === motivo);
        if (!queste.length) return null;
        return (
          <section key={motivo}>
            <h2>{MOTIVI[motivo]}</h2>
            <ul className="da-includere">
              {queste.map((saltata) => (
                <li key={saltata.libro.id}>
                  <span>{saltata.libro.titolo}</span>
                  <button
                    type="button"
                    className="secondario"
                    aria-label={`Includi: ${saltata.libro.titolo}`}
                    disabled={occupato}
                    onClick={() => includi(saltata)}
                  >
                    Includi
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </details>
  );
}
