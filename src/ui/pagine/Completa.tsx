import { useEffect, useMemo, useRef, useState } from 'react';
import { modificaLibro } from '../../dominio/crea';
import type { Libro } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { daLeggere, TIPI_FOTO, testiDellaFonte } from '../aggiungi/bozza';
import { SessioneAttuale } from '../aggiungi/contesto';
import { IndirizziFoto, useIndirizzi } from '../aggiungi/immagini';
import { BarraSalva, Riga, useCampi, useLettura } from '../aggiungi/modulo';
import { PassoFoto } from '../aggiungi/PassoFoto';
import { Ritaglio } from '../aggiungi/Ritaglio';
import {
  type CampoScheda,
  type Confronto,
  componi,
  confrontaCon,
  correzioni,
  etichettaDi,
  inTesto,
  interpreta,
  raggruppa,
} from '../aggiungi/scheda';
import type { StatoSessione } from '../aggiungi/sessione';
import { BottoneConferma } from '../BottoneConferma';
import { completamento, useSessione } from '../dati';
import { autoriDi } from '../libreria/testi';
import { useFermoMentreSiPreme } from '../premuto';
import { indirizzoLibro } from '../rotte';
import { Testata } from '../Testata';
import { useVisibili } from '../visibili';
import { PaginaLibro } from './PaginaLibro';
import '../aggiungi/aggiungi.css';

const PAGINE_INTERNE = TIPI_FOTO.filter((tipo) => tipo !== 'copertina');

