import { useEffect, useRef, useState } from 'react';
import type { Visibile } from '../../archivio/visibili';
import { TIPI_FOTO } from '../aggiungi/bozza';
import { DoveLoMetto, type Risposta } from '../aggiungi/DoveLoMetto';
import { GiaPresente } from '../aggiungi/GiaPresente';
import { IndirizziFoto, useIndirizzi } from '../aggiungi/immagini';
import { useLettura } from '../aggiungi/modulo';
import { PassoCopia } from '../aggiungi/PassoCopia';
import { PassoFoto } from '../aggiungi/PassoFoto';
import { PassoVeloce } from '../aggiungi/PassoVeloce';
import { QuantePagine } from '../aggiungi/QuantePagine';
import { inSecondi } from '../aggiungi/registro';
import { useImpronte, useRitrovati } from '../aggiungi/ritrovati';
import { SchedaLibro } from '../aggiungi/SchedaLibro';
import type { Salvato } from '../aggiungi/sessione';
import { PAGINE } from '../aggiungi/testi';
import { BottoneConferma } from '../BottoneConferma';
import { sessione, useSessione, useSync } from '../dati';
import { GeneriLibro } from '../generi/GeneriLibro';
import { conFotocamera, PrendiFoto } from '../PrendiFoto';
import { useFermoMentreSiPreme } from '../premuto';
import { desideratiDi, useVisibili } from '../visibili';
import '../aggiungi/aggiungi.css';

