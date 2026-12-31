import { type FormEvent, useState } from 'react';
import type { Utente } from '../../dominio/schemi';
import { archivio } from '../dati';
import { Finestra } from '../Finestra';

/** Il nome con cui mi vedono tutti gli iscritti. L'id non cambia. */
export function SceltaNome({ io, chiudi }: { io: Utente; chiudi: () => void }) {
  const [scritto, setScritto] = useState<string | null>(null);
  const [esito, setEsito] = useState<{ testo: string; errore?: boolean } | null>(null);
  const nome = (scritto ?? io.nome).trim();

  async function salva(evento: FormEvent) {
    evento.preventDefault();
    if (!nome) {
      setEsito({ testo: 'Scrivi un nome.', errore: true });
      return;
    }
    try {
      await archivio.cambiaNome(nome);
      setScritto(null);
      setEsito({ testo: `Fatto: per gli altri sei ${nome}.` });
    } catch (problema) {
      const testo = problema instanceof Error ? problema.message : 'Non riuscito.';
      setEsito({ testo, errore: true });
    }
  }

  return (
    <Finestra titolo="Come ti chiami" chiudi={chiudi}>
      <form className="modulo" onSubmit={salva}>
        <label>
          Il tuo nome
          <input
            type="text"
            value={scritto ?? io.nome}
            maxLength={40}
            aria-describedby="nota-nome"
            autoComplete="nickname"
            onChange={(evento) => {
              setScritto(evento.target.value);
              setEsito(null);
            }}
          />
        </label>
        <p id="nota-nome" className="nota">
          Lo vedono tutti gli iscritti. Con il cognome non ti confondono con chi si chiama come te.
        </p>
        <div role="status">{esito && !esito.errore && <p className="nota">{esito.testo}</p>}</div>
        {esito?.errore && (
          <p role="alert" className="errore">
            {esito.testo}
          </p>
        )}
        <div className="azioni personale-fondo">
          <button type="submit" disabled={nome === io.nome}>
            Salva il nome
          </button>
          <button type="button" className="secondario" onClick={chiudi}>
            Chiudi
          </button>
        </div>
      </form>
    </Finestra>
  );
}
