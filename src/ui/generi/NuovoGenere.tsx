import { useEffect, useId, useRef, useState } from 'react';
import { GENERE_LUNGO, genereSimile, nuovoGenere } from '../../dominio/generi';
import { Finestra } from '../Finestra';

/** Un genere che nell'elenco non c'è. Se somiglia a uno che c'è, prima si propone quello. */
export function NuovoGenere({
  noti,
  usa,
  chiudi,
}: {
  noti: string[];
  usa: (genere: string) => void;
  chiudi: () => void;
}) {
  const id = useId();
  const casella = useRef<HTMLInputElement>(null);
  const proposto = useRef<HTMLButtonElement>(null);
  const [testo, setTesto] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [proposta, setProposta] = useState<{ gia: string; nuovo: string } | null>(null);
  // Dopo che la finestra ha dato il fuoco al titolo: qui si è venuti per scrivere.
  useEffect(() => casella.current?.focus(), []);
  useEffect(() => {
    if (proposta) proposto.current?.focus();
  }, [proposta]);

  const aggiungi = () => {
    const letto = nuovoGenere(testo);
    if ('errore' in letto) {
      setErrore(letto.errore);
      casella.current?.focus();
      return;
    }
    const simile = genereSimile(letto.nome, noti);
    if (!simile) usa(letto.nome);
    else if (simile.uguale) usa(simile.nome);
    else setProposta({ gia: simile.nome, nuovo: letto.nome });
  };

  return (
    <Finestra titolo="Nuovo genere" chiudi={chiudi}>
      <div className="modulo">
        <label htmlFor={id}>Come si chiama?</label>
        <input
          ref={casella}
          id={id}
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={GENERE_LUNGO}
          value={testo}
          onChange={(evento) => {
            setTesto(evento.target.value);
            setErrore(null);
            setProposta(null);
          }}
          onKeyDown={(evento) => {
            if (evento.key !== 'Enter') return;
            // Nella scheda la finestra sta dentro un modulo: Invio lo salverebbe.
            evento.preventDefault();
            aggiungi();
          }}
          aria-invalid={errore !== null || undefined}
          aria-describedby={`${id}-nota`}
        />
        <p id={`${id}-nota`} className="nota">
          Lo ritrovi tra i pulsanti degli altri tuoi libri, finché almeno uno lo usa.
        </p>
        {errore && (
          <p role="alert" className="errore">
            {errore}
          </p>
        )}
        <p role="status">{proposta && `C’è già «${proposta.gia}».`}</p>
      </div>
      <div className="azioni">
        {proposta ? (
          <>
            <button ref={proposto} type="button" onClick={() => usa(proposta.gia)}>
              Usa «{proposta.gia}»
            </button>
            <button type="button" className="secondario" onClick={() => usa(proposta.nuovo)}>
              Aggiungi «{proposta.nuovo}»
            </button>
          </>
        ) : (
          <button type="button" onClick={aggiungi}>
            Aggiungi il genere
          </button>
        )}
        <button type="button" className="secondario" onClick={chiudi}>
          Annulla
        </button>
      </div>
    </Finestra>
  );
}