export function Aggiungi() {
  const stato = useFermoMentreSiPreme(useSessione());
  const indirizzi = useIndirizzi(stato.immagini);
  const { fase, bozza, ripresa, nonConservata, salvato, errore } = stato;
  const lettura = useLettura(bozza);
  const trovati = useFermoMentreSiPreme(useRitrovati(stato, lettura));
  const dati = useVisibili();
  const utenti = dati?.utenti;
  const nomeDi = (login: string | null) =>
    utenti?.find((u) => u.login === login)?.nome ?? login ?? '';
  useImpronte();

  useEffect(() => {
    void sessione.carica();
    return () => {
      sessione.riposa();
      // Uscendo dalla schermata finale quel libro è a posto: la prossima volta se ne comincia un altro.
      sessione.prosegui();
    };
  }, []);

  // Cambiando passo chi usa la tastiera o lo screen reader riparte dall'inizio, non dal fondo.
  const inizio = useRef<HTMLDivElement>(null);
  const momento = fase === 'salvato' ? 'salvato' : bozza.passo;
  const precedente = useRef<string | null>(null);
  useEffect(() => {
    if (fase === 'carico') return;
    if (precedente.current && precedente.current !== momento) {
      inizio.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    precedente.current = momento;
  }, [fase, momento]);

  if (fase === 'carico') return null;
  const iniziata = bozza.iniziata !== null;
  return (
    <IndirizziFoto value={indirizzi}>
      <div ref={inizio} tabIndex={-1} className="passo">
        {nonConservata && (
          <p role="alert" className="errore">
            La bozza non si riesce a conservare: se chiudi l’app ora si perde. Forse lo spazio su
            questo dispositivo è finito.
          </p>
        )}
        {ripresa && iniziata && <p role="status">Riprendi da dove eri rimasto.</p>}
        {!salvato && (
          <GiaPresente
            trovati={trovati}
            nomeDi={nomeDi}
            desiderato={({ id }) => dati !== undefined && desideratiDi(dati).has(id)}
          />
        )}
        {salvato ? (
          <Fatto key={salvato.libroId} dati={dati} salvato={salvato} errore={errore} />
        ) : bozza.passo === 'foto' ? (
          <PassoFoto stato={stato} lettura={lettura} trovato={trovati.length > 0} />
        ) : bozza.passo === 'veloce' ? (
          <PassoVeloce stato={stato} lettura={lettura} />
        ) : bozza.passo === 'copia' ? (
          <PassoCopia stato={stato} nomeDi={nomeDi} />
        ) : (
          <SchedaLibro stato={stato} lettura={lettura} />
        )}
        {iniziata && !salvato && (
          <BottoneConferma
            domanda="Buttare via le foto e i dati di questo libro?"
            conferma="Sì, ricomincia"
            esegui={() => void sessione.ricomincia()}
          >
            Ricomincia da capo
          </BottoneConferma>
        )}
      </div>
    </IndirizziFoto>
  );
}

function Fatto({
  dati,
  salvato,
  errore,
}: {
  dati: Visibile | undefined;
  salvato: Salvato;
  errore: string | null;
}) {
  const { titolo, daCompletare, secondi, secondiFoto, secondiControllo, avvioMs, foto } = salvato;
  const { correzioni, proposti } = salvato;
  const dal = useRef<number>(undefined);
  const { io } = useSync();
  const [risposta, setRisposta] = useState<Risposta | null>(null);
  const poi = (
    <>
      <QuantePagine
        libroId={salvato.libroId}
        note={salvato.pagine}
        nascosto={risposta === 'desiderato'}
      />
      <GeneriLibro
        dati={dati}
        libro={{ id: salvato.libroId, autori: salvato.autori, generi: salvato.generi }}
      />
      <div className="azioni un-altro">
        {/* Si apre subito la fotocamera. La pagina cambia solo quando la foto c'è. */}
        <PrendiFoto
          nome="Copertina"
          fotocamera={conFotocamera()}
          inizia={() => {
            dal.current = Date.now();
          }}
          prendi={(file) => void sessione.aggiungiFoto('copertina', file, dal.current)}
          secondario={io !== null && risposta === null}
        >
          Aggiungi un altro
        </PrendiFoto>
      </div>
    </>
  );
  return (
    <section aria-labelledby="fatto">
      <h2 id="fatto" className="fatto">
        «{titolo}» è in libreria
      </h2>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      {io ? (
        <DoveLoMetto risposta={risposta} rispondi={setRisposta} io={io}>
          {poi}
        </DoveLoMetto>
      ) : (
        <>
          {poi}
          <p>
            Per indicare a che punto sei e dare un voto, <a href="#/invito">usa il tuo invito</a>:
            poi lo scrivi nella scheda del libro.
          </p>
        </>
      )}
      <div className="azioni">
        <button type="button" className="secondario" onClick={() => sessione.prosegui()}>
          Dalla galleria o a mano
        </button>
        <a className="bottone secondario" href="#/libri">
          Vai alla libreria
        </a>
      </div>
      {daCompletare ? (
        <p>È tra i libri da completare: dalla sua scheda potrai aggiungere il resto con le foto.</p>
      ) : (
        foto.some((f) => f.tipo !== 'copertina') && (
          <p>Le foto delle pagine interne sono state eliminate.</p>
        )
      )}
      <details>
        <summary>Tempi di lettura</summary>
        <dl className="tempi">
          {secondi !== null && (
            <div>
              <dt>Tempo per il libro</dt>
              <dd>{secondi} s</dd>
            </div>
          )}
          {secondiFoto !== null && secondiControllo !== null && (
            <>
              <div>
                <dt>di cui per le foto</dt>
                <dd>{secondiFoto} s</dd>
              </div>
              <div>
                <dt>di cui per il controllo</dt>
                <dd>{secondiControllo} s</dd>
              </div>
            </>
          )}
          {TIPI_FOTO.map((tipo) => {
            const sua = foto.find((f) => f.tipo === tipo);
            if (!sua || sua.ms === null) return null;
            return (
              <div key={tipo}>
                <dt>Lettura {PAGINE[tipo].della}</dt>
                <dd>
                  {inSecondi(sua.ms)} s{sua.tentativi > 1 && `, ${sua.tentativi} tentativi`}
                </dd>
              </div>
            );
          })}
          {avvioMs !== null && (
            <div>
              <dt>Preparazione del motore</dt>
              <dd>{inSecondi(avvioMs)} s</dd>
            </div>
          )}
          {proposti > 0 && (
            <div>
              <dt>Campi corretti a mano</dt>
              <dd>{correzioni.length}</dd>
            </div>
          )}
        </dl>
      </details>
    </section>
  );
}
