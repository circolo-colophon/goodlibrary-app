import { useEffect, useMemo } from 'react';
import { amiciDi } from '../../dominio/amici';
import { componiLibreria } from '../../dominio/libreria';
import { Legame, useDecidi } from '../amici/Legame';
import { BottoneConferma } from '../BottoneConferma';
import { fonte, useSync } from '../dati';
import { EmblemaAmico } from '../emblemi/EmblemaAmico';
import { type Memoria, nuovaMemoria, VistaLibreria } from '../libreria/VistaLibreria';
import { Testata } from '../Testata';
import { useVisibili } from '../visibili';
import { DaCollegare, quantiInComune } from './Amici';

/** Come si era lasciata la pagina di ognuno. */
const memorie = new Map<string, Memoria>();
const memoriaDi = (login: string) => {
  const sua = memorie.get(login) ?? nuovaMemoria();
  memorie.set(login, sua);
  return sua;
};

/** I libri di un amico, nell'aspetto scelto da chi guarda. Di chi non lo è, solo nome ed emblema. */
export function PaginaAmico({ utente }: { utente: string }) {
  const { login, fase, circolo } = useSync();
  const dati = useVisibili();
  const { decidi, messaggio } = useDecidi();
  const relazione = dati?.relazioni.get(utente);
  const amico = useMemo(
    () =>
      dati && relazione === 'amici'
        ? amiciDi(dati.libri, dati.letture, dati.utenti, login).find((a) => a.login === utente)
        : undefined,
    [dati, login, utente, relazione],
  );
  const voci = useMemo(
    () => (dati && amico ? componiLibreria(amico.libri, dati.letture, utente) : []),
    [dati, amico, utente],
  );
  const persona = dati?.utenti.find((u) => u.login === utente) ?? amico;
  const nome = persona?.nome;
  useEffect(() => {
    document.title = `${nome ?? 'Amici'} - GoodLibrary`;
  }, [nome]);
  if (!dati || fase === 'avvio') return null;

  const indietro = <a href="#/amici">Torna agli amici</a>;
  const uscito = circolo?.usciti.includes(utente) ?? false;
  if (login && persona && nome && !amico && relazione && relazione !== 'amici') {
    return (
      <div className="pagina">
        <Testata titolo={nome} aggiungi={false} />
        {messaggio}
        <EmblemaAmico persona={persona}>
          {uscito ? (
            <p>Non è più nel circolo.</p>
          ) : (
            <p>
              {relazione === 'ricevuta'
                ? `${nome} ti ha chiesto l’amicizia. Se accetti, vi vedete a vicenda: libri, voti, recensioni e attività.`
                : 'Non siete amici, quindi non vedete l’uno i libri dell’altro. Con l’amicizia vi vedete a vicenda.'}
            </p>
          )}
        </EmblemaAmico>
        {!uscito && (
          <Legame persona={{ login: utente, nome }} relazione={relazione} decidi={decidi} />
        )}
        <p>{indietro}</p>
      </div>
    );
  }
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
    <div className="sotto-amico">
      {messaggio}
      <EmblemaAmico persona={amico}>
        <p>
          {quantiInComune(amico)}.{uscito && ' Non è più nel circolo.'} {indietro}
        </p>
      </EmblemaAmico>
      {dati.gestisce === utente ? (
        <p>Gestisce il circolo, quindi vede tutte le librerie e tutti vedono la sua.</p>
      ) : dati.gestisce === login ? (
        <p>Gestisci il circolo, quindi vi vedete sempre.</p>
      ) : (
        <BottoneConferma
          domanda={`Da subito tu e ${amico.nome} non vedrete più l’uno i libri dell’altro. Non parte nessun avviso, e i libri aggiunti con «Anch’io» restano a chi li ha.`}
          conferma="Sì, togli l’amicizia"
          rinuncia="No, resta"
          esegui={() => decidi({ login: utente, nome: amico.nome }, 'amici', false)}
        >
          Togli l’amicizia
        </BottoneConferma>
      )}
    </div>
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
