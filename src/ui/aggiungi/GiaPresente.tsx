import { useId, useState } from 'react';
import type { Trovato } from '../../dominio/ritrova';
import type { Libro } from '../../dominio/schemi';
import { CopertinaPronta } from '../copertina/CopertinaPronta';
import { RITOCCO_INIZIALE } from '../copertina/ritocco';
import { fonte } from '../dati';
import { Copertina } from '../libreria/Copertina';
import { autoriDi, edizioneDi } from '../libreria/testi';
import { indirizzoLibro } from '../rotte';
import { useSessioneAttuale } from './contesto';
import '../libreria/libreria.css';

const inElenco = (nomi: string[]) => new Intl.ListFormat('it').format(nomi);

/**
 * «Ce l'hai già», o ce l'ha un amico; oppure lo desideravi, e ora si sposta tra i tuoi libri. È una
 * proposta: intanto si può continuare a fotografare, e dopo un «No» non torna.
 */
export function GiaPresente({
  trovati,
  nomeDi,
  desiderato,
}: {
  trovati: Trovato[];
  nomeDi: (login: string | null) => string;
  /** Se un mio libro è solo nella lista dei desideri. */
  desiderato: (libro: Libro) => boolean;
}) {
  const sessione = useSessioneAttuale();
  const [scelto, setScelto] = useState<string | null>(null);
  const [apre, setApre] = useState(false);
  const id = useId();
  const trovato = trovati.find((t) => t.libro.id === scelto) ?? trovati[0];
  const { bozza, immagini, errore } = sessione.leggiStato();
  const chi = trovato && [trovato.libro, ...trovato.altri].map((l) => nomeDi(l.creatoDa));
  const altra = trovato?.classe === 'altra-edizione';
  const voluto = trovato?.mio === true && desiderato(trovato.libro);
  const testi = trovato && testiDi(trovato, voluto, chi ?? []);
  const titolo = testi?.titolo;
  const apriScheda = async (libro: Libro, butta: boolean) => {
    if (butta) await sessione.ricomincia();
    window.location.hash = indirizzoLibro(libro.id);
  };

  return (
    <>
      <p role="status" className="nascosto">
        {trovato && `${titolo}: «${trovato.libro.titolo}».`}
      </p>
      {trovato && (
        <section className="gia-presente" aria-labelledby={id}>
          <h2 id={id}>{titolo}</h2>
          <div className="due-copertine">
            {immagini.copertina && (
              <figure>
                <CopertinaPronta
                  foto={immagini.copertina}
                  ritocco={bozza.ritocco ?? RITOCCO_INIZIALE}
                  altezza={7.5}
                  alt="La copertina che hai fotografato"
                />
                <figcaption>La tua foto</figcaption>
              </figure>
            )}
            <figure>
              <Copertina libro={trovato.libro} fonte={fonte} />
              <figcaption>{testi?.dove}</figcaption>
            </figure>
            <DatiEdizione libro={trovato.libro} />
          </div>
          {altra && (
            <p className="nota">Editore, collana o anno non sono quelli che ho letto finora.</p>
          )}
          {trovato.altraGrafica && !altra && (
            <p className="nota">Le due copertine sono diverse: forse è un’altra edizione.</p>
          )}
          {apre ? (
            <div className="conferma" role="alert">
              <p>Buttare via le foto e i dati del libro che stavi aggiungendo?</p>
              <div className="azioni">
                <button type="button" onClick={() => void apriScheda(trovato.libro, true)}>
                  Sì, butta e apri la scheda
                </button>
                <button
                  type="button"
                  className="secondario"
                  onClick={() => void apriScheda(trovato.libro, false)}
                >
                  Tienili e apri la scheda
                </button>
                <button type="button" className="secondario" onClick={() => setApre(false)}>
                  Annulla
                </button>
              </div>
            </div>
          ) : (
            <>
              {voluto && (
                <p>
                  Ora ce l’hai? Lo sposto tra i tuoi libri. Le foto appena fatte non servono più
                  {trovato.libro.copertina ? '' : ', tranne la copertina'}.
                </p>
              )}
              {voluto && errore && (
                <p role="alert" className="errore">
                  {errore}
                </p>
              )}
              {!trovato.mio && <p>{altra ? 'È un’altra edizione?' : 'È la stessa edizione?'}</p>}
              <div className="azioni">
                <button
                  type="button"
                  className={altra ? 'secondario' : undefined}
                  onClick={() => {
                    if (voluto) void sessione.sposta(trovato.libro);
                    else if (trovato.mio) setApre(true);
                    else sessione.imposta({ passo: 'copia', libroId: trovato.libro.id });
                  }}
                >
                  {testi?.si}
                </button>
                <button
                  type="button"
                  className={altra ? undefined : 'secondario'}
                  onClick={() => sessione.altraEdizione(trovato.libro)}
                >
                  È un’altra edizione
                </button>
                <button
                  type="button"
                  className="secondario"
                  onClick={() => sessione.imposta({ risposto: true })}
                >
                  No, è un altro libro
                </button>
              </div>
            </>
          )}
          {trovati.length > 1 && !apre && (
            <>
              <p>Oppure è uno di questi?</p>
              <ul className="altri-candidati">
                {trovati
                  .filter((t) => t !== trovato)
                  .map(({ libro, mio }) => (
                    <li key={libro.id}>
                      <button
                        type="button"
                        className="secondario"
                        onClick={() => setScelto(libro.id)}
                      >
                        {[libro.titolo, autoriDi(libro), edizioneDi(libro)]
                          .filter(Boolean)
                          .join(', ')}
                        {mio
                          ? desiderato(libro)
                            ? ' (nella tua lista)'
                            : ' (tuo)'
                          : ` (di ${nomeDi(libro.creatoDa)})`}
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  );
}

/** Che cosa si dice di un libro ritrovato. `chi`: i nomi di chi ce l'ha. */
function testiDi({ mio, classe }: Trovato, voluto: boolean, chi: string[]) {
  const altra = classe === 'altra-edizione';
  if (voluto) {
    return {
      titolo: altra ? 'Desideri un’altra edizione' : 'È nella tua lista dei desideri',
      dove: 'Nella tua lista',
      si: altra ? 'È la stessa, e ora ce l’ho' : 'Sì, ora ce l’ho',
    };
  }
  if (mio) {
    return {
      titolo: altra ? 'Hai un’altra edizione' : 'Sembra che tu ce l’abbia già',
      dove: 'Nella tua libreria',
      si: altra ? 'È la stessa, apri la mia scheda' : 'Sì, apri la mia scheda',
    };
  }
  return {
    titolo: `Ce l’${chi.length > 1 ? 'hanno' : 'ha'} ${inElenco(chi)}`,
    dove: `Di ${chi[0] ?? ''}`,
    si: altra ? 'No, è proprio questa' : 'Sì, è questa',
  };
}

/** Quanto basta per riconoscere un'edizione. */
export function DatiEdizione({ libro }: { libro: Libro }) {
  return (
    <div className="dati-edizione">
      <p>
        <strong>{libro.titolo}</strong>
      </p>
      {[autoriDi(libro), libro.editore, libro.collana, libro.annoEdizione]
        .filter(Boolean)
        .map((valore) => (
          <p key={valore}>{valore}</p>
        ))}
    </div>
  );
}
