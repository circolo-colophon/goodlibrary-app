import { useEffect, useRef } from 'react';
import { TIPI_FOTO } from '../aggiungi/bozza';
import { IndirizziFoto, useIndirizzi } from '../aggiungi/immagini';
import { MiaLettura } from '../aggiungi/MiaLettura';
import { PassoFoto } from '../aggiungi/PassoFoto';
import { inSecondi } from '../aggiungi/registro';
import { SchedaLibro } from '../aggiungi/SchedaLibro';
import type { Salvato } from '../aggiungi/sessione';
import { PAGINE } from '../aggiungi/testi';
import { BottoneConferma } from '../BottoneConferma';
import { sessione, useSessione } from '../dati';
import '../aggiungi/aggiungi.css';

export function Aggiungi() {
  const stato = useSessione();
  const indirizzi = useIndirizzi(stato.immagini);
  const { fase, bozza, ripresa, nonConservata, salvato, errore } = stato;

  useEffect(() => {
    void sessione.carica();
    return () => sessione.riposa();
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
        {salvato ? (
          <Fatto salvato={salvato} errore={errore} />
        ) : bozza.passo === 'foto' ? (
          <PassoFoto stato={stato} />
        ) : (
          <SchedaLibro stato={stato} />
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

function Fatto({ salvato, errore }: { salvato: Salvato; errore: string | null }) {
  const { titolo, secondi, secondiFoto, secondiControllo, avvioMs, foto, correzioni, proposti } =
    salvato;
  return (
    <section aria-labelledby="fatto">
      <h2 id="fatto">«{titolo}» è in libreria</h2>
      {foto.length > 0 && <p>Le foto delle pagine interne sono state eliminate.</p>}
      <MiaLettura salvato={salvato} errore={errore} />
      <div className="azioni">
        <button type="button" onClick={() => sessione.prosegui()}>
          Aggiungi un altro libro
        </button>
        <a className="bottone secondario" href="#/libri">
          Vai alla libreria
        </a>
      </div>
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
    </section>
  );
}
