import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { ANNO_MINIMO } from '../../dominio/date';
import { DESTINAZIONI, type Destinazione } from '../../dominio/schemi';
import { sessione } from '../dati';
import { NOMI_STATI } from '../libreria/testi';
import { Sole } from '../Sole';
import { SceltaVoto } from '../Voto';

/** `dopo`: ha detto «Decido dopo». */
export type Risposta = Destinazione | 'dopo';

const SALVATO: Record<Risposta, string> = {
  'in-lettura': 'Salvato. L’hai iniziato oggi.',
  letto: 'Salvato. Voto e anno sono facoltativi.',
  'da-leggere': 'Salvato.',
  desiderato: 'Salvato.',
  abbandonato: 'Salvato.',
  dopo: 'Potrai dirlo dalla scheda del libro.',
};

/** L'anno in cui si è finito, o perché non va. Un libro non si finisce l'anno prossimo. */
function interpretaAnno(testo: string): { anno: string | null; errore: string | null } {
  const scritto = testo.trim();
  if (!scritto) return { anno: null, errore: null };
  const quest = new Date().getFullYear();
  const valido = /^\d{4}$/.test(scritto) && +scritto >= ANNO_MINIMO && +scritto <= quest;
  return valido
    ? { anno: scritto, errore: null }
    : { anno: null, errore: `Scrivi un anno di quattro cifre, fino al ${quest}.` };
}

/**
 * La sola domanda dopo aver salvato: il libro c'è già, e un tocco basta. Nulla è già scelto, così
 * non si conferma per sbaglio ciò che si è detto del libro di prima.
 */
export function DoveLoMetto({
  risposta,
  rispondi,
  io,
  children,
}: {
  risposta: Risposta | null;
  rispondi: (risposta: Risposta) => void;
  io: string;
  /** Pagine e libro dopo: prima di voto e anno, così scegliendo «Letto» non si spostano. */
  children: ReactNode;
}) {
  const [voto, setVoto] = useState<number | null>(null);
  const [scritto, setScritto] = useState('');
  const [guarda, setGuarda] = useState(false);
  const { anno, errore } = interpretaAnno(scritto);
  const id = useId();

  const scegli = (nuova: Risposta) => {
    rispondi(nuova);
    const letto = nuova === 'letto' ? { voto, fine: anno } : {};
    void sessione.colloca(nuova === 'dopo' ? null : nuova, io, letto);
  };
  const cambiaAnno = (evento: FormEvent<HTMLInputElement>) => {
    const testo = evento.currentTarget.value;
    setScritto(testo);
    const { anno: nuovo } = interpretaAnno(testo);
    // Mentre si scrive l'anno non è ancora un anno: non c'è nulla da salvare.
    if (nuovo !== anno) void sessione.colloca('letto', io, { voto, fine: nuovo });
  };

  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: un fieldset è per i moduli. */}
      <div role="group" aria-labelledby={`${id}-dove`} className="dove">
        <h2 id={`${id}-dove`}>
          Dove lo metto?
          {risposta === 'letto' && <Sole />}
        </h2>
        {DESTINAZIONI.map((dove) => (
          <button
            key={dove}
            type="button"
            aria-pressed={risposta === dove}
            onClick={() => scegli(dove)}
          >
            {NOMI_STATI[dove]}
          </button>
        ))}
        <button type="button" aria-pressed={risposta === 'dopo'} onClick={() => scegli('dopo')}>
          Decido dopo
        </button>
      </div>
      <p role="status" className="nota dove-esito">
        {risposta ? SALVATO[risposta] : 'Un tocco basta, e si può cambiare.'}
      </p>
      {children}
      {risposta === 'letto' && (
        <div className="modulo dove-letto">
          <SceltaVoto
            voto={voto}
            scegli={(nuovo) => {
              setVoto(nuovo);
              void sessione.colloca('letto', io, { voto: nuovo, fine: anno });
            }}
          />
          <label>
            <span>
              Anno in cui l’hai finito <small>facoltativo</small>
            </span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={scritto}
              onChange={cambiaAnno}
              onFocus={() => setGuarda(false)}
              onBlur={() => setGuarda(true)}
              aria-invalid={guarda && errore !== null}
              aria-describedby={guarda && errore ? `${id}-anno` : undefined}
            />
          </label>
          {guarda && errore && (
            <p id={`${id}-anno`} role="alert" className="errore">
              {errore}
            </p>
          )}
        </div>
      )}
    </>
  );
}
