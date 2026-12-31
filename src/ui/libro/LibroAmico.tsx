import type { Uguale } from '../../dominio/confronta';
import type { Citazione, Lettura, Libro } from '../../dominio/schemi';
import { AnchIo } from '../amici/AnchIo';
import { CitazioniDi } from '../citazioni/Citazioni';
import { Copertina } from '../libreria/Copertina';
import type { Fonte } from '../libreria/colori';
import { autoriDi } from '../libreria/testi';
import { indirizzoAmico } from '../rotte';
import { Testata } from '../Testata';
import { LettureDi } from './ChiAltro';
import { DatiLibro } from './DatiLibro';
import { RiquadroCopertina } from './RiquadroCopertina';

/** Il libro di un'altra persona: si guarda, e con «Anch'io» se ne fa una copia propria. */
export function LibroAmico({
  libro,
  fonte,
  login,
  nome,
  letture,
  citazioni,
  io,
  mio,
  mioDesiderato,
  desiderato,
}: {
  libro: Libro;
  fonte: Fonte;
  /** Di chi è. */
  login: string;
  nome: string;
  /** Le sue, dalla più recente. */
  letture: Lettura[];
  /** Quelle che ha salvato da questo libro. */
  citazioni: Citazione[];
  io: string | null;
  /** Lo stesso libro nella mia libreria, o un'altra edizione. */
  mio: Uguale | null;
  /** Il mio è solo nella mia lista dei desideri. */
  mioDesiderato: boolean;
  /** E questo solo nella sua. */
  desiderato: boolean;
}) {
  return (
    <div className="pagina">
      <Testata titolo={libro.titolo} aggiungi={false} diLibro />
      <div className="pagina-libro">
        <RiquadroCopertina id={libro.id}>
          <Copertina
            libro={libro}
            fonte={fonte}
            grande
            letto={letture.some(({ stato }) => stato === 'letto')}
          />
        </RiquadroCopertina>
        <div>
          <p className="pagina-libro-autore">{autoriDi(libro)}</p>
          <p>
            {desiderato ? 'Dalla lista dei desideri di' : 'Dalla libreria di'}{' '}
            <a href={indirizzoAmico(login)}>{nome}</a>
          </p>
          {io ? (
            <AnchIo libro={libro} mio={mio} desiderato={mioDesiderato} />
          ) : (
            <p>
              Per aggiungerlo ai tuoi libri, <a href="#/invito">usa il tuo invito</a>.
            </p>
          )}
          <section aria-labelledby="sua-lettura">
            <h2 id="sua-lettura">La lettura di {nome}</h2>
            <LettureDi nome={nome} letture={letture} />
          </section>
          <CitazioniDi nome={nome} citazioni={citazioni} />
          <DatiLibro libro={libro} />
          <p>
            <a href={indirizzoAmico(login)}>Torna ai libri di {nome}</a>
          </p>
        </div>
      </div>
    </div>
  );
}