/** Aggiunge a un mio libro, salvato in fretta, ciò che dicono frontespizio e colophon. */
export function Completa({ id }: { id: string }) {
  const stato = useFermoMentreSiPreme(useSessione(completamento));
  const indirizzi = useIndirizzi(stato.immagini);
  const dati = useVisibili();
  const { fase, bozza, nonConservata } = stato;
  const libro = dati?.libri.find((l) => l.id === id && eMio(l, dati.io));
  const altro = bozza.libroId !== null && bozza.libroId !== id ? bozza.libroId : null;
  const titolo = libro?.titolo;

  useEffect(() => {
    void completamento.carica();
    return () => completamento.riposa();
  }, []);
  useEffect(() => {
    if (titolo) document.title = `Completa «${titolo}» - GoodLibrary`;
  }, [titolo]);
  const finito = fase === 'salvato';
  useEffect(() => {
    if (!finito) return;
    // La scheda chiede le pagine, se mancano, e chiude il completamento.
    // Tornando indietro non si deve ritrovare una pagina vuota.
    window.location.replace(indirizzoLibro(id));
  }, [finito, id]);

  const inizio = useRef<HTMLDivElement>(null);
  const precedente = useRef(bozza.passo);
  useEffect(() => {
    if (precedente.current === bozza.passo) return;
    precedente.current = bozza.passo;
    inizio.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [bozza.passo]);

  if (!dati || fase === 'carico' || finito) return null;
  // Di un altro, o che non c'è: la stessa pagina che si vedrebbe senza «completa».
  if (!libro) return <PaginaLibro id={id} />;
  const iniziata = bozza.iniziata !== null;
  return (
    <SessioneAttuale value={completamento}>
      <IndirizziFoto value={indirizzi}>
        <div className="pagina">
          <Testata titolo="Completa con le foto" aggiungi={false} />
          <div ref={inizio} tabIndex={-1} className="passo">
            <p>
              <strong>{libro.titolo}</strong>
              {autoriDi(libro) && `, ${autoriDi(libro)}`}.{' '}
              <a href={indirizzoLibro(id)}>Torna alla scheda</a>
            </p>
            {nonConservata && (
              <p role="alert" className="errore">
                La bozza non si riesce a conservare: se chiudi l’app ora si perde. Forse lo spazio
                su questo dispositivo è finito.
              </p>
            )}
            {altro && iniziata ? (
              <Interrotto
                altro={dati.libri.find((l) => l.id === altro && eMio(l, dati.io)) ?? null}
              />
            ) : (
              <Passi stato={stato} libro={libro} io={dati.io} />
            )}
            {iniziata && !altro && (
              <BottoneConferma
                domanda="Buttare via le foto fatte per completare questo libro?"
                conferma="Sì, ricomincia"
                esegui={() => void completamento.ricomincia()}
              >
                Ricomincia da capo
              </BottoneConferma>
            )}
          </div>
        </div>
      </IndirizziFoto>
    </SessioneAttuale>
  );
}

/** Si stava completando un altro libro: quelle foto non si buttano senza chiederlo. */
function Interrotto({ altro }: { altro: Libro | null }) {
  return (
    <>
      <p>
        {altro
          ? `Stavi completando «${altro.titolo}», e le sue foto sono ancora qui.`
          : 'Ci sono ancora le foto di un altro libro, che non è più tra i tuoi.'}
      </p>
      <div className="azioni">
        {altro && (
          <a className="bottone" href={`${indirizzoLibro(altro.id)}/completa`}>
            Riprendi quello
          </a>
        )}
        <BottoneConferma
          domanda="Buttare via quelle foto?"
          conferma="Sì, butta"
          esegui={() => void completamento.ricomincia()}
        >
          Comincia questo
        </BottoneConferma>
      </div>
    </>
  );
}

function Passi({ stato, libro, io }: { stato: StatoSessione; libro: Libro; io: string | null }) {
  const { bozza } = stato;
  const lettura = useLettura(bozza);
  const iniziata = bozza.iniziata !== null;
  // Da qui si sa di che libro sono le foto, anche riaprendo l'app.
  useEffect(() => {
    if (iniziata && bozza.libroId === null) completamento.imposta({ libroId: libro.id });
  }, [iniziata, bozza.libroId, libro.id]);
  if (bozza.passo === 'foto') {
    return <PassoFoto stato={stato} lettura={lettura} tipi={PAGINE_INTERNE} />;
  }
  return <Controllo stato={stato} libro={libro} io={io} lettura={lettura} />;
}

function Controllo({
  stato,
  libro,
  io,
  lettura,
}: {
  stato: StatoSessione;
  libro: Libro;
  io: string | null;
  lettura: ReturnType<typeof useLettura>;
}) {
  const { bozza, fase, errore } = stato;
  const { estrazione, viste } = lettura;
  const { rendi, vaiA, restano } = useCampi(bozza, lettura);
  const [mostraErrori, setMostraErrori] = useState(false);
  const confronti = useMemo(
    () => confrontaCon(libro, estrazione, bozza.scelte),
    [libro, estrazione, bozza.scelte],
  );
  const di = (campo: CampoScheda) => confronti.find((c) => c.campo === campo);
  // Anche un campo che non si è letto, se c'è qualcosa da suggerire.
  const daRiempire = (campo: CampoScheda) => {
    const c = di(campo);
    const vista = viste.find((v) => v.campo === campo);
    return !c?.attuale && (c?.esito === 'nuovo' || Boolean(vista?.alternative.length));
  };
  const gruppi = raggruppa(componi(estrazione, {}))
    .map((g) => ({ ...g, campi: g.campi.filter(daRiempire) }))
    .filter((g) => g.campi.length > 0);
  const doppi = confronti.filter((c) => c.esito === 'diverso' || c.esito === 'scelto');
  const uguali = confronti.filter((c) => c.esito === 'uguale' && c.trovato);
  const { valori, errori } = interpreta(confronti);

  const daScegliere = doppi.filter((c) => c.esito === 'diverso').map((c) => c.campo);
  const daGuardare = gruppi.flatMap((g) => g.campi).filter((c) => restano.includes(c));
  const occupate =
    stato.inArrivo.length > 0 || TIPI_FOTO.some((tipo) => daLeggere(bozza.foto[tipo]));

  const vaiAlDubbio = () => {
    const [scelta] = daScegliere;
    if (scelta) document.getElementById(`scegli-${scelta}`)?.focus();
    else if (daGuardare[0]) vaiA(daGuardare[0]);
  };

  function salva() {
    const sbagliato = confronti.find((c) => errori[c.campo])?.campo;
    if (daScegliere.length || sbagliato) {
      setMostraErrori(true);
      if (daScegliere.length) vaiAlDubbio();
      else if (sbagliato) vaiA(sbagliato);
      return;
    }
    const cambiati = confronti.filter((c) => c.testo.trim() !== c.attuale).map((c) => c.campo);
    const nuovi = Object.fromEntries(cambiati.map((campo) => [campo, valori[campo]]));
    const visti = viste.filter(
      (v) => daRiempire(v.campo) || doppi.some((c) => c.campo === v.campo),
    );
    void completamento.completa(
      libro,
      (attuale) => {
        if (cambiati.some((campo) => inTesto(attuale[campo]) !== inTesto(libro[campo]))) {
          throw new Error('Intanto questo libro è cambiato: ricontrolla i dati.');
        }
        return modificaLibro(attuale, { ...nuovi, daCompletare: false }, io);
      },
      {
        proposti: componi(estrazione, {}).filter((v) => v.testo).length,
        correzioni: correzioni(estrazione, visti, (f) => testiDellaFonte(bozza, f)),
      },
    );
  }

  return (
    <div className="scheda-libro" aria-busy={fase === 'salvo'}>
      {doppi.length > 0 && (
        <section aria-labelledby="da-scegliere">
          <h2 id="da-scegliere">Quale valore tenere?</h2>
          {doppi.map((confronto) => (
            <Scegli
              key={confronto.campo}
              confronto={confronto}
              manca={mostraErrori && confronto.esito === 'diverso'}
              bozza={bozza}
            />
          ))}
        </section>
      )}
      {gruppi.length > 0 && (
        <section aria-labelledby="da-aggiungere">
          <h2 id="da-aggiungere">Dati da aggiungere</h2>
          {gruppi.map((gruppo) => (
            <Riga key={gruppo.campi[0]} gruppo={gruppo} viste={viste} bozza={bozza}>
              {gruppo.campi.map((c) => rendi(c, gruppo, mostraErrori ? errori[c] : undefined))}
            </Riga>
          ))}
        </section>
      )}
      {!occupate && !gruppi.length && !doppi.length && (
        <p>Dalle foto non ho ricavato nulla di nuovo.</p>
      )}
      {uguali.length > 0 && (
        <p className="nota">
          Già a posto: {uguali.map((c) => etichettaDi(c.campo).toLowerCase()).join(', ')}.
        </p>
      )}
      <BarraSalva
        restano={daScegliere.length + daGuardare.length}
        vaiAlPrimo={vaiAlDubbio}
        occupate={occupate}
        salvo={fase === 'salvo'}
        salva={salva}
        avviso={
          <>
            {errore && (
              <p role="alert" className="errore">
                {errore}
              </p>
            )}
            {mostraErrori && daScegliere.length > 0 && (
              <p className="errore">Prima di salvare scegli quali valori tenere.</p>
            )}
          </>
        }
      >
        <button
          type="button"
          className="secondario"
          onClick={() => completamento.imposta({ passo: 'foto' })}
        >
          Torna alle foto
        </button>
      </BarraSalva>
    </div>
  );
}

/** Il valore che c'è e quello letto, uno accanto all'altro. Nessuno dei due è già scelto. */
function Scegli({
  confronto,
  manca,
  bozza,
}: {
  confronto: Confronto;
  manca: boolean;
  bozza: StatoSessione['bozza'];
}) {
  const { campo, attuale, trovato, esito, testo } = confronto;
  if (!trovato) return null;
  const scelto = esito === 'scelto' ? testo : null;
  return (
    <fieldset
      className="scegli-valore"
      id={`scegli-${campo}`}
      tabIndex={-1}
      data-campo={campo}
      data-manca={manca || undefined}
    >
      <legend>{etichettaDi(campo)}</legend>
      <Ritaglio fonte={trovato.fonte} pagine={bozza} di={etichettaDi(campo)} />
      <div className="azioni">
        <button
          type="button"
          className="secondario"
          aria-pressed={scelto === attuale}
          onClick={() => completamento.scegli(campo, { testo: attuale, fonte: null })}
        >
          Tieni «{attuale}»
        </button>
        <button
          type="button"
          className="secondario"
          aria-pressed={scelto === trovato.testo}
          onClick={() => completamento.scegli(campo, trovato)}
        >
          Usa «{trovato.testo}»
        </button>
      </div>
    </fieldset>
  );
}
