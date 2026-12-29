import { type FormEvent, useCallback, useState } from 'react';
import type { NomeTabella } from '../../archivio/deposito';
import { archivio, useDati } from '../dati';

const TABELLE: NomeTabella[] = ['utenti'];

/** Come ci chiamano gli amici nell'app. Il login di GitHub non cambia. */
export function NomeVisibile({ login }: { login: string }) {
  const carica = useCallback(() => archivio.leggi('utenti', login), [login]);
  const io = useDati(carica, TABELLE);
  const [scritto, setScritto] = useState<string | null>(null);
  const [esito, setEsito] = useState<{ testo: string; errore?: boolean } | null>(null);
  // Il profilo nasce con la prima sincronizzazione.
  if (!io) return null;
  const nome = (scritto ?? io.nome).trim();

  async function salva(evento: FormEvent) {
    evento.preventDefault();
    if (!nome) {
      setEsito({ testo: 'Scrivi un nome.', errore: true });
      return;
    }
    try {
      await archivio.cambiaNome(login, nome);
      setScritto(null);
      setEsito({ testo: `Fatto: per gli amici sei ${nome}.` });
    } catch (problema) {
      const testo = problema instanceof Error ? problema.message : 'Non riuscito.';
      setEsito({ testo, errore: true });
    }
  }

  return (
    <form className="modulo" onSubmit={salva}>
      <label>
        Il tuo nome per gli amici
        <input
          type="text"
          value={scritto ?? io.nome}
          maxLength={40}
          autoComplete="nickname"
          onChange={(evento) => {
            setScritto(evento.target.value);
            setEsito(null);
          }}
        />
      </label>
      <div role="status">{esito && !esito.errore && <p className="nota">{esito.testo}</p>}</div>
      {esito?.errore && (
        <p role="alert" className="errore">
          {esito.testo}
        </p>
      )}
      <div className="azioni">
        <button type="submit" className="secondario" disabled={nome === io.nome}>
          Salva il nome
        </button>
      </div>
    </form>
  );
}
