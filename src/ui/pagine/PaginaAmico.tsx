import { useEffect, useMemo } from 'react';
import { amiciDi } from '../../dominio/amici';
import { componiLibreria } from '../../dominio/libreria';
import { useTutti } from '../amici/dati';
import { colori, servizio, useSync } from '../dati';
import type { Fonte } from '../libreria/colori';
import { type Memoria, nuovaMemoria, VistaLibreria } from '../libreria/VistaLibreria';
import { Testata } from '../Testata';
import { DaCollegare, quantiInComune } from './Amici';

const fonte: Fonte = { copertina: (id) => servizio.copertina(id), colori };
/** Come si era lasciata la pagina di ognuno. */
const memorie = new Map<string, Memoria>();
const memoriaDi = (login: string) => {
  const sua = memorie.get(login) ?? nuovaMemoria();
  memorie.set(login, sua);
  return sua;
};

/** I libri di un amico, nell'aspetto scelto da chi guarda. */
export function PaginaAmico({ utente }: { utente: string }) {
  const { login, fase, circolo } = useSync();
  const dati = useTutti();
  const amico = useMemo(
    () =>
      dati && amiciDi(dati.libri, dati.letture, dati.utenti, login).find((a) => a.login === utente),
    [dati, login, utente],
  );
  const voci = useMemo(
    () => (dati && amico ? componiLibreria(amico.libri, dati.letture, utente) : []),
    [dati, amico, utente],
  );
  const nome = amico?.nome;
  useEffect(() => {
    document.title = `${nome ?? 'Amici'} - GoodLibrary`;
  }, [nome]);
  if (!dati || fase === 'avvio') return null;

  const indietro = <a href="#/amici">Torna agli amici</a>;
  if (!login || !amico) {
    return (
      <div className="pagina">
        <Testata titolo="Amici" />
        {!login ? (
          <DaCollegare />
        ) : utente === login ? (
          <p>
            Questo è il tuo nome utente: i tuoi libri sono nella <a href="#/libri">Libreria</a>.
          </p>
        ) : (
          <p>Questa persona non c’è, o non si è ancora collegata. {indietro}</p>
        )}
      </div>
    );
  }
  const titolo = `I libri di ${amico.nome}`;
  const sotto = (
    <p>
      {quantiInComune(amico)}.{circolo?.usciti.includes(utente) && ' Non è più nel circolo.'}{' '}
      {indietro}
    </p>
  );
  if (!voci.length) {
    return (
      <div className="pagina">
        <Testata titolo={titolo} />
        {sotto}
      </div>
    );
  }
  return (
    <VistaLibreria
      voci={voci}
      fonte={fonte}
      memoria={memoriaDi(utente)}
      diAltri={{ titolo, sotto }}
    />
  );
}
