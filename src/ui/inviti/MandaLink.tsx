import { useEffect, useState } from 'react';
import { servizio, useSync } from '../dati';
import { Copia } from './Copia';
import { linkInvito } from './codice';

const messaggio = (nome: string, link: string) =>
  `Ciao ${nome}! Ti ho invitato su GoodLibrary: ci tieni i libri che leggi e vedi quelli degli amici. Per entrare apri questo link:\n\n${link}\n\nÈ solo per te: non passarlo ad altri.`;

/** Il link di una persona, da condividere o copiare. Non si mostra: contiene la chiave. */
export function MandaLink({ id, nome }: { id: string; nome: string }) {
  // Se la chiave cambia mentre si guarda la pagina, il link va rifatto.
  const { circolo } = useSync();
  const impronta = circolo?.impronta;
  const gestisce = circolo?.gestisce;
  const [codice, setCodice] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: l'impronta dice che la chiave è cambiata, e nel link c’è chi gestisce.
  useEffect(() => {
    let attivo = true;
    // Pronto prima del tocco: Safari apre la condivisione solo se parte subito.
    servizio.invitoPer(id, nome).then((nuovo) => attivo && setCodice(nuovo));
    return () => {
      attivo = false;
    };
  }, [id, nome, impronta, gestisce]);
  if (!codice) return null;
  const testo = messaggio(nome, linkInvito(codice));
  return (
    <div className="azioni">
      {'share' in navigator && (
        <button
          type="button"
          // Chi chiude il menu senza scegliere non ha sbagliato nulla.
          onClick={() => void navigator.share({ text: testo }).catch(() => {})}
        >
          Condividi il link
        </button>
      )}
      <Copia testo={testo} fatto="Copiato: incollalo in una chat privata.">
        Copia il link
      </Copia>
    </div>
  );
}
