import type { Lettura, Libro } from '../../dominio/schemi';
import { AnchIo } from '../amici/AnchIo';
import { Copertina } from '../libreria/Copertina';
import type { Fonte } from '../libreria/colori';
import { autoriDi } from '../libreria/testi';
import { indirizzoAmico } from '../rotte';
import { Testata } from '../Testata';
import { LettureDi } from './ChiAltro';
import { DatiLibro } from './DatiLibro';

/** Il libro di un'altra persona: si guarda, e con «Anch'io» se ne fa una copia propria. */
export function LibroAmico({
  libro,
  fonte,
  login,
  nome,
  letture,
  diCarta,
  io,
  mio,
}: {
  libro: Libro;
  fonte: Fonte;
  /** Di chi è. */
  login: string;
  nome: string;
  /** Le sue, dalla più recente. */
  letture: Lettura[];
  diCarta: boolean;
  io: string | null;
  /** Lo stesso libro nella mia libreria, se c'è. */
  mio: Libro | null;
}) {
  return (
    <div className="pagina">
      <Testata titolo={libro.titolo} aggiungi={false} />
      <div className="pagina-libro">
        <div className="pagina-libro-copertina">
          <Copertina libro={libro} fonte={fonte} grande />
        </div>
        <div>
          <p className="pagina-libro-autore">{autoriDi(libro)}</p>
          <p>
            Dalla libreria di <a href={indirizzoAmico(login)}>{nome}</a>
            {diCarta && ', che ne ha una copia di carta'}
          </p>
          {io ? (
            <AnchIo libro={libro} mio={mio} />
          ) : (
            <p>
              Per aggiungerlo ai tuoi libri, <a href="#/impostazioni">collega prima GitHub</a>.
            </p>
          )}
          <section aria-labelledby="sua-lettura">
            <h2 id="sua-lettura">La lettura di {nome}</h2>
            <LettureDi nome={nome} letture={letture} />
          </section>
          <DatiLibro libro={libro} />
          <p>
            <a href={indirizzoAmico(login)}>Torna ai libri di {nome}</a>
          </p>
        </div>
      </div>
    </div>
  );
}
