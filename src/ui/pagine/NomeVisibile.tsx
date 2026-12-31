import { type FormEvent, useState } from 'react';
import type { NomeTabella } from '../../archivio/deposito';
import { archivio, useDati, visibili } from '../dati';
import { IlTuoEmblema } from '../emblemi/SceltaEmblema';

const TABELLE: NomeTabella[] = ['utenti'];

const carica = () => visibili.mioProfilo();

/** L'emblema e il nome con cui ci vedono tutti gli iscritti. L'id non cambia. */
export function NomeVisibile() {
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
      await archivio.cambiaNome(nome);
      setScritto(null);
      setEsito({ testo: `Fatto: per gli altri sei ${nome}.` });
    } catch (problema) {
      const testo = problema instanceof Error ? problema.message : 'Non riuscito.';
      setEsito({ testo, errore: true });
    }
  }

  return (
    <>
      <IlTuoEmblema io={io} />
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
        <div className="azioni">
          <button type="submit" className="secondario" disabled={nome === io.nome}>
            Salva il nome
          </button>
        </div>
      </form>
    </>
  );
}
