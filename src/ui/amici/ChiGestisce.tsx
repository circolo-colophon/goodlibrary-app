import type { Visibile } from '../../archivio/visibili';
import { z } from '../../dominio/zod';
import { DETTO_GESTORE, dettoGestore } from '../../sync/servizio';
import { useAvviso } from '../avvisi';
import { archivio, useDati, useSync } from '../dati';
import { useVisibili } from '../visibili';
import './amici.css';

/**
 * Chi amministra vede la libreria di tutti: va detto prima di entrare, e si deve poter rileggere.
 * La frase è una sola, uguale dappertutto. `nome` è `null` se non si sa ancora come si chiama.
 */
export function FraseGestore({ nome }: { nome: string | null }) {
  return (
    <>
      {nome ? (
        <>
          <strong>{nome}</strong>, che gestisce il circolo, vede
        </>
      ) : (
        'Chi gestisce il circolo vede'
      )}{' '}
      la libreria di tutti. Gli altri la vedono solo se diventate amici.
    </>
  );
}

/** Come si chiama chi gestisce il circolo, se si sa. */
export const nomeGestore = ({ utenti, gestisce }: Visibile) =>
  utenti.find(({ login }) => login === gestisce)?.nome ?? gestisce;

/** Dove si può rileggere, in Amici e in Impostazioni. */
export function ChiGestisce() {
  const dati = useVisibili();
  if (!dati?.gestisce) return null;
  return (
    <p>
      {dati.gestisce === dati.io ? (
        'Gestisci tu il circolo: vedi la libreria di tutti, e tutti vedono la tua. Gli altri si vedono tra loro solo se diventano amici.'
      ) : (
        <FraseGestore nome={nomeGestore(dati)} />
      )}
    </p>
  );
}

const TABELLE = ['meta'] as const;
const leggiDetto = async () => ({
  detto: await archivio.leggiMeta(DETTO_GESTORE, dettoGestore.or(z.null())),
});

/** Per chi era già iscritto: una volta sola, alla prima apertura in cui l'app sa chi amministra. */
export function AvvisoGestore() {
  const { login } = useSync();
  const dati = useVisibili();
  const letto = useDati(leggiDetto, TABELLE);
  const detto = letto?.detto;
  const mostra =
    dati &&
    letto &&
    Boolean(login && dati.gestisce && dati.gestisce !== login) &&
    !(detto?.io === login && (detto?.gestisce ?? dati.gestisce) === dati.gestisce);
  useAvviso('gestore', mostra);
  if (!mostra) return null;
  const capito = () => {
    void archivio.scriviMeta(DETTO_GESTORE, { io: login, gestisce: dati.gestisce });
  };
  return (
    <section className="scheda da-sapere" aria-label="Da sapere">
      <p>
        <FraseGestore nome={nomeGestore(dati)} /> Lo ritrovi scritto in Amici e in Impostazioni.
      </p>
      <button type="button" onClick={capito}>
        Ho capito
      </button>
    </section>
  );
}
