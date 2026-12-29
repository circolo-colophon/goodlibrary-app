import { type FormEvent, useId, useState } from 'react';
import type { CampiLettura } from '../../dominio/crea';
import { componiData, confrontaDate, dividiData, oggi } from '../../dominio/date';
import { type Lettura, STATI, type Stato } from '../../dominio/schemi';
import { completa, separa } from '../aggiungi/scheda';
import { NOMI_STATI } from '../libreria/testi';
import { CampoData } from './CampoData';
import { votoInTesto } from './riassunto';

const VOTI = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);

export type SceltaLettura = Pick<CampiLettura, 'stato' | 'inizio' | 'fine' | 'voto' | 'etichette'>;

const conInizio = (stato: Stato) => stato !== 'da-leggere';
const conFine = (stato: Stato) => stato === 'letto' || stato === 'abbandonato';

/** Stato, date, voto ed etichette. `lettura` è `null` se è nuova, `rilettura` se non è la prima. */
export function ModuloLettura({
  lettura,
  rilettura = false,
  etichetteNote,
  salva,
  annulla,
  togli,
}: {
  lettura: Lettura | null;
  rilettura?: boolean;
  /** Quelle già usate altrove, da riproporre. */
  etichetteNote: string[];
  salva: (scelta: SceltaLettura) => void;
  annulla: () => void;
  togli: () => void;
}) {
  const [stato, setStato] = useState<Stato>(
    lettura?.stato ?? (rilettura ? 'in-lettura' : 'da-leggere'),
  );
  const [inizio, setInizio] = useState(() =>
    dividiData(lettura ? lettura.inizio : rilettura ? oggi() : null),
  );
  const [fine, setFine] = useState(() => dividiData(lettura?.fine ?? null));
  const [voto, setVoto] = useState(lettura?.voto ?? null);
  const [etichette, setEtichette] = useState(lettura?.etichette.join(', ') ?? '');
  const idEtichette = useId();
  const [errori, setErrori] = useState<{ inizio?: string | null; fine?: string | null }>({});

  function cambiaStato(nuovo: Stato) {
    setStato(nuovo);
    // La data di oggi si propone solo a chi comincia o finisce adesso: un libro segnato come letto
    // tutto in una volta di solito è stato letto chissà quando.
    if (nuovo === 'in-lettura' && !inizio.anno) setInizio(dividiData(oggi()));
    if (conFine(nuovo) && lettura?.stato === 'in-lettura' && !fine.anno) {
      setFine(dividiData(oggi()));
    }
  }

  function invia(evento: FormEvent) {
    evento.preventDefault();
    const vuota = { data: null, errore: null };
    const dal = conInizio(stato) ? componiData(inizio) : vuota;
    const al = conFine(stato) ? componiData(fine) : vuota;
    const rovescio = dal.data && al.data && confrontaDate(al.data, dal.data) < 0;
    const nuovi = {
      inizio: dal.errore,
      fine: al.errore ?? (rovescio ? 'La fine viene prima dell’inizio.' : null),
    };
    setErrori(nuovi);
    if (nuovi.inizio || nuovi.fine) return;
    salva({ stato, inizio: dal.data, fine: al.data, voto, etichette: separa(etichette) });
  }

  return (
    <form className="modulo" onSubmit={invia} noValidate>
      <label>
        A che punto sei
        <select
          value={stato}
          onChange={(evento) => {
            const nuovo = STATI.find((s) => s === evento.target.value);
            if (nuovo) cambiaStato(nuovo);
          }}
        >
          {STATI.map((s) => (
            <option key={s} value={s}>
              {NOMI_STATI[s]}
            </option>
          ))}
        </select>
      </label>
      {conInizio(stato) && (
        <CampoData
          nome="Iniziato"
          parti={inizio}
          errore={errori.inizio ?? null}
          cambia={setInizio}
        />
      )}
      {conFine(stato) && (
        <CampoData
          nome={stato === 'letto' ? 'Finito' : 'Lasciato'}
          parti={fine}
          errore={errori.fine ?? null}
          cambia={setFine}
        />
      )}
      <label>
        Voto
        <select
          value={voto ?? ''}
          onChange={(evento) => setVoto(Number(evento.target.value) || null)}
        >
          <option value="">Nessun voto</option>
          {VOTI.map((v) => (
            <option key={v} value={v}>
              {votoInTesto(v)}
            </option>
          ))}
        </select>
      </label>
      <div className="campo-etichette">
        <label htmlFor={idEtichette}>
          <span>
            Etichette <small>separate da virgole</small>
          </span>
        </label>
        <input
          id={idEtichette}
          autoComplete="off"
          autoCapitalize="none"
          placeholder="da rileggere, in vacanza"
          value={etichette}
          onChange={(evento) => setEtichette(evento.target.value)}
        />
        <Suggerite testo={etichette} note={etichetteNote} scegli={setEtichette} />
      </div>
      {conInizio(stato) && (
        <p className="nota">Le date sono facoltative: va bene anche solo l’anno.</p>
      )}
      <div className="azioni">
        <button type="submit">Salva la lettura</button>
        <button type="button" className="secondario" onClick={annulla}>
          Annulla
        </button>
        {lettura && (
          <button type="button" className="secondario" onClick={togli}>
            Togli la mia lettura
          </button>
        )}
      </div>
    </form>
  );
}

/** Completa l'etichetta che si sta scrivendo con una già usata, così la grafia resta la stessa. */
function Suggerite({
  testo,
  note,
  scegli,
}: {
  testo: string;
  note: string[];
  scegli: (testo: string) => void;
}) {
  const proposte = completa('generi', testo, note);
  if (!proposte.length) return null;
  return (
    <fieldset className="azioni etichette-note">
      <legend className="nascosto">Etichette già usate</legend>
      {proposte.map((proposta) => (
        <button
          key={proposta}
          type="button"
          className="secondario"
          onClick={() => scegli(proposta)}
        >
          {separa(proposta).at(-1)}
        </button>
      ))}
    </fieldset>
  );
}
