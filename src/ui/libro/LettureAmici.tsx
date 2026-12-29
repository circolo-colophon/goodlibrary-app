import type { Lettura } from '../../dominio/schemi';
import { RecensioneDi } from './Recensione';
import { Etichette, riassunto } from './riassunto';

/** Come è andata agli altri: si legge soltanto. */
export function LettureAmici({
  letture,
  nomeDi,
}: {
  /** Quelle degli altri, dalla più recente. */
  letture: Lettura[];
  nomeDi: (utente: string) => string;
}) {
  if (!letture.length) return null;
  const persone = [...new Set(letture.map(({ utente }) => utente))]
    .map((utente) => ({ utente, nome: nomeDi(utente) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  return (
    <section aria-labelledby="letture-amici" className="letture-amici">
      <h2 id="letture-amici">Le letture degli amici</h2>
      {persone.map(({ utente, nome }) => (
        <section key={utente} aria-label={nome}>
          <h3>{nome}</h3>
          {letture
            .filter((lettura) => lettura.utente === utente)
            .map((lettura) => (
              <div key={lettura.id} className="riga-lettura">
                <p>{riassunto(lettura)}</p>
                <Etichette etichette={lettura.etichette} />
                <RecensioneDi nome={nome} lettura={lettura} />
              </div>
            ))}
        </section>
      ))}
    </section>
  );
}
