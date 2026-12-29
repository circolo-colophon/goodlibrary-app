import { type FormEvent, useState } from 'react';
import type { CampiLettura } from '../../dominio/crea';
import { componiData, confrontaDate, dividiData, oggi } from '../../dominio/date';
import { type Lettura, STATI, type Stato } from '../../dominio/schemi';
import { NOMI_STATI } from '../libreria/testi';
import { CampoData } from './CampoData';

const VOTI = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);
export const votoInTesto = (voto: number) => `${String(voto).replace('.', ',')} su 5`;

export type SceltaLettura = Pick<CampiLettura, 'stato' | 'inizio' | 'fine' | 'voto'>;

const conInizio = (stato: Stato) => stato !== 'da-leggere';
const conFine = (stato: Stato) => stato === 'letto' || stato === 'abbandonato';

/** Stato, date e voto. `lettura` è `null` se il libro non è ancora tra i propri. */
export function ModuloLettura({
  lettura,
  salva,
  annulla,
  togli,
}: {
  lettura: Lettura | null;
  salva: (scelta: SceltaLettura) => void;
  annulla: () => void;
  togli: () => void;
}) {
  const [stato, setStato] = useState<Stato>(lettura?.stato ?? 'da-leggere');
  const [inizio, setInizio] = useState(() => dividiData(lettura?.inizio ?? null));
  const [fine, setFine] = useState(() => dividiData(lettura?.fine ?? null));
  const [voto, setVoto] = useState(lettura?.voto ?? null);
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
    salva({ stato, inizio: dal.data, fine: al.data, voto });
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
